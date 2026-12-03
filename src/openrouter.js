/**
 * Jeeval AI • Helper manggil OpenRouter API (tanpa SDK, fetch native Node 18+)
 * Support fallback model otomatis kalau model utama error/rate-limit.
 */
const config = require('./config');

const API_URL = 'https://openrouter.ai/api/v1/chat/completions';

/**
 * Chat completion ke OpenRouter.
 * @param {Array<{role:string,content:string}>} messages
 * @param {object} opts - { model, maxTokens, temperature }
 * @returns {Promise<string>} isi jawaban (plain text)
 */
async function openrouterChat(messages, opts = {}) {
  if (!config.OPENROUTER_API_KEY) {
    throw new Error('OPENROUTER_API_KEY belum diisi di file .env ya bestie!');
  }

  const modelsToTry = [
    opts.model || config.AI_MODEL,
    ...config.AI_FALLBACK_MODELS
  ].filter(Boolean);

  let lastErr;
  for (const model of modelsToTry) {
    try {
      return await callModel(model, messages, opts);
    } catch (err) {
      lastErr = err;
      // Model gagal → coba model berikutnya (fallback chain)
      if (model !== modelsToTry[modelsToTry.length - 1]) continue;
    }
  }
  throw lastErr;
}

async function callModel(model, messages, opts) {
  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), config.AI_TIMEOUT_MS);

  try {
    const res = await fetch(API_URL, {
      method: 'POST',
      signal: controller.signal,
      headers: {
        'Authorization': `Bearer ${config.OPENROUTER_API_KEY}`,
        'Content-Type': 'application/json',
        'HTTP-Referer': 'https://github.com/jeeval-bot',
        'X-Title': 'Jeeval AI Discord Bot'
      },
      body: JSON.stringify({
        model,
        messages,
        temperature: opts.temperature ?? 0.8,
        max_tokens: opts.maxTokens ?? config.AI_MAX_TOKENS
      })
    });

    if (!res.ok) {
      const body = await res.text().catch(() => '');
      throw new Error(`OpenRouter ${res.status} (${model}): ${body.slice(0, 200)}`);
    }

    const data = await res.json();
    const content = data?.choices?.[0]?.message?.content;
    if (!content || !content.trim()) {
      throw new Error(`Model ${model} balas kosong`);
    }
    return content.trim();
  } finally {
    clearTimeout(timer);
  }
}

module.exports = { openrouterChat };
