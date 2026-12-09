'use strict';

const fs = require('node:fs');
const path = require('node:path');

const SUPPORTED_PROVIDERS = new Set([
  'openai',
  'gemini',
  'anthropic',
  'openai-compatible',
  'mock'
]);

const DEFAULT_BASE_URLS = {
  openai: 'https://api.openai.com/v1',
  gemini: 'https://generativelanguage.googleapis.com/v1beta',
  anthropic: 'https://api.anthropic.com/v1',
  'openai-compatible': '',
  mock: 'http://local-mock'
};

function loadDotEnv(envPath) {
  if (!fs.existsSync(envPath)) return;
  const content = fs.readFileSync(envPath, 'utf8');
  for (const rawLine of content.split(/\r?\n/)) {
    const line = rawLine.trim();
    if (!line || line.startsWith('#')) continue;
    const eqIdx = line.indexOf('=');
    if (eqIdx <= 0) continue;
    const key = line.slice(0, eqIdx).trim();
    let val = line.slice(eqIdx + 1).trim();
    if ((val.startsWith('"') && val.endsWith('"')) || (val.startsWith("'") && val.endsWith("'"))) {
      val = val.slice(1, -1);
    }
    if (process.env[key] === undefined) {
      process.env[key] = val;
    }
  }
}

function getConfig(rootDir = process.cwd()) {
  loadDotEnv(path.join(rootDir, '.env'));

  const provider = (process.env.AI_PROVIDER || 'openai').trim().toLowerCase();
  const model = (process.env.AI_MODEL || (provider === 'openai' ? 'gpt-4o-mini' : '')).trim();
  const baseUrlRaw = (process.env.AI_BASE_URL || DEFAULT_BASE_URLS[provider] || '').trim();
  const baseUrl = baseUrlRaw.replace(/\/+$/, '');
  const apiKey = (process.env.AI_API_KEY || '').trim();
  const strictProvider = process.env.NOVA_STRICT_PROVIDER === 'true';

  const timeoutParsed = Number(process.env.AI_TIMEOUT_MS || 60000);
  const timeoutMs = Number.isFinite(timeoutParsed) && timeoutParsed >= 1000 && timeoutParsed <= 300000
    ? timeoutParsed
    : 60000;

  const maxTokensParsed = Number(process.env.AI_MAX_TOKENS || 2048);
  const maxTokens = Number.isFinite(maxTokensParsed) && maxTokensParsed >= 64 && maxTokensParsed <= 32768
    ? maxTokensParsed
    : 2048;

  const tempParsed = Number(process.env.AI_TEMPERATURE ?? 0.7);
  const temperature = Number.isFinite(tempParsed) && tempParsed >= 0 && tempParsed <= 2
    ? tempParsed
    : 0.7;

  const ctxParsed = Number(process.env.AI_CONTEXT_LIMIT || 20);
  const contextLimit = Number.isFinite(ctxParsed) && ctxParsed >= 2 && ctxParsed <= 100
    ? ctxParsed
    : 20;

  const portParsed = Number(process.env.PORT || 3000);
  const port = Number.isFinite(portParsed) && portParsed >= 0 && portParsed <= 65535
    ? portParsed
    : 3000;

  const host = (process.env.HOST || '127.0.0.1').trim();
  const allowedOrigins = (process.env.NOVA_ALLOWED_ORIGINS || '')
    .split(',')
    .map(s => s.trim())
    .filter(Boolean);

  const accessToken = (process.env.NOVA_ACCESS_TOKEN || '').trim();

  const sttBaseUrl = (process.env.STT_BASE_URL || (provider === 'openai' ? DEFAULT_BASE_URLS.openai : '')).trim().replace(/\/+$/, '');
  const sttModel = (process.env.STT_MODEL || 'whisper-1').trim();
  const sttApiKey = (process.env.STT_API_KEY || (provider === 'openai' ? apiKey : '')).trim();

  return {
    provider,
    model,
    baseUrl,
    apiKey,
    strictProvider,
    timeoutMs,
    maxTokens,
    temperature,
    contextLimit,
    port,
    host,
    allowedOrigins,
    accessToken,
    stt: {
      baseUrl: sttBaseUrl,
      model: sttModel,
      apiKey: sttApiKey
    }
  };
}

function isPlaceholderKey(key) {
  if (!key) return true;
  const lower = key.toLowerCase();
  return lower === 'your_api_key_here' || lower === 'changeme' || lower.startsWith('replace_with_');
}

function isMockMode(cfg) {
  if (cfg.provider === 'mock') return true;
  if (!cfg.strictProvider && isPlaceholderKey(cfg.apiKey) && cfg.provider !== 'openai-compatible') {
    return true;
  }
  return false;
}

function validateConfigForChat(cfg) {
  if (isMockMode(cfg)) {
    return [];
  }

  const issues = [];
  if (!SUPPORTED_PROVIDERS.has(cfg.provider)) {
    issues.push({
      code: 'UNSUPPORTED_PROVIDER',
      message: `Unsupported AI_PROVIDER: "${cfg.provider}". Supported: openai, gemini, anthropic, openai-compatible, mock.`
    });
  }
  if (!cfg.model) {
    issues.push({
      code: 'MISSING_MODEL',
      message: 'AI_MODEL is not configured.'
    });
  }
  if (!cfg.baseUrl || !/^https?:\/\//i.test(cfg.baseUrl)) {
    issues.push({
      code: 'INVALID_ENDPOINT',
      message: 'AI_BASE_URL must be a valid http:// or https:// URL.'
    });
  }
  if (isPlaceholderKey(cfg.apiKey) && cfg.provider !== 'openai-compatible') {
    issues.push({
      code: 'MISSING_API_KEY',
      message: 'AI_API_KEY is missing or still set to a placeholder.'
    });
  }
  return issues;
}

function maskSecrets(text, cfg) {
  if (!text || typeof text !== 'string') return '';
  let safe = text;
  const secrets = [cfg?.apiKey, cfg?.stt?.apiKey, cfg?.accessToken].filter(s => s && s.length >= 6);
  for (const s of secrets) {
    safe = safe.split(s).join('[REDACTED]');
  }
  safe = safe.replace(/\b(sk-[A-Za-z0-9_-]{10,}|AIza[0-9A-Za-z_-]{15,})\b/g, '[REDACTED]');
  return safe;
}

function getPublicConfigStatus(cfg) {
  const mockMode = isMockMode(cfg);
  const issues = validateConfigForChat(cfg);
  return {
    provider: mockMode ? 'mock' : cfg.provider,
    configuredProvider: cfg.provider,
    model: mockMode ? 'nova-local-mock' : (cfg.model || null),
    mockMode,
    baseUrlConfigured: Boolean(cfg.baseUrl),
    apiKeyConfigured: !isPlaceholderKey(cfg.apiKey),
    timeoutMs: cfg.timeoutMs,
    contextLimit: cfg.contextLimit,
    sttConfigured: Boolean(cfg.stt.baseUrl && !isPlaceholderKey(cfg.stt.apiKey)),
    authRequired: Boolean(cfg.accessToken),
    configValid: issues.length === 0,
    configIssues: issues
  };
}

module.exports = {
  SUPPORTED_PROVIDERS,
  DEFAULT_BASE_URLS,
  getConfig,
  isPlaceholderKey,
  isMockMode,
  validateConfigForChat,
  maskSecrets,
  getPublicConfigStatus
};
