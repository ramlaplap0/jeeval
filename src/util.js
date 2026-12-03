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

/**
 * Bersihin output AI: buang emoji & em-dash biar teks natural kayak chat manusia.
 * (prompt aja nggak cukup — model kadang tetep nyelipin, jadi ini jaring pengaman deterministik)
 */
function sanitizeAIOutput(text) {
  let t = String(text || '');
  // pisahin code block dulu — isinya JANGAN disentuh (kode murni)
  const parts = t.split(/(```[\s\S]*?```)/);
  for (let i = 0; i < parts.length; i++) {
    if (/^```/.test(parts[i])) continue;
    let p = parts[i];
    // em-dash & varian → jeda natural (koma)
    p = p.replace(/\u2014|\u2013/g, ', ');
    // buang semua emoji & simbol dekoratif
    p = p.replace(
      /[\u{1F000}-\u{1FAFF}\u{2600}-\u{27BF}\u{2190}-\u{21FF}\u{2B00}-\u{2BFF}\u{FE0F}\u{1F1E6}-\u{1F1FF}]/gu,
      ''
    );
    // rapikan sisa buangan: koma ganda, spasi sebelum tanda baca, spasi ganda
    p = p.replace(/\s*,\s*,\s*/g, ', ');
    p = p.replace(/ +([,.!?;])/g, '$1');
    p = p.replace(/\s{2,}/g, ' ');
    parts[i] = p;
  }
  t = parts.join('');
  return t.trim();
}

module.exports = { parseDuration, fmtDuration, errEmbed, sanitizeAIOutput };
