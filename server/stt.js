'use strict';

const { NovaError, mapProviderHttpError } = require('./errors');
const { isPlaceholderKey } = require('./config');

async function transcribeAudio({ cfg, base64Audio, mimeType = 'audio/webm', language = 'en', signal }) {
  if (!cfg.stt.baseUrl || isPlaceholderKey(cfg.stt.apiKey)) {
    throw new NovaError('STT_NOT_CONFIGURED', 'No STT_BASE_URL / STT_API_KEY configured on server.');
  }

  const cleanB64 = String(base64Audio || '').replace(/^data:[^;]+;base64,/, '').replace(/\s+/g, '');
  if (!cleanB64) {
    throw new NovaError('VALIDATION_ERROR', 'Audio payload is empty.');
  }

  const audioBuf = Buffer.from(cleanB64, 'base64');
  if (audioBuf.length === 0 || audioBuf.length > 15 * 1024 * 1024) {
    throw new NovaError('UPLOAD_TOO_LARGE', 'Audio recording must be between 1 byte and 15 MB.');
  }

  const ext = mimeType.includes('mp4') ? 'm4a' : mimeType.includes('ogg') ? 'ogg' : 'webm';
  const formData = new FormData();
  const blob = new Blob([audioBuf], { type: mimeType });
  formData.append('file', blob, `recording.${ext}`);
  formData.append('model', cfg.stt.model || 'whisper-1');
  if (language === 'ar' || language === 'en') {
    formData.append('language', language);
  }

  const url = `${cfg.stt.baseUrl}/audio/transcriptions`;
  let res;
  try {
    res = await fetch(url, {
      method: 'POST',
      headers: {
        'Authorization': `Bearer ${cfg.stt.apiKey}`
      },
      body: formData,
      signal
    });
  } catch (err) {
    if (err.name === 'AbortError') throw new NovaError('TIMEOUT', 'Speech-to-text request timed out.');
    throw new NovaError('NETWORK_ERROR', err.message);
  }

  if (!res.ok) {
    const errText = await res.text().catch(() => '');
    throw mapProviderHttpError(res.status, errText, cfg);
  }

  let data;
  try {
    data = await res.json();
  } catch (_) {
    throw new NovaError('MALFORMED_RESPONSE', 'STT service returned invalid JSON.');
  }

  const text = (data?.text || '').trim();
  if (!text) {
    throw new NovaError('EMPTY_RESPONSE', 'No speech detected in audio recording.');
  }

  return { text };
}

module.exports = { transcribeAudio };
