/**
 * Jeeval AI • Spotify resolver (TANPA API key, TANPA dependency baru)
 * Ambil metadata track/album/playlist dari open.spotify.com/embed (server-side JSON).
 * Hasilnya dipakai /play buat nge-search padanan lagunya di YouTube (Spotify nggak bisa
 * di-stream langsung dari bot — kebijakan Spotify), jadi lagunya tetep muter via YouTube.
 *
 * Struktur entity (hasil tes 2026-12): track → {title, artists, duration},
 * album/playlist → {title, trackList: [{title, artists, duration}]}
 */
const SPOTIFY_HOST_RE = /^(https?:\/\/)?(open\.spotify\.com|spotify\.link|play\.spotify\.com)\b/i;
const SPOTIFY_ID_RE = /(?:^|\/)(track|album|playlist)\/([A-Za-z0-9]{16,30})/i;
const SPOTIFY_URI_RE = /^spotify:(track|album|playlist):([A-Za-z0-9]{16,30})$/i;

const UA = 'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 Chrome/120.0 Safari/537.36';

/** URL / URI apapun → { kind, id } kalau link Spotify, selain itu null */
function parseLink(query) {
  const q = String(query || '').trim();
  const uri = q.match(SPOTIFY_URI_RE);
  if (uri) return { kind: uri[1].toLowerCase(), id: uri[2] };
  if (!SPOTIFY_HOST_RE.test(q)) return null;
  const m = q.match(SPOTIFY_ID_RE);
  if (!m) return null;
  return { kind: m[1].toLowerCase(), id: m[2] };
}

/** Fetch embed page → entity JSON (title, artists, trackList). throw kalau gagal. */
async function fetchEntity(kind, id) {
  const url = `https://open.spotify.com/embed/${kind}/${id}`;
  const res = await fetch(url, { headers: { 'User-Agent': UA, 'Accept-Language': 'en' } });
  if (!res.ok) throw new Error(`Spotify embed HTTP ${res.status}`);
  const html = await res.text();
  const m = html.match(/<script id="__NEXT_DATA__" type="application\/json">([\s\S]*?)<\/script>/);
  if (!m) throw new Error('Spotify embed: format halaman berubah');
  const data = JSON.parse(m[1]);
  const pp = data?.props?.pageProps;
  if (pp?.status === 404 || !pp?.state?.data?.entity) throw new Error('Link Spotify-nya nggak valid / region-locked bestie');
  return pp.state.data.entity;
}

/** entity → nama artis gabung ("The Weeknd, Ariana Grande") */
function artistNames(entity) {
  return (entity.artists || []).map((a) => a.name).filter(Boolean).join(', ');
}

/**
 * Resolve link Spotify → daftar lagu buat queue.
 * return { type: 'track'|'album'|'playlist', title, songs: [{title, artist, durationSec}] }
 * (URL YouTube-nya di-cari LAZY pas lagu mau diputar — hemat & tahan rate-limit)
 */
async function resolve(query) {
  const link = parseLink(query);
  if (!link) return null;
  const e = await fetchEntity(link.kind, link.id);

  if (link.kind === 'track') {
    return {
      type: 'track',
      title: e.title,
      songs: [{ title: e.title, artist: artistNames(e), durationSec: Math.round((e.duration || 0) / 1000) }]
    };
  }

  // album / playlist — artis per-track ada di field "subtitle"
  const list = e.trackList || [];
  if (!list.length) throw new Error('Playlist/album-nya kosong bestie');
  return {
    type: link.kind,
    title: e.title || 'Spotify playlist',
    songs: list.map((t) => ({
      title: t.title,
      artist: t.subtitle || '',
      durationSec: Math.round((t.duration || 0) / 1000)
    }))
  };
}

module.exports = { parseLink, resolve };
