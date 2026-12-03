/**
 * Jeeval AI • Util umum (parse durasi, format bytes, dll)
 */

/** "10m", "1h30m", "2d", "45s" → milidetik. return 0 kalau invalid. */
function parseDuration(str) {
  if (!str) return 0;
  const m = String(str).trim().toLowerCase().match(/^(?:(\d+)d)?(?:(\d+)h)?(?:(\d+)m)?(?:(\d+)s)?$/);
  if (!m) return 0;
  const [, d, h, min, s] = m.map((x) => (x === undefined ? 0 : parseInt(x, 10)));
  if (!d && !h && !min && !s) return 0;
  return ((d || 0) * 86400 + (h || 0) * 3600 + (min || 0) * 60 + (s || 0)) * 1000;
}

/** Format durasi ms → "1h 5m" */
function fmtDuration(ms) {
  const sec = Math.floor(ms / 1000);
  const d = Math.floor(sec / 86400);
  const h = Math.floor((sec % 86400) / 3600);
  const m = Math.floor((sec % 3600) / 60);
  const s = sec % 60;
  const parts = [];
  if (d) parts.push(`${d}d`);
  if (h) parts.push(`${h}h`);
  if (m) parts.push(`${m}m`);
  if (s) parts.push(`${s}s`);
  return parts.join(' ') || '0s';
}

/** Embed error util — dipakai semua command biar pesan error konsisten */
function errEmbed(text) {
  return { embeds: [{ color: 0xef4444, description: `❌ **${text}**` }] };
}

module.exports = { parseDuration, fmtDuration, errEmbed };
