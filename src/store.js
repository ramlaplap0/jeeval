/**
 * Jeeval AI • Penyimpanan data JSON dengan cache in-memory + flush debounced
 * (hemat I/O flash storage — penting buat jalan di Termux/HP)
 */
const fs = require('fs');
const path = require('path');
const config = require('./config');

const DATA_DIR = config.DATA_DIR;
const cache = new Map(); // filename → { data, timer }
const FLUSH_DELAY_MS = 500;

/** Pastikan folder data ada */
function ensureDir() {
  if (!fs.existsSync(DATA_DIR)) fs.mkdirSync(DATA_DIR, { recursive: true });
}

/**
 * Baca JSON (cached — object yang sama dikembalikan terus, aman buat dimutasi).
 * Kalau file nggak ada / corrupt → default (object live, bisa dimutasi caller).
 */
function readJSON(filename, defaultVal = {}) {
  if (cache.has(filename)) return cache.get(filename).data;

  ensureDir();
  const file = path.join(DATA_DIR, filename);
  let data = defaultVal;
  try {
    if (fs.existsSync(file)) {
      data = JSON.parse(fs.readFileSync(file, 'utf8'));
    }
  } catch {
    data = defaultVal; // file corrupt → mulai dari default, jangan crash
  }
  cache.set(filename, { data, timer: null });
  return data;
}

/**
 * Tandai DB kotor → auto-flush ke disk setelah FLUSH_DELAY_MS (debounced).
 * Object yang di-passing harus object hasil readJSON (cached reference).
 */
function writeJSON(filename, data) {
  const entry = cache.get(filename);
  if (entry && entry.data === data) {
    scheduleFlush(filename);
    return;
  }
  // data baru (bukan dari cache) → replace cache + flush
  cache.set(filename, { data, timer: null });
  scheduleFlush(filename);
}

function scheduleFlush(filename) {
  const entry = cache.get(filename);
  if (!entry) return;
  clearTimeout(entry.timer);
  entry.timer = setTimeout(() => {
    entry.timer = null;
    try {
      ensureDir();
      const file = path.join(DATA_DIR, filename);
      const tmp = file + '.tmp';
      fs.writeFileSync(tmp, JSON.stringify(entry.data, null, 2), 'utf8');
      fs.renameSync(tmp, file);
    } catch (err) {
      console.error(`[store] gagal flush ${filename}:`, err.message);
    }
  }, FLUSH_DELAY_MS);
  entry.timer.unref?.();
}

/** Flush semua sekarang (dipanggil pas bot mati rapi) */
function flushAll() {
  for (const [filename, entry] of cache) {
    if (entry.timer) {
      clearTimeout(entry.timer);
      entry.timer = null;
      try {
        ensureDir();
        fs.writeFileSync(path.join(DATA_DIR, filename), JSON.stringify(entry.data, null, 2), 'utf8');
      } catch {}
    }
  }
}

/** Alias kompatibilitas — sama dengan writeJSON */
function save(filename, data) {
  writeJSON(filename, data);
}

module.exports = { readJSON, writeJSON, save, ensureDir, flushAll, DATA_DIR };
