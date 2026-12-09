'use strict';

const test = require('node:test');
const assert = require('node:assert/strict');
const http = require('node:http');
const path = require('node:path');
const { createNovaServer } = require('../server/index');

const ROOT_DIR = path.resolve(__dirname, '..');

function startMockProvider(handler) {
  return new Promise((resolve) => {
    const srv = http.createServer(handler);
    srv.listen(0, '127.0.0.1', () => {
      const addr = srv.address();
      resolve({ srv, url: `http://127.0.0.1:${addr.port}/v1` });
    });
  });
}

function startNova(configOverride) {
  return new Promise((resolve) => {
    const srv = createNovaServer({ rootDir: ROOT_DIR, configOverride });
    srv.listen(0, '127.0.0.1', () => {
      const addr = srv.address();
      resolve({ srv, baseUrl: `http://127.0.0.1:${addr.port}` });
    });
  });
}

test('NOVA 2.0 Backend Integration & Error Taxonomy Suite', async (t) => {
  let providerMode = 'ok';
  let lastProviderBody = null;
  let rateLimitHits = 0;

  const mock = await startMockProvider((req, res) => {
    const chunks = [];
    req.on('data', c => chunks.push(c));
    req.on('end', () => {
      const raw = Buffer.concat(chunks).toString('utf8');
      try { lastProviderBody = JSON.parse(raw); } catch (_) { lastProviderBody = null; }

      if (providerMode === 'invalid_key') {
        res.writeHead(401, { 'Content-Type': 'application/json' });
        res.end(JSON.stringify({ error: { message: 'Incorrect API key provided: sk-secret-test-key-123456' } }));
        return;
      }
      if (providerMode === 'model_404') {
        res.writeHead(404, { 'Content-Type': 'application/json' });
        res.end(JSON.stringify({ error: { message: 'Model not found' } }));
        return;
      }
      if (providerMode === 'rate_limit_then_ok') {
        rateLimitHits++;
        if (rateLimitHits === 1) {
          res.writeHead(429, { 'Content-Type': 'application/json' });
          res.end(JSON.stringify({ error: { message: 'Rate limit exceeded' } }));
          return;
        }
      }
      if (providerMode === 'malformed_json') {
        res.writeHead(200, { 'Content-Type': 'application/json' });
        res.end('{broken_json');
        return;
      }
      if (providerMode === 'empty_content') {
        res.writeHead(200, { 'Content-Type': 'application/json' });
        res.end(JSON.stringify({ choices: [{ message: { content: '   ' } }] }));
        return;
      }
      if (providerMode === 'timeout') {
        // Hold open longer than AI_TIMEOUT_MS
        setTimeout(() => {
          if (!res.writableEnded) {
            res.writeHead(200, { 'Content-Type': 'application/json' });
            res.end(JSON.stringify({ choices: [{ message: { content: 'Too late' } }] }));
          }
        }, 2500);
        return;
      }

      if (lastProviderBody?.stream) {
        res.writeHead(200, { 'Content-Type': 'text/event-stream' });
        res.write(`data: ${JSON.stringify({ choices: [{ delta: { content: 'Hello ' } }] })}\n\n`);
        res.write(`data: ${JSON.stringify({ choices: [{ delta: { content: 'from NOVA!' } }] })}\n\n`);
        res.write('data: [DONE]\n\n');
        res.end();
        return;
      }

      const lastUserMsg = [...(lastProviderBody?.messages || [])].reverse().find(m => m.role === 'user');
      const reply = typeof lastUserMsg?.content === 'string' && /[\u0600-\u06FF]/.test(lastUserMsg.content)
        ? 'مرحباً! الذكاء الاصطناعي يعمل بشكل حقيقي.'
        : `Real AI answer to: ${typeof lastUserMsg?.content === 'string' ? lastUserMsg.content : 'multimodal input'}`;

      res.writeHead(200, { 'Content-Type': 'application/json' });
      res.end(JSON.stringify({
        model: 'gpt-4o-mini',
        choices: [{ message: { role: 'assistant', content: reply } }]
      }));
    });
  });

  const nova = await startNova({
    provider: 'openai',
    model: 'gpt-4o-mini',
    baseUrl: mock.url,
    apiKey: 'sk-secret-test-key-123456',
    timeoutMs: 1200,
    maxTokens: 512,
    temperature: 0.7,
    contextLimit: 20,
    allowedOrigins: [],
    accessToken: '',
    stt: { baseUrl: '', model: 'whisper-1', apiKey: '' }
  });

  t.after(() => {
    nova.srv.close();
    mock.srv.close();
  });

  await t.test('GET /api/health reports status without exposing API key', async () => {
    const res = await fetch(`${nova.baseUrl}/api/health`);
    assert.equal(res.status, 200);
    const body = await res.json();
    assert.equal(body.success, true);
    assert.equal(body.provider, 'openai');
    assert.equal(body.model, 'gpt-4o-mini');
    assert.equal(body.apiKeyConfigured, true);
    assert.equal(JSON.stringify(body).includes('sk-secret-test-key-123456'), false);
  });

  await t.test('POST /api/health/test succeeds against real provider', async () => {
    providerMode = 'ok';
    const res = await fetch(`${nova.baseUrl}/api/health/test`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ language: 'en' })
    });
    assert.equal(res.status, 200);
    const data = await res.json();
    assert.equal(data.success, true);
    assert.ok(data.replyPreview.length > 0);
  });

  await t.test('POST /api/chat answers English question and preserves follow-up context', async () => {
    providerMode = 'ok';
    const res1 = await fetch(`${nova.baseUrl}/api/chat`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        conversationId: 'conv-test-1',
        language: 'en',
        messages: [{ role: 'user', content: 'Explain the difference between machine learning and deep learning.' }]
      })
    });
    assert.equal(res1.status, 200);
    const d1 = await res1.json();
    assert.equal(d1.success, true);
    assert.match(d1.message.content, /machine learning/i);

    const res2 = await fetch(`${nova.baseUrl}/api/chat`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        conversationId: 'conv-test-1',
        language: 'en',
        messages: [
          { role: 'user', content: 'Explain the difference between machine learning and deep learning.' },
          { role: 'assistant', content: d1.message.content },
          { role: 'user', content: 'Give me a simple example.' }
        ]
      })
    });
    assert.equal(res2.status, 200);
    assert.equal(lastProviderBody.messages.length, 4); // system + 3 turns
  });

  await t.test('POST /api/chat supports Arabic messages', async () => {
    providerMode = 'ok';
    const res = await fetch(`${nova.baseUrl}/api/chat`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        conversationId: 'conv-ar',
        language: 'ar',
        messages: [{ role: 'user', content: 'ما هو الذكاء الاصطناعي؟' }]
      })
    });
    assert.equal(res.status, 200);
    const data = await res.json();
    assert.match(data.message.content, /الذكاء الاصطناعي/);
  });

  await t.test('POST /api/chat streams SSE deltas', async () => {
    providerMode = 'ok';
    const res = await fetch(`${nova.baseUrl}/api/chat`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        conversationId: 'conv-stream',
        language: 'en',
        stream: true,
        messages: [{ role: 'user', content: 'Stream test' }]
      })
    });
    assert.equal(res.status, 200);
    const text = await res.text();
    assert.match(text, /event: delta/);
    assert.match(text, /Hello from NOVA!/);
  });

  await t.test('Diagnoses invalid API key (401) without leaking secret', async () => {
    providerMode = 'invalid_key';
    const res = await fetch(`${nova.baseUrl}/api/chat`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ messages: [{ role: 'user', content: 'hi' }] })
    });
    assert.equal(res.status, 401);
    const raw = await res.text();
    assert.equal(raw.includes('sk-secret-test-key-123456'), false);
    const data = JSON.parse(raw);
    assert.equal(data.error.code, 'INVALID_API_KEY');
  });

  await t.test('Diagnoses unavailable model (404)', async () => {
    providerMode = 'model_404';
    const res = await fetch(`${nova.baseUrl}/api/chat`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ messages: [{ role: 'user', content: 'hi' }] })
    });
    assert.equal(res.status, 404);
    const data = await res.json();
    assert.equal(data.error.code, 'MODEL_NOT_FOUND');
  });

  await t.test('Retries transient 429 rate limit with backoff and succeeds', async () => {
    rateLimitHits = 0;
    providerMode = 'rate_limit_then_ok';
    const res = await fetch(`${nova.baseUrl}/api/chat`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ messages: [{ role: 'user', content: 'retry test' }] })
    });
    assert.equal(res.status, 200);
    assert.equal(rateLimitHits, 2);
  });

  await t.test('Handles malformed JSON (502), empty response (502), and timeout (504)', async () => {
    providerMode = 'malformed_json';
    const r1 = await fetch(`${nova.baseUrl}/api/chat`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ messages: [{ role: 'user', content: 'hi' }] })
    });
    assert.equal(r1.status, 502);
    assert.equal((await r1.json()).error.code, 'MALFORMED_RESPONSE');

    providerMode = 'empty_content';
    const r2 = await fetch(`${nova.baseUrl}/api/chat`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ messages: [{ role: 'user', content: 'hi' }] })
    });
    assert.equal(r2.status, 502);
    assert.equal((await r2.json()).error.code, 'EMPTY_RESPONSE');

    providerMode = 'timeout';
    const r3 = await fetch(`${nova.baseUrl}/api/chat`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ messages: [{ role: 'user', content: 'hi' }] })
    });
    assert.equal(r3.status, 504);
    assert.equal((await r3.json()).error.code, 'TIMEOUT');
  });

  await t.test('POST /api/upload validates magic bytes, extensions, and accepts real PNG & TXT', async () => {
    // Valid 1x1 PNG
    const pngB64 = 'iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAQAAAC1HAwCAAAAC0lEQVR42mNk+A8AAQUBAScY42YAAAAASUVORK5CYII=';
    const okPng = await fetch(`${nova.baseUrl}/api/upload`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ name: 'dot.png', base64: pngB64 })
    });
    assert.equal(okPng.status, 200);
    const pngJson = await okPng.json();
    assert.equal(pngJson.file.kind, 'image');

    // Spoofed PNG (plain text disguised as .png)
    const spoofed = await fetch(`${nova.baseUrl}/api/upload`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ name: 'fake.png', base64: Buffer.from('not a png').toString('base64') })
    });
    assert.equal(spoofed.status, 415);

    // Unsupported extension
    const badExt = await fetch(`${nova.baseUrl}/api/upload`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ name: 'malware.exe', base64: Buffer.from('MZ').toString('base64') })
    });
    assert.equal(badExt.status, 415);

    // Valid TXT
    const okTxt = await fetch(`${nova.baseUrl}/api/upload`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ name: 'notes.txt', base64: Buffer.from('NOVA telemetry log').toString('base64') })
    });
    assert.equal(okTxt.status, 200);
    assert.equal((await okTxt.json()).file.extractedText, 'NOVA telemetry log');
  });

  await t.test('Static HTML/JS assets never contain API keys and block path traversal', async () => {
    const htmlRes = await fetch(`${nova.baseUrl}/`);
    assert.equal(htmlRes.status, 200);
    const html = await htmlRes.text();
    assert.equal(html.includes('sk-secret-test-key-123456'), false);
    assert.ok(htmlRes.headers.get('content-security-policy').includes("script-src 'self'"));

    const travRes = await fetch(`${nova.baseUrl}/../package.json`);
    assert.ok(travRes.status === 403 || travRes.status === 404);
  });
});
