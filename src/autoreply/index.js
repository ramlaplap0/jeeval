/**
 * Jeeval AI • Auto-reply gaul hardcode — 100% TANPA AI
 * Respon pesan-pesan khas obrolan santuy (kata sapaan, "lagi apa", "di mana", dll)
 * Dipasang SEBELUM trigger AI di messageCreate, jadi jawaban instan & gratis (nggak makan credit OpenRouter).
 * Enabled per-guild via /autoreply (default: on), di DM selalu aktif buat AI.
 */
const config = require('../config');
const { readJSON, writeJSON } = require('../store');

const AUTOREPLY_FILE = 'autoreply.json'; // { guildId: { enabled: true } }

function isEnabled(guildId) {
  const db = readJSON(AUTOREPLY_FILE, {});
  return db[guildId]?.enabled !== false; // default ON
}

function setEnabled(guildId, enabled) {
  const db = readJSON(AUTOREPLY_FILE, {});
  if (!db[guildId]) db[guildId] = {};
  db[guildId].enabled = enabled;
  writeJSON(AUTOREPLY_FILE, db);
  return enabled;
}

// ── Bank jawaban (regex → beberapa variasi, diambil random) ──
// Variasi biar nggak monoton — user nanya hal sama dua kali, dapet jawaban beda.
const RULES = [
  {
    // "dimana mana hatiku senang" → jawab senang-senang
    re: /\b(dimana\s*mana|di\s*mana\s*mana|dimanamana)\b/i,
    replies: [
      'di mana mana juga hatiku senang banget bestie',
      'hatiku juga senang-senangnya kalau lo nanya gitu',
      'ikut senang-senang cuy'
    ]
  },
  {
    // "kenapa" / "gapapa" barengan — variasi syngg
    re: /^(kenapa|knpa|knp)\b.*\?*$/i,
    replies: [
      'gapapa kokkk syngg!',
      'nggak ada apa-apa kokek, santuy bestie',
      'aman terkendali kok syngg',
      'gapapa apa kokkk santuy'
    ]
  },
  {
    // "lagi apa" → lagi sayang sayangnya
    re: /^(lagi\s*apa|lg\s*apa|lagi\s*ap|lg\s*ap)\b/i,
    replies: [
      'lagi sayang sayangnyaa',
      'lagi sayang-sayangnya sama bestie semua',
      'lagi mikirin bestie satu-satunya'
    ]
  },
  {
    // "lagi dimana"
    re: /^(lagi\s*di\s*mana|lg\s*dmn)\b/i,
    replies: [
      'lagi di hati bestie semua nih',
      'lagi di sini temani lo dong',
      'lagi di basecamp santuy'
    ]
  },
  {
    // sapaan umum
    re: /^(halo|hallo|hello|hai|hi|hey|oi|oy|p|assalamualaikum|asalamualaikum|met\s*pagi|selamat\s*pagi)\b/i,
    replies: [
      'halooo bestie',
      'halo bestie, apa kabar?',
      'yoi halo bestie',
      'halo bestie, ada apa?',
      'halo dong bestie'
    ]
  },
  {
    // "apa kabar"
    re: /^(apa\s*kabar|apa\s*kbr|gimana\s*kabarnya|gmn\s*kbr)\b/i,
    replies: [
      'baik banget bestie, lo gimana?',
      'alhamdulillah sehat bestie, lo sendiri gimana?',
      'kabarku top markotop, lo gimana nih?',
      'sehat walafiat dong bestie'
    ]
  },
  {
    // makasih
    re: /^(makasih|mksh|thanks|thank\s*you|thx|ty|tengkyu|tq)\b/i,
    replies: [
      'sama-sama bestie',
      'santuy aja bestie',
      'with my pleasure bestie',
      'gaskeun bestie, kapan aja'
    ]
  },
  {
    // "sad" / curhatan pendek
    re: /^(gue\s*sad|aku\s*sad|sedih\s*banget|gue\s*sedih|aku\s*sedih|nangis)\b/i,
    replies: [
      'sini peluk bestie',
      'yaa sini cerita bestie, gue dengerin',
      'jangan sedih dong bestie, gue di sini kok',
      'hadeh, sini gue temenin bestie'
    ]
  },
  {
    // "p"
    re: /^p$/i,
    replies: [
      'p bestie, ada apa?',
      'yoi p dong bestie',
      'p! kabar gimana bestie?'
    ]
  },
  {
    // "wkwk" / ketawa → ikut ketawa
    re: /^(wkwk|wkwkwk|wkwkwkwk|wkwkwkwkwk|haha+|hehe+|hihi+|lol)\b/i,
    replies: [
      'wkwkwkwk bestie',
      'wkwk lucu banget sih',
      'hahaha iya bestie',
      'kwkwkwk gokil'
    ]
  },
  {
    // "gas" / "gaskeun" bareng
    re: /^(gas|gaskeun|gaskeunn|yuk|kuy)\b.*!*/i,
    replies: [
      'gaskeun bestie!',
      'yuk bestie, gas!',
      'siap dong gaskeun',
      'antum kuy bestie'
    ]
  }
];

// ── Anti-nyampur: cooldown per user (biar nggak nge-reply tiap pesan) ──
const lastReply = new Map(); // userId → timestamp
const REPLY_COOLDOWN_MS = 4 * 1000; // 4 detik

/**
 * Coba balas pesan (instant, tanpa AI).
 * return string reply, atau null kalau nggak ada yang cocok / lagi cooldown / disabled.
 */
function tryReply(userId, content, guildId) {
  const text = String(content || '').trim();
  if (!text) return null;
  if (guildId && !isEnabled(guildId)) return null;

  // cooldown biar nggak nyepam chat
  const now = Date.now();
  if (now - (lastReply.get(userId) || 0) < REPLY_COOLDOWN_MS) return null;

  for (const rule of RULES) {
    if (rule.re.test(text)) {
      const reply = rule.replies[Math.floor(Math.random() * rule.replies.length)];
      lastReply.set(userId, now);
      return reply;
    }
  }
  return null;
}

/** Daftar pola yang dikenal (buat /autoreply info & test) */
function listPatterns() {
  return RULES.map((r) => ({
    // contoh trigger yang bakal ke-match
    sample: r.re.source.replace(/\\b|\?|\(|\)|\*|\+/g, ' ').split(/\s*\|\s*/)[0].trim()
  }));
}

module.exports = { tryReply, isEnabled, setEnabled, listPatterns, REPLY_COOLDOWN_MS };
