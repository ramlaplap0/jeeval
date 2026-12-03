/**
 * Jeeval AI • Modul AI utama: chat gaul + memori per user + translate
 */
const config = require('../config');
const { openrouterChat } = require('../openrouter');
const { personaPrompt, buildChatMessages, translatorPrompt, langName, looksIndonesian } = require('../prompts');
const { readJSON, writeJSON } = require('../store');
const { sanitizeAIOutput } = require('../util');

// ── Memori chat per user (riwayat maks N pasangan) ─────────────
const HISTORY_FILE = 'ai_history.json';
const history = readJSON(HISTORY_FILE, {}); // { userId: [{role, content}] }

function getHistory(userId) {
  return history[userId] || [];
}

/** Tambah satu giliran (Q&A) ke memori user, jaga max AI_HISTORY_TURNS pasangan */
function pushHistory(userId, userMsg, botMsg) {
  if (!history[userId]) history[userId] = [];
  history[userId].push({ role: 'user', content: userMsg });
  history[userId].push({ role: 'assistant', content: botMsg });
  const maxTurns = config.AI_HISTORY_TURNS * 2;
  if (history[userId].length > maxTurns) {
    history[userId] = history[userId].slice(-maxTurns);
  }
  writeJSON(HISTORY_FILE, history);
}

/** Reset memori */
function resetHistory(userId) {
  delete history[userId];
  writeJSON(HISTORY_FILE, history);
}

/** Potong jawaban biar muat di Discord */
function fit(text, max = 1900) {
  let t = String(text || '').trim();
  if (t.length > max) t = t.slice(0, max - 3) + '\n…(kepotong, minta lanjutan ke gue ya bestie)';
  return t;
}

// ── CHAT: tanya Jeeval AI ──────────────────────────────────────────
async function chat(userId, userMsg) {
  const messages = buildChatMessages({
    systemPrompt: personaPrompt(),
    history: getHistory(userId),
    userMsg
  });
  const raw = await openrouterChat(messages, {});
  const reply = sanitizeAIOutput(raw); // buang emoji & em-dash — output natural kayak chat manusia
  pushHistory(userId, userMsg, reply);
  return reply;
}

/** Regenerate: buang jawaban terakhir dari memori lalu tanya ulang */
async function regenerate(userId, lastQuestion) {
  if (!history[userId] || history[userId].length === 0) return null;
  // buang pasangan terakhir (assistant + user) dari memori
  history[userId].pop();
  history[userId].pop();
  return chat(userId, lastQuestion);
}

// ── TRANSLATE ───────────────────────────────────────────────────
/**
 * Terjemahkan teks. target = kode bahasa ('en', 'id', 'ja', ...).
 * source: null = auto-detect.
 * return { text, targetName, sourceName }
 */
async function translate(text, target, source = null) {
  const targetName = langName(target) || 'English';
  const sourceName = source ? langName(source) || 'auto-detected' : 'auto-detected';
  const messages = [
    { role: 'system', content: translatorPrompt(targetName, source ? langName(source) : null) },
    { role: 'user', content: String(text) }
  ];
  const out = await openrouterChat(messages, { temperature: 0.3, maxTokens: 900 });
  return { text: sanitizeAIOutput(out), targetName, sourceName };
}

/** Mode auto: kalau teks Indonesia → terjemah ke English; kalau bukan → ke Indonesian */
function autoTarget(text) {
  return looksIndonesian(text) ? 'en' : 'id';
}

module.exports = { chat, regenerate, translate, resetHistory, getHistory, pushHistory, autoTarget };
