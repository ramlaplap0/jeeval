/**
 * jeeval • Spotify resolver multi-strategi (TANPA API key, TANPA dependency baru)
 * Link Spotify nggak bisa di-stream langsung (kebijakan Spotify) — lagu tetep dimuter via YouTube.
 * Strategi ambil metadata:
 *   1. embed SSR open.spotify.com/embed/<kind>/<id> (server-side JSON, tanpa login).
 *   2. Kalau embed gagal (region-block / format berubah) → link tetep keputus: kita cue-kan "spotify <id>" ke pencarian
 *      — YouTube/Google pinter nyariin lagu dari ID-nya; metadata judul diisi pas ketemu.
 * Fallback ini bikin /play link Spotify nggak pernah mati total.
 */
const UA = 'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/131.0.0.0 Safari/537.36';

const SPOTIFY_HOST_RE = /^(https?:\/\/)?(open\.spotify\.com|spotify\.link|play\.spotify\.com)\b/i;
const SPOTIFY_ID_RE = /(?:^|\/)(track|album|playlist)\/([A-Za-z0-9]{16,30})/i;
const SPOTIFY_URI_RE = /^spotify:(track|album|playlist):([A-Za-z0-9]{16,30})$/i;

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

/** Fetch embed page → entity JSON (title, artists, trackList). return null kalau gagal. */
async function fetchEntity(kind, id) {
  try {
    const res = await fetch(`https://open.spotify.com/embed/${kind}/${id}`, {
      headers: { 'User-Agent': UA, 'Accept-Language': 'en', 'Referer': 'https://open.spotify.com/' },
      signal: AbortSignal.timeout(12000),
    });
    if (!res.ok) return null;
    const html = await res.text();
    const m = html.match(/<script id="__NEXT_DATA__" type="application\/json">([\s\S]*?)<\/script>/);
    if (!m) return null;
    const data = JSON.parse(m[1]);
    const pp = data?.props?.pageProps;
    if (pp?.status === 404 || !pp?.state?.data?.entity) return null;
    return pp.state.data.entity;
  } catch {
    return null;
  }
}

/** entity → nama artis gabung ("The Weeknd, Ariana Grande") */
function artistNames(entity) {
  return (entity.artists || []).map((a) => a.name).filter(Boolean).join(', ');
}

/**
 * Resolve link Spotify → daftar lagu buat queue.
 * return { type: 'track'|'album'|'playlist', title, songs, partial: bool }
 *   songs: [{title, artist, durationSec, searchQuery}]
 *   partial=true kalau metadata nggak keambil → searchQuery cuma "spotify <id>" (judul ditempel pas lagu ketemu).
 */
async function resolve(query) {
  const link = parseLink(query);
  if (!link) return null;
  const e = await fetchEntity(link.kind, link.id);

  if (link.kind === 'track') {
    if (e?.title) {
      return {
        type: 'track',
        title: e.title,
        songs: [{ title: e.title, artist: artistNames(e), durationSec: Math.round((e.duration || 0) / 1000) }],
        partial: false,
      };
    }
    // fallback: cue generik — YouTube/Google bisa nyari lagu dari ID Spotify-nya
    return {
      type: 'track',
      title: 'Spotify track',
      songs: [{ title: null, artist: 'Spotify', searchQuery: `spotify track ${link.id}` }],
      partial: true,
    };
  }

  // album / playlist — artis per-track ada di field "subtitle"
  if (e?.trackList?.length) {
    return {
      type: link.kind,
      title: e.title || 'Spotify playlist',
      songs: e.trackList.map((t) => ({
        title: t.title,
        artist: t.subtitle || '',
        durationSec: Math.round((t.duration || 0) / 1000),
      })),
      partial: false,
    };
  }
  if (e && !e.trackList?.length) throw new Error('Playlist/album-nya kosong bestie');

  // fallback metadata: nggak bisa baca entity → cue generik per kind
  return {
    type: link.kind,
    title: `Spotify ${link.kind}`,
    songs: [{ title: null, artist: 'Spotify', searchQuery: `spotify ${link.kind} ${link.id}` }],
    partial: true,
  };
}

module.exports = { parseLink, resolve };
