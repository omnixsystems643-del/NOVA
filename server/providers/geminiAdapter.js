'use strict';

const { NovaError, mapProviderHttpError } = require('../errors');

function formatMessagesForGemini(messages) {
  const contents = [];
  for (const msg of messages) {
    const role = msg.role === 'assistant' ? 'model' : 'user';
    const parts = [];
    const textDocs = Array.isArray(msg.attachments)
      ? msg.attachments.filter(a => a.kind === 'document' && a.extractedText)
      : [];

    let textContent = msg.content || '';
    if (textDocs.length > 0) {
      const docBlock = textDocs
        .map(d => `[Attached file: ${d.name} (${d.mimeType})]\n${d.extractedText}`)
        .join('\n\n');
      textContent = textContent ? `${textContent}\n\n${docBlock}` : docBlock;
    }

    if (textContent) parts.push({ text: textContent });

    if (Array.isArray(msg.attachments) && role === 'user') {
      for (const att of msg.attachments) {
        if (att.kind === 'image' && att.base64) {
          parts.push({
            inlineData: {
              mimeType: att.mimeType,
              data: att.base64
            }
          });
        }
      }
    }

    if (parts.length > 0) {
      contents.push({ role, parts });
    }
  }
  return contents;
}

async function generateGemini({ cfg, systemPrompt, messages, signal, stream = false, onToken }) {
  const endpointAction = stream ? 'streamGenerateContent?alt=sse' : 'generateContent';
  const url = `${cfg.baseUrl}/models/${encodeURIComponent(cfg.model)}:${endpointAction}`;

  const body = {
    systemInstruction: {
      parts: [{ text: systemPrompt }]
    },
    contents: formatMessagesForGemini(messages),
    generationConfig: {
      maxOutputTokens: cfg.maxTokens,
      temperature: cfg.temperature
    }
  };

  let res;
  try {
    res = await fetch(url, {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        'x-goog-api-key': cfg.apiKey
      },
      body: JSON.stringify(body),
      signal
    });
  } catch (err) {
    if (err.name === 'AbortError') throw err;
    throw new NovaError('NETWORK_ERROR', err.message);
  }

  if (!res.ok) {
    const errText = await res.text().catch(() => '');
    throw mapProviderHttpError(res.status, errText, cfg);
  }

  if (!stream) {
    let data;
    try {
      data = await res.json();
    } catch (_) {
      throw new NovaError('MALFORMED_RESPONSE', 'Gemini returned invalid JSON.');
    }
    const parts = data?.candidates?.[0]?.content?.parts || [];
    const text = parts.map(p => p.text || '').join('');
    if (!text.trim()) {
      throw new NovaError('EMPTY_RESPONSE', 'Gemini returned an empty response.');
    }
    return {
      content: text,
      usage: data.usageMetadata || null,
      model: cfg.model
    };
  }

  const reader = res.body.getReader();
  const decoder = new TextDecoder('utf-8');
  let buffer = '';
  let fullText = '';

  while (true) {
    const { done, value } = await reader.read();
    if (done) break;
    buffer += decoder.decode(value, { stream: true });
    const lines = buffer.split(/\r?\n/);
    buffer = lines.pop() || '';
    for (const line of lines) {
      const trimmed = line.trim();
      if (!trimmed.startsWith('data:')) continue;
      const payload = trimmed.slice(5).trim();
      if (!payload || payload === '[DONE]') continue;
      let parsed;
      try {
        parsed = JSON.parse(payload);
      } catch (_) {
        continue;
      }
      const parts = parsed?.candidates?.[0]?.content?.parts || [];
      const chunk = parts.map(p => p.text || '').join('');
      if (chunk) {
        fullText += chunk;
        if (onToken) onToken(chunk);
      }
    }
  }

  if (!fullText.trim()) {
    throw new NovaError('EMPTY_RESPONSE', 'Gemini stream ended without content.');
  }

  return { content: fullText, usage: null, model: cfg.model };
}

module.exports = { generateGemini, formatMessagesForGemini };
