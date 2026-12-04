/**
 * jeeval • Konfigurasi global bot
 * Semua nilai bisa diatur lewat file .env (copy dari .env.example)
 */
require('dotenv').config();

const path = require('path');

const config = {
  // ── Discord ────────────────────────────────────────────────
  TOKEN: process.env.DISCORD_TOKEN || '',
  // Prefix buat nge-trigger AI lewat pesan biasa (contoh: "ai!halo bestie")
  PREFIX: (process.env.PREFIX || 'ai!').toLowerCase(),

  // ── OpenRouter (AI) ────────────────────────────────────────
  OPENROUTER_API_KEY: process.env.OPENROUTER_API_KEY || '',
  // Model utama (murah & ngebut). Ganti di .env kalo mau model lain.
  AI_MODEL: process.env.AI_MODEL || 'z-ai/glm-5.3-flash',
  // Fallback kalau model utama down / ke-limit. Dipakai berurutan.
  // (semua ID terverifikasi ada di daftar model openrouter.ai/models)
  AI_FALLBACK_MODELS: (process.env.AI_FALLBACK_MODELS || 'z-ai/glm-5.3-flash,google/gemma-4-26b-a4b-it:free,deepseek/deepseek-v4.1-flash')
    .split(',')
    .map((m) => m.trim())
    .filter(Boolean),
  // Timeout manggil API AI (ms)
  AI_TIMEOUT_MS: 90000,

  // ── Persona & gaya bahasa ──────────────────────────────────
  // Level "gaul": full | semi | chill
  GAUL_LEVEL: process.env.GAUL_LEVEL || 'full',

  // ── Limit & safety ─────────────────────────────────────────
  // Cooldown chat AI per user (detik) biar nggak ke-spam
  AI_COOLDOWN_SEC: 6,
  // Max token jawaban AI
  AI_MAX_TOKENS: 700,
  // Maksimal riwayat chat yg diinget per user (pasangan tanya-jawab)
  AI_HISTORY_TURNS: 10,

  // ── Anti-spam default ──────────────────────────────────────
  ANTISPAM_MAX_MSGS: 5,
  ANTISPAM_WINDOW_SEC: 5,
  ANTISPAM_TIMEOUT_SEC: 600,
  ANTISPAM_MAX_MENTIONS: 6,

  // ── Leveling default ───────────────────────────────────────
  XP_MIN: 15,
  XP_MAX: 25,
  XP_COOLDOWN_SEC: 60,

  // ── Music ──────────────────────────────────────────────────
  MUSIC_MAX_QUEUE: 100,
  MUSIC_LEAVE_AFTER_SEC: 300,
  MUSIC_DEFAULT_VOLUME: 0.6,

  // ── Spotify DIRECT (audio Spotify asli, bukan via YouTube) ──
  // Butuh akun SPOTIFY PREMIUM (akun dedikasi yang siap kena risiko ToS:
  // Spotify bisa me-reset/terminate akun yang dipakai bot — JANGAN pakai akun utama).
  // Kosong → link Spotify tetap jalan via jalur YouTube (fallback lama).
  SPOTIFY_USERNAME: process.env.SPOTIFY_USERNAME || '',
  SPOTIFY_PASSWORD: process.env.SPOTIFY_PASSWORD || '',
  // Kualitas voris: 96kbps (HEMT bandwidth) | 160 (default Premium web) | 320 (hi-fi)
  SPOTIFY_QUALITY: process.env.SPOTIFY_QUALITY || 160,

  // ── Zona waktu buat fitur tanya jam/hari/bulan (non-AI) ─────
  TIMEZONE: process.env.TIMEZONE || 'Asia/Jakarta',

  // ── Warning otomatis ───────────────────────────────────────
  WARN_AUTO: [
    { warns: 3, action: 'timeout', durationMin: 60 },
    { warns: 5, action: 'timeout', durationMin: 1440 },
    { warns: 7, action: 'ban' }
  ],

  // ── Path ────────────────────────────────────────────────────
  DATA_DIR: path.join(__dirname, '..', 'data'),
  BOT_VERSION: require('../package.json').version
};

module.exports = config;
