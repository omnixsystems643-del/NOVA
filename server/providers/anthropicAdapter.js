'use strict';

const { NovaError, mapProviderHttpError } = require('../errors');

function formatMessagesForAnthropic(messages) {
  const out = [];
  for (const msg of messages) {
    const role = msg.role === 'assistant' ? 'assistant' : 'user';
    const blocks = [];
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

    if (Array.isArray(msg.attachments) && role === 'user') {
      for (const att of msg.attachments) {
        if (att.kind === 'image' && att.base64) {
          blocks.push({
            type: 'image',
            source: {
              type: 'base64',
              media_type: att.mimeType,
              data: att.base64
            }
          });
        }
      }
    }

    if (textContent) {
      blocks.push({ type: 'text', text: textContent });
    }

    if (blocks.length > 0) {
      out.push({ role, content: blocks });
    }
  }
  return out;
}

async function generateAnthropic({ cfg, systemPrompt, messages, signal, stream = false, onToken }) {
  const url = `${cfg.baseUrl}/messages`;

  const body = {
    model: cfg.model,
    system: systemPrompt,
    messages: formatMessagesForAnthropic(messages),
    max_tokens: cfg.maxTokens,
    temperature: cfg.temperature,
    stream: Boolean(stream)
  };

  let res;
  try {
    res = await fetch(url, {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        'x-api-key': cfg.apiKey,
        'anthropic-version': '2023-06-01'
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
      throw new NovaError('MALFORMED_RESPONSE', 'Anthropic returned invalid JSON.');
    }
    const text = (data?.content || [])
      .filter(b => b.type === 'text')
      .map(b => b.text || '')
      .join('');
    if (!text.trim()) {
      throw new NovaError('EMPTY_RESPONSE', 'Anthropic returned an empty response.');
    }
    return {
      content: text,
      usage: data.usage || null,
      model: data.model || cfg.model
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
      if (parsed.type === 'content_block_delta' && parsed.delta?.type === 'text_delta') {
        const chunk = parsed.delta.text || '';
        if (chunk) {
          fullText += chunk;
          if (onToken) onToken(chunk);
        }
      }
    }
  }

  if (!fullText.trim()) {
    throw new NovaError('EMPTY_RESPONSE', 'Anthropic stream ended without content.');
  }

  return { content: fullText, usage: null, model: cfg.model };
}

module.exports = { generateAnthropic, formatMessagesForAnthropic };
