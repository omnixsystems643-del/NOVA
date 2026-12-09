'use strict';

const { validateConfigForChat, isMockMode } = require('../config');
const { NovaError } = require('../errors');
const { generateOpenAI } = require('./openaiAdapter');
const { generateGemini } = require('./geminiAdapter');
const { generateAnthropic } = require('./anthropicAdapter');
const { generateMock } = require('./mockAdapter');

const ADAPTERS = {
  openai: generateOpenAI,
  'openai-compatible': generateOpenAI,
  gemini: generateGemini,
  anthropic: generateAnthropic,
  mock: generateMock
};

function sleep(ms, signal) {
  return new Promise((resolve, reject) => {
    if (signal?.aborted) return reject(Object.assign(new Error('Aborted'), { name: 'AbortError' }));
    const timer = setTimeout(resolve, ms);
    const onAbort = () => {
      clearTimeout(timer);
      reject(Object.assign(new Error('Aborted'), { name: 'AbortError' }));
    };
    signal?.addEventListener('abort', onAbort, { once: true });
  });
}

async function callProviderWithReliability({ cfg, systemPrompt, messages, stream = false, onToken, clientSignal }) {
  const issues = validateConfigForChat(cfg);
  if (issues.length > 0) {
    throw new NovaError(issues[0].code, issues[0].message);
  }

  const effectiveProvider = isMockMode(cfg) ? 'mock' : cfg.provider;
  const adapter = ADAPTERS[effectiveProvider];
  if (!adapter) {
    throw new NovaError('UNSUPPORTED_PROVIDER', `Unsupported provider: ${cfg.provider}`);
  }

  const maxAttempts = stream ? 1 : 3;
  let lastErr = null;

  for (let attempt = 1; attempt <= maxAttempts; attempt++) {
    const controller = new AbortController();
    let timedOut = false;
    let clientAborted = false;

    const onClientAbort = () => {
      clientAborted = true;
      controller.abort();
    };
    if (clientSignal) {
      if (clientSignal.aborted) {
        throw new NovaError('REQUEST_ABORTED', 'Client disconnected or cancelled.');
      }
      clientSignal.addEventListener('abort', onClientAbort, { once: true });
    }

    const timeoutHandle = setTimeout(() => {
      timedOut = true;
      controller.abort();
    }, cfg.timeoutMs);

    try {
      const result = await adapter({
        cfg,
        systemPrompt,
        messages,
        signal: controller.signal,
        stream,
        onToken
      });
      clearTimeout(timeoutHandle);
      clientSignal?.removeEventListener('abort', onClientAbort);
      return { ...result, isMock: Boolean(result.isMock) };
    } catch (err) {
      clearTimeout(timeoutHandle);
      clientSignal?.removeEventListener('abort', onClientAbort);

      if (clientAborted) {
        throw new NovaError('REQUEST_ABORTED', 'Request cancelled by client.');
      }
      if (timedOut || err.name === 'AbortError') {
        lastErr = new NovaError('TIMEOUT', `Provider did not respond within ${cfg.timeoutMs}ms.`);
      } else if (err instanceof NovaError) {
        lastErr = err;
      } else {
        lastErr = new NovaError('NETWORK_ERROR', err.message || 'Unknown provider failure');
      }

      if (!lastErr.retryable || attempt >= maxAttempts) {
        throw lastErr;
      }

      const backoffMs = Math.min(400 * Math.pow(3, attempt - 1), 3000);
      try {
        await sleep(backoffMs, clientSignal);
      } catch (_) {
        throw new NovaError('REQUEST_ABORTED', 'Request cancelled during retry backoff.');
      }
    }
  }

  throw lastErr || new NovaError('PROVIDER_ERROR', 'Provider call failed.');
}

module.exports = { callProviderWithReliability, ADAPTERS };
