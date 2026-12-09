'use strict';

const { NovaError, mapProviderHttpError } = require('../errors');

function formatMessagesForOpenAI(systemPrompt, messages) {
  const out = [{ role: 'system', content: systemPrompt }];
  for (const msg of messages) {
    const hasImages = Array.isArray(msg.attachments) && msg.attachments.some(a => a.kind === 'image' && a.base64);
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

    if (hasImages && msg.role === 'user') {
      const contentParts = [];
      if (textContent) contentParts.push({ type: 'text', text: textContent });
      for (const att of msg.attachments) {
        if (att.kind === 'image' && att.base64) {
          contentParts.push({
            type: 'image_url',
            image_url: { url: `data:${att.mimeType};base64,${att.base64}` }
          });
        }
      }
      out.push({ role: 'user', content: contentParts });
    } else {
      out.push({ role: msg.role, content: textContent });
    }
  }
  return out;
}

async function generateOpenAI({ cfg, systemPrompt, messages, signal, stream = false, onToken }) {
  const url = `${cfg.baseUrl}/chat/completions`;
  const headers = {
    'Content-Type': 'application/json'
  };
  if (cfg.apiKey) {
    headers['Authorization'] = `Bearer ${cfg.apiKey}`;
  }

  const body = {
    model: cfg.model,
    messages: formatMessagesForOpenAI(systemPrompt, messages),
    max_tokens: cfg.maxTokens,
    temperature: cfg.temperature,
    stream: Boolean(stream)
  };

  let res;
  try {
    res = await fetch(url, {
      method: 'POST',
      headers,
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
      throw new NovaError('MALFORMED_RESPONSE', 'Provider returned invalid JSON.');
    }
    const content = data?.choices?.[0]?.message?.content;
    if (typeof content !== 'string' || !content.trim()) {
      throw new NovaError('EMPTY_RESPONSE', 'No assistant message content in provider response.');
    }
    return {
      content,
      usage: data.usage || null,
      model: data.model || cfg.model
    };
  }

  // SSE Streaming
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
      if (payload === '[DONE]') continue;
      let parsed;
      try {
        parsed = JSON.parse(payload);
      } catch (_) {
        continue;
      }
      const delta = parsed?.choices?.[0]?.delta?.content;
      if (typeof delta === 'string' && delta.length > 0) {
        fullText += delta;
        if (onToken) onToken(delta);
      }
    }
  }

  if (!fullText.trim()) {
    throw new NovaError('EMPTY_RESPONSE', 'Stream completed without assistant content.');
  }

  return { content: fullText, usage: null, model: cfg.model };
}

module.exports = { generateOpenAI, formatMessagesForOpenAI };
