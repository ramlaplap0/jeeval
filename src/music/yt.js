/**
 * jeeval • YouTube resolver tahan-banting (TANPA API key, TANPA dependency baru)
 * Strategi berlapis:
 *   1. Search: halaman results (ytInitialData) — lolos rate-limit yang ngeblok youtubei/v1/player di IP datacenter.
 *   2. Metadata video: halaman embed /embed/<id> dgn Referer google.com — kasih judul+channel+thumbnail tanpa captcha.
 *   3. Stream: tetap lewat play-dl (jalan di IP rumahan/HP); kalau kena 429 → retry berjeda + fallback embed metadata.
 * Semua request pakai UA browser + Referer google.com (terbukti lolos captcha di sandbox datacenter).
 */
const UA = 'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/131.0.0.0 Safari/537.36';
const BASE_HEADERS = {
  'User-Agent': UA,
  'Accept-Language': 'en-US,en;q=0.9,id;q=0.8',
  'Referer': 'https://www.google.com/',
};

const sleep = (ms) => new Promise((r) => setTimeout(r, ms));

/** Fetch dgn timeout + retry ringan */
async function fetchText(url, opts = {}, retries = 2) {
  for (let i = 0; i <= retries; i++) {
    try {
      const res = await fetch(url, {
        headers: { ...BASE_HEADERS, ...(opts.headers || {}) },
        signal: AbortSignal.timeout(opts.timeoutMs || 15000),
      });
      if (res.ok) return await res.text();
      if (res.status === 429 && i < retries) { await sleep(1200 * (i + 1)); continue; } // backoff
      throw new Error(`HTTP ${res.status}`);
    } catch (err) {
      if (i === retries) throw err;
      await sleep(800 * (i + 1));
    }
  }
}

/** Ambil JSON object pertama setelah `marker` dgn bracket-matching (aman utk blob besar). */
function extractJsonAfter(html, marker) {
  const i = html.indexOf(marker);
  if (i < 0) return null;
  const start = html.indexOf('{', i);
  if (start < 0) return null;
  let depth = 0, j = start;
  while (j < html.length) {
    const c = html[j];
    if (c === '{') depth++;
    else if (c === '}') {
      depth--;
      if (depth === 0) {
        try { return JSON.parse(html.slice(start, j + 1)); } catch { return null; }
      }
    }
    j++;
  }
  return null;
}

/** videoRenderer → objek lagu standar */
function vidToSong(vr) {
  if (!vr?.videoId) return null;
  return {
    title: vr.title?.runs?.[0]?.text || vr.title?.simpleText || `youtube.com/watch?v=${vr.videoId}`,
    url: `https://www.youtube.com/watch?v=${vr.videoId}`,
    duration: vr.lengthText?.simpleText || undefined,
    author: vr.ownerText?.runs?.[0]?.text || undefined,
    videoId: vr.videoId,
    views: vr.viewCountText?.simpleText || undefined,
  };
}

/**
 * Search YouTube via halaman results.
 * return array song ({title,url,duration,author,videoId,views}) — kosong kalau gagal.
 */
async function search(query, limit = 1) {
  const q = encodeURIComponent(String(query || '').trim());
  const html = await fetchText(`https://www.youtube.com/results?search_query=${q}&sp=EgIQAQ%253D%253D`); // filter: video only
  const data = extractJsonAfter(html, 'var ytInitialData =');
  if (!data) return [];
  const out = [];
  const sections = data?.contents?.twoColumnSearchResultsRenderer?.primaryContents?.sectionListRenderer?.contents || [];
  for (const sec of sections) {
    const items = sec?.itemSectionRenderer?.contents || [];
    for (const item of items) {
      if (out.length >= limit) return out;
      const song = vidToSong(item?.videoRenderer);
      if (song) out.push(song);
    }
  }
  return out;
}

/**
 * Metadata 1 video via halaman embed (Referer google.com — terbukti lolos).
 * return { title, channel, duration, url } atau null.
 */
async function videoInfo(videoIdOrUrl) {
  const id = String(videoIdOrUrl).match(/([\w-]{11})/)?.[1] || videoIdOrUrl;
  try {
    const html = await fetchText(`https://www.youtube.com/embed/${id}`, { headers: { Referer: 'https://www.google.com/' } });
    // embedded_player_response = JSON-in-JSON (2 level unescape)
    const i = html.indexOf('embedded_player_response');
    if (i < 0) return null;
    const s = html.indexOf(':"', i) + 2;
    const end = html.indexOf('","', s);
    if (s < 2 || end < 0) return null;
    let inner;
    try { inner = JSON.parse('"' + html.slice(s, end) + '"'); } catch { return null; }
    let obj;
    try { obj = JSON.parse(inner); } catch { return null; }
    const tpr = obj?.embedPreview?.thumbnailPreviewRenderer;
    const collapsed = tpr?.videoDetails?.embeddedPlayerOverlayVideoDetailsRenderer?.collapsedRenderer
      ?.embeddedPlayerOverlayVideoDetailsCollapsedRenderer;
    const title = collapsed?.title?.runs?.[0]?.text || tpr?.title?.runs?.[0]?.text;
    if (!title) return null;
    return {
      title,
      channel: collapsed?.subtitle?.runs?.map((r) => r.text).join('') || undefined,
      thumbnail: (tpr?.defaultThumbnail?.thumbnails || []).slice(-1)[0]?.url,
      url: `https://www.youtube.com/watch?v=${id}`,
    };
  } catch {
    return null;
  }
}

module.exports = { search, videoInfo, extractJsonAfter, fetchText };
