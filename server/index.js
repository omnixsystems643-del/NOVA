'use strict';

const http = require('node:http');
const fs = require('node:fs');
const path = require('node:path');
const crypto = require('node:crypto');

const { getConfig, getPublicConfigStatus, maskSecrets } = require('./config');
const { NovaError } = require('./errors');
const { buildNovaSystemPrompt } = require('./systemPrompt');
const { callProviderWithReliability } = require('./providers');
const { processUploadedFile, MAX_FILES_PER_REQUEST } = require('./files');
const { transcribeAudio } = require('./stt');

const MAX_JSON_BODY_BYTES = 18 * 1024 * 1024; // 18 MB to accommodate base64 attachments
const MAX_MESSAGE_CHARS = 16000;

const MIME_TYPES = {
  '.html': 'text/html; charset=utf-8',
  '.js': 'application/javascript; charset=utf-8',
  '.css': 'text/css; charset=utf-8',
  '.json': 'application/json; charset=utf-8',
  '.png': 'image/png',
  '.jpg': 'image/jpeg',
  '.svg': 'image/svg+xml',
  '.ico': 'image/x-icon'
};

function createNovaServer({ rootDir = path.resolve(__dirname, '..'), configOverride = null } = {}) {
  const publicDir = path.join(rootDir, 'public');

  const diagnostics = {
    startedAt: new Date().toISOString(),
    lastSuccessAt: null,
    lastErrorAt: null,
    lastError: null,
    lastLatencyMs: null,
    totalRequests: 0
  };

  function resolveConfig() {
    const base = getConfig(rootDir);
    return configOverride ? { ...base, ...configOverride } : base;
  }

  function applySecurityHeaders(res, origin, cfg) {
    res.setHeader('X-Content-Type-Options', 'nosniff');
    res.setHeader('X-Frame-Options', 'DENY');
    res.setHeader('Referrer-Policy', 'no-referrer');
    res.setHeader('Permissions-Policy', 'microphone=(self), camera=(self)');
    res.setHeader(
      'Content-Security-Policy',
      "default-src 'self'; script-src 'self'; style-src 'self' 'unsafe-inline' https://fonts.googleapis.com; font-src 'self' https://fonts.gstatic.com; img-src 'self' data: blob:; media-src 'self' blob:; connect-src 'self'; object-src 'none'; base-uri 'self'; frame-ancestors 'none';"
    );
    if (origin && cfg.allowedOrigins.includes(origin)) {
      res.setHeader('Access-Control-Allow-Origin', origin);
      res.setHeader('Vary', 'Origin');
      res.setHeader('Access-Control-Allow-Methods', 'GET, POST, OPTIONS');
      res.setHeader('Access-Control-Allow-Headers', 'Content-Type, Authorization');
    }
  }

  function sendJSON(res, statusCode, payload) {
    const body = JSON.stringify(payload);
    res.writeHead(statusCode, {
      'Content-Type': 'application/json; charset=utf-8',
      'Cache-Control': 'no-store'
    });
    res.end(body);
  }

  function readJsonBody(req) {
    return new Promise((resolve, reject) => {
      let total = 0;
      const chunks = [];
      req.on('data', (chunk) => {
        total += chunk.length;
        if (total > MAX_JSON_BODY_BYTES) {
          req.destroy();
          reject(new NovaError('UPLOAD_TOO_LARGE', 'Request body exceeds maximum allowed size.'));
          return;
        }
        chunks.push(chunk);
      });
      req.on('end', () => {
        const raw = Buffer.concat(chunks).toString('utf8');
        if (!raw.trim()) return resolve({});
        try {
          resolve(JSON.parse(raw));
        } catch (_) {
          reject(new NovaError('VALIDATION_ERROR', 'Malformed JSON request body.'));
        }
      });
      req.on('error', (err) => {
        reject(new NovaError('NETWORK_ERROR', err.message));
      });
    });
  }

  function checkAuth(req, cfg) {
    if (!cfg.accessToken) return true;
    const auth = req.headers['authorization'] || '';
    const token = auth.startsWith('Bearer ') ? auth.slice(7).trim() : '';
    return token.length > 0 && token === cfg.accessToken;
  }

  function validateChatPayload(body, cfg) {
    if (!body || typeof body !== 'object') {
      throw new NovaError('VALIDATION_ERROR', 'Request body must be a JSON object.');
    }
    const conversationId = typeof body.conversationId === 'string' && body.conversationId.trim()
      ? body.conversationId.trim().slice(0, 128)
      : `conv_${crypto.randomUUID()}`;

    const language = body.language === 'ar' ? 'ar' : 'en';
    const summary = typeof body.summary === 'string' ? body.summary.slice(0, 4000) : '';
    const stream = Boolean(body.stream);

    if (!Array.isArray(body.messages) || body.messages.length === 0) {
      throw new NovaError('VALIDATION_ERROR', 'messages must be a non-empty array.');
    }

    const sanitizedMessages = [];
    for (const m of body.messages.slice(-cfg.contextLimit)) {
      if (!m || typeof m !== 'object') {
        throw new NovaError('VALIDATION_ERROR', 'Each message must be an object.');
      }
      const role = m.role === 'assistant' ? 'assistant' : m.role === 'user' ? 'user' : null;
      if (!role) {
        throw new NovaError('VALIDATION_ERROR', 'Message role must be "user" or "assistant".');
      }
      const content = typeof m.content === 'string' ? m.content.trim() : '';
      const rawAtts = Array.isArray(m.attachments) ? m.attachments : [];
      if (!content && rawAtts.length === 0) {
        throw new NovaError('VALIDATION_ERROR', 'Message must contain text or attachments.');
      }
      if (content.length > MAX_MESSAGE_CHARS) {
        throw new NovaError('VALIDATION_ERROR', `Message exceeds ${MAX_MESSAGE_CHARS} characters.`);
      }

      if (rawAtts.length > MAX_FILES_PER_REQUEST) {
        throw new NovaError('VALIDATION_ERROR', `Maximum ${MAX_FILES_PER_REQUEST} attachments per message.`);
      }

      const attachments = rawAtts.map((att) => {
        if (att.kind === 'image' && att.base64) {
          return processUploadedFile({ name: att.name || 'image.png', base64: att.base64 });
        }
        if (att.kind === 'document' && typeof att.extractedText === 'string') {
          return {
            name: String(att.name || 'document.txt').slice(0, 120),
            mimeType: String(att.mimeType || 'text/plain'),
            kind: 'document',
            extractedText: att.extractedText.slice(0, 32000)
          };
        }
        if (att.base64) {
          return processUploadedFile({ name: att.name || 'file.txt', base64: att.base64 });
        }
        throw new NovaError('VALIDATION_ERROR', 'Invalid attachment format.');
      });

      sanitizedMessages.push({ role, content, attachments });
    }

    return { conversationId, language, summary, stream, messages: sanitizedMessages };
  }

  function recordDiagnosticError(err, latencyMs, cfg) {
    diagnostics.lastErrorAt = new Date().toISOString();
    diagnostics.lastLatencyMs = latencyMs;
    diagnostics.lastError = {
      code: err.code || 'PROVIDER_ERROR',
      message: err.userMessage?.en || err.message,
      detail: maskSecrets(err.detail || '', cfg)
    };
    console.error(`[NOVA][ERROR] code=${err.code} status=${err.status} detail=${maskSecrets(err.detail || err.message, cfg)}`);
  }

  function recordDiagnosticSuccess(latencyMs) {
    diagnostics.lastSuccessAt = new Date().toISOString();
    diagnostics.lastLatencyMs = latencyMs;
    diagnostics.lastError = null;
  }

  const server = http.createServer(async (req, res) => {
    const cfg = resolveConfig();
    const origin = req.headers.origin;
    applySecurityHeaders(res, origin, cfg);

    if (req.method === 'OPTIONS') {
      res.writeHead(204);
      res.end();
      return;
    }

    const reqUrl = new URL(req.url, `http://${req.headers.host || 'localhost'}`);
    const pathname = reqUrl.pathname;
    const requestId = `req_${crypto.randomUUID()}`;

    // Protected API check
    if (pathname.startsWith('/api/') && !checkAuth(req, cfg)) {
      const err = new NovaError('UNAUTHORIZED_CLIENT');
      return sendJSON(res, 401, err.toPublicJSON(requestId, 'en', cfg));
    }

    // ---------- GET /api/health ----------
    if (req.method === 'GET' && pathname === '/api/health') {
      const pub = getPublicConfigStatus(cfg);
      return sendJSON(res, 200, {
        success: true,
        status: pub.configValid ? 'ready' : 'misconfigured',
        backendConnected: true,
        ...pub,
        diagnostics
      });
    }

    // ---------- POST /api/health/test ----------
    if (req.method === 'POST' && pathname === '/api/health/test') {
      const start = Date.now();
      const body = await readJsonBody(req).catch(() => ({}));
      const language = body.language === 'ar' ? 'ar' : 'en';
      const abortCtrl = new AbortController();
      req.on('close', () => {
        if (!res.writableEnded) abortCtrl.abort();
      });

      try {
        const result = await callProviderWithReliability({
          cfg,
          systemPrompt: 'You are NOVA 2.0. Reply with a short confirmation (under 12 words) that the connection is active.',
          messages: [{ role: 'user', content: 'Connection check: respond briefly.' }],
          stream: false,
          clientSignal: abortCtrl.signal
        });
        const latencyMs = Date.now() - start;
        recordDiagnosticSuccess(latencyMs);
        return sendJSON(res, 200, {
          success: true,
          requestId,
          provider: cfg.provider,
          model: result.model || cfg.model,
          latencyMs,
          replyPreview: result.content.slice(0, 120),
          isMock: Boolean(result.isMock)
        });
      } catch (err) {
        const latencyMs = Date.now() - start;
        const novaErr = err instanceof NovaError ? err : new NovaError('PROVIDER_ERROR', err.message);
        recordDiagnosticError(novaErr, latencyMs, cfg);
        return sendJSON(res, novaErr.status, {
          ...novaErr.toPublicJSON(requestId, language, cfg),
          latencyMs
        });
      }
    }

    // ---------- POST /api/upload ----------
    if (req.method === 'POST' && pathname === '/api/upload') {
      try {
        const body = await readJsonBody(req);
        const processed = processUploadedFile({ name: body.name, base64: body.base64 });
        return sendJSON(res, 200, {
          success: true,
          requestId,
          file: processed
        });
      } catch (err) {
        const novaErr = err instanceof NovaError ? err : new NovaError('VALIDATION_ERROR', err.message);
        return sendJSON(res, novaErr.status, novaErr.toPublicJSON(requestId, 'en', cfg));
      }
    }

    // ---------- POST /api/stt ----------
    if (req.method === 'POST' && pathname === '/api/stt') {
      const abortCtrl = new AbortController();
      req.on('close', () => {
        if (!res.writableEnded) abortCtrl.abort();
      });
      try {
        const body = await readJsonBody(req);
        const result = await transcribeAudio({
          cfg,
          base64Audio: body.audioBase64,
          mimeType: body.mimeType || 'audio/webm',
          language: body.language || 'en',
          signal: abortCtrl.signal
        });
        return sendJSON(res, 200, { success: true, requestId, text: result.text });
      } catch (err) {
        const novaErr = err instanceof NovaError ? err : new NovaError('PROVIDER_ERROR', err.message);
        return sendJSON(res, novaErr.status, novaErr.toPublicJSON(requestId, 'en', cfg));
      }
    }

    // ---------- POST /api/chat ----------
    if (req.method === 'POST' && pathname === '/api/chat') {
      diagnostics.totalRequests++;
      const start = Date.now();
      let parsed;
      try {
        const rawBody = await readJsonBody(req);
        parsed = validateChatPayload(rawBody, cfg);
      } catch (err) {
        const novaErr = err instanceof NovaError ? err : new NovaError('VALIDATION_ERROR', err.message);
        return sendJSON(res, novaErr.status, novaErr.toPublicJSON(requestId, 'en', cfg));
      }

      const abortCtrl = new AbortController();
      req.on('close', () => {
        if (!res.writableEnded) abortCtrl.abort();
      });

      const systemPrompt = buildNovaSystemPrompt({
        language: parsed.language,
        summary: parsed.summary
      });

      if (parsed.stream) {
        res.writeHead(200, {
          'Content-Type': 'text/event-stream; charset=utf-8',
          'Cache-Control': 'no-cache, no-transform',
          'Connection': 'keep-alive'
        });

        const writeEvent = (event, dataObj) => {
          if (res.writableEnded) return;
          res.write(`event: ${event}\ndata: ${JSON.stringify(dataObj)}\n\n`);
        };

        writeEvent('meta', { requestId, conversationId: parsed.conversationId, model: cfg.model });

        try {
          const result = await callProviderWithReliability({
            cfg,
            systemPrompt,
            messages: parsed.messages,
            stream: true,
            clientSignal: abortCtrl.signal,
            onToken: (delta) => writeEvent('delta', { delta })
          });
          const latencyMs = Date.now() - start;
          recordDiagnosticSuccess(latencyMs);
          writeEvent('done', {
            success: true,
            requestId,
            conversationId: parsed.conversationId,
            latencyMs,
            isMock: Boolean(result.isMock),
            message: { role: 'assistant', content: result.content, isMock: Boolean(result.isMock) }
          });
          res.end();
        } catch (err) {
          const latencyMs = Date.now() - start;
          const novaErr = err instanceof NovaError ? err : new NovaError('PROVIDER_ERROR', err.message);
          recordDiagnosticError(novaErr, latencyMs, cfg);
          writeEvent('error', novaErr.toPublicJSON(requestId, parsed.language, cfg));
          res.end();
        }
        return;
      }

      // Non-streaming JSON response
      try {
        const result = await callProviderWithReliability({
          cfg,
          systemPrompt,
          messages: parsed.messages,
          stream: false,
          clientSignal: abortCtrl.signal
        });
        const latencyMs = Date.now() - start;
        recordDiagnosticSuccess(latencyMs);
        return sendJSON(res, 200, {
          success: true,
          requestId,
          conversationId: parsed.conversationId,
          latencyMs,
          model: result.model || cfg.model,
          isMock: Boolean(result.isMock),
          message: {
            role: 'assistant',
            content: result.content,
            isMock: Boolean(result.isMock)
          }
        });
      } catch (err) {
        const latencyMs = Date.now() - start;
        const novaErr = err instanceof NovaError ? err : new NovaError('PROVIDER_ERROR', err.message);
        recordDiagnosticError(novaErr, latencyMs, cfg);
        return sendJSON(res, novaErr.status, novaErr.toPublicJSON(requestId, parsed.language, cfg));
      }
    }

    // ---------- Static Frontend Serving ----------
    if (req.method === 'GET') {
      let relPath = pathname === '/' ? 'nova_2_0_futuristic_ai_operating_interface.html' : pathname.replace(/^\/+/, '');
      const resolved = path.resolve(publicDir, relPath);
      if (!resolved.startsWith(publicDir + path.sep) && resolved !== publicDir) {
        res.writeHead(403);
        res.end('Forbidden');
        return;
      }
      if (fs.existsSync(resolved) && fs.statSync(resolved).isFile()) {
        const ext = path.extname(resolved).toLowerCase();
        res.writeHead(200, {
          'Content-Type': MIME_TYPES[ext] || 'application/octet-stream',
          'Cache-Control': 'no-cache'
        });
        fs.createReadStream(resolved).pipe(res);
        return;
      }
    }

    res.writeHead(404, { 'Content-Type': 'application/json; charset=utf-8' });
    res.end(JSON.stringify({ success: false, error: { code: 'NOT_FOUND', message: 'Route not found.' } }));
  });

  return server;
}

function listenWithPortFallback(server, host, startPort, maxAttempts = 10) {
  return new Promise((resolve, reject) => {
    let attempt = 0;
    const tryListen = (portToTry) => {
      const onError = (err) => {
        server.removeListener('error', onError);
        if (err.code === 'EADDRINUSE' && attempt < maxAttempts) {
          attempt++;
          tryListen(startPort === 0 ? 0 : startPort + attempt);
        } else {
          reject(err);
        }
      };
      server.once('error', onError);
      server.listen(portToTry, host, () => {
        server.removeListener('error', onError);
        resolve(server.address().port);
      });
    };
    tryListen(startPort);
  });
}

if (require.main === module) {
  const cfg = getConfig(path.resolve(__dirname, '..'));
  const pub = getPublicConfigStatus(cfg);
  const server = createNovaServer();
  listenWithPortFallback(server, cfg.host, cfg.port)
    .then((actualPort) => {
      const displayHost = cfg.host === '127.0.0.1' ? 'localhost' : cfg.host;
      console.log(`NOVA 2.0 Web Interface ready at: http://${displayHost}:${actualPort}`);
      console.log(`Mode: ${pub.mockMode ? 'DEMO MODE (MOCK AI — set AI_API_KEY in .env for live AI)' : `LIVE PROVIDER (${pub.provider} / ${pub.model})`}`);
    })
    .catch((err) => {
      console.error('NOVA 2.0 failed to start:', err.message);
      process.exit(1);
    });
}

module.exports = { createNovaServer };
