/**
 * jeeval • Spotify DIRECT playback — muter audio Spotify ASLI (bukan via YouTube)
 * Pakai: librespot (pure-JS Spotify client) + re-unplayplay (PlayPlay key decryptor)
 *        + @wasm-audio-decoders/ogg-vorbis (decode) + opusscript (encode opus).
 *
 * Butuh akun SPOTIFY PREMIUM (kendaran Spotify ToS — pakai akun khusus,
 * risiko akun di-reset/terminate ditanggung pemakai; dianjurkan akun dedikasi).
 * Set di .env: SPOTIFY_USERNAME & SPOTIFY_PASSWORD → fitur aktif otomatis.
 * Kalau gak diset / login gagal → fallback ke jalur YouTube (spotify.js lama).
 *
 * Aliran: login5 → metadata (track/album/playlist) → storage-resolve →
 *         PlayPlay key → CDN OGG Vorbis terenkripsi → AES-decrypt →
 *         decode vorbis (WASM) → float→s16 PCM → encode Opus 48kHz stereo
 *         → AudioResource langsung ke Discord (no ffmpeg!).
 */
const { createAudioResource, StreamType } = require('@discordjs/voice');
const config = require('../config');
const { parseLink } = require('./spotify'); // parseLink dipakai bareng

// lazy import — kalau modul native beda platform, jangan matiin bot
let LibrespotCtor = null;
let unplayplayApi = null;
let OggVorbisDecoderCtor = null;

function loadDeps() {
  if (LibrespotCtor) return true;
  try {
    LibrespotCtor = require('librespot').default;
    unplayplayApi = require('re-unplayplay');
    OggVorbisDecoderCtor = require('@wasm-audio-decoders/ogg-vorbis').OggVorbisDecoder;
    return true;
  } catch (err) {
    console.error('[spotify-direct] dependency gagal load:', err.message);
    return false;
  }
}

// sesi single client (login sekali, dipakai semua guild — hemat koneksi)
let client = null;
let loginPromise = null;
let loggedIn = false;

/** Jembatan re-unplayplay → interface Unplayplay librespot */
function unplayplayAdapter() {
  return {
    token: new Uint8Array(unplayplayApi.getToken()),
    deobfuscateKey: (fileId, obfuscatedKey) => unplayplayApi.decryptKey(fileId, obfuscatedKey)
  };
}

/** Login premium (sekali per proses). return true kalau siap dipakai. */
async function ensureClient() {
  if (loggedIn) return true;
  if (!config.SPOTIFY_USERNAME || !config.SPOTIFY_PASSWORD) return false;
  if (!loadDeps()) return false;
  if (loginPromise) return loginPromise;

  loginPromise = (async () => {
    try {
      const lib = new LibrespotCtor({ unplayplay: unplayplayAdapter() });
      await lib.login(config.SPOTIFY_USERNAME, config.SPOTIFY_PASSWORD);
      const premium = await lib.isPremium().catch(() => false);
      if (!premium) {
        console.error('[spotify-direct] akunnya BUKAN Premium — direct play dimatiin (butuh Premium)');
        return false;
      }
      client = lib;
      loggedIn = true;
      console.log('[spotify-direct] login Spotify Premium sukses — direct play AKTIF 🎧');
      return true;
    } catch (err) {
      console.error('[spotify-direct] login gagal:', err.message);
      return false;
    } finally {
      loginPromise = null;
    }
  })();
  return loginPromise;
}

/** Status buat /help & feedback: aktif? */
async function isAvailable() {
  return ensureClient();
}

// ── Ekstraksi ID dari link (pake parser bareng dgn fallback YouTube) ──
/** "spotify:track:ID" / "https://open.spotify.com/track/ID..." → { kind, id } */
function extractId(query) {
  const link = parseLink(query);
  if (link) return link;
  // bentuk URI spotify:track:xxx udah ditangani parseLink; sisanya null
  return null;
}

// ── Metadata resolver (track/album/playlist) — nggak butuh Web API key ──
async function resolveMetadata(kind, id) {
  if (kind === 'track') {
    const t = await client.get.track(id);
    return {
      type: 'track',
      title: t.name,
      songs: [trackToSong(t)]
    };
  }
  if (kind === 'album') {
    const a = await client.get.album(id);
    return {
      type: 'album',
      title: a.name,
      songs: (a.tracks?.items || []).map((t) => trackToSong(t, a.artists))
    };
  }
  // playlist
  const p = await client.get.playlist(id);
  return {
    type: 'playlist',
    title: p.name,
    songs: (p.tracks?.items || []).map((it) => it.track && trackToSong(it.track)).filter(Boolean)
  };
}

function trackToSong(t, albumArtists) {
  const artists = (t.artists || albumArtists || []).map((a) => a.name).filter(Boolean).join(', ');
  return {
    title: t.name,
    artist: artists,
    durationSec: Math.round((t.duration_ms || 0) / 1000),
    spotifyId: t.id, // kunci: ID Spotify → diputer DIRECT dari server Spotify
    cover: (t.album?.images || [])[0]?.url || null
  };
}

/**
 * Resolve query kalau itu link Spotify → daftar lagu siap queue (mode DIRECT).
 * return null kalau bukan link spotify / client gak siap → caller fallback ke YouTube.
 */
async function resolve(query) {
  const ids = extractId(query);
  if (!ids) return null;
  if (!(await ensureClient())) return null; // gak ada kredensial → jalur lama
  try {
    return await resolveMetadata(ids.kind, ids.id);
  } catch (err) {
    console.error('[spotify-direct] resolve gagal:', err.message);
    return null; // fallback ke resolver embed SSR (YouTube match)
  }
}

// ── PCM pipeline: OGG Vorbis (terdecrypt) → PCM s16le → Opus 48k stereo ──
const OPUS_CHANNELS = 2;
const OPUS_SAMPLE_RATE = 48000;
const OPUS_FRAME_SAMPLES = 960; // 20ms @48k
const PCM_CHUNK = OPUS_FRAME_SAMPLES * OPUS_CHANNELS * 2; // bytes per frame opus (s16)
let OpusEncoderCtor = null;

function loadOpus() {
  if (OpusEncoderCtor) return OpusEncoderCtor;
  try {
    // opusscript: class Encoder(sampleRate, channels, bitrate)
    OpusEncoderCtor = require('opusscript');
  } catch {
    OpusEncoderCtor = null;
  }
  return OpusEncoderCtor;
}

/** Resample linear sederhana 44.1k→48k per channel (cukup bagus buat musik) */
function resampleTo48k(channels /* Float32Array[] */, sampleRate) {
  if (sampleRate === OPUS_SAMPLE_RATE || !channels.length) return channels;
  const ratio = sampleRate / OPUS_SAMPLE_RATE;
  const inLen = channels[0].length;
  const outLen = Math.floor(inLen / ratio);
  const out = channels.map(() => new Float32Array(outLen));
  for (let i = 0; i < outLen; i++) {
    const srcPos = i * ratio;
    const i0 = Math.floor(srcPos);
    const frac = srcPos - i0;
    for (let ch = 0; ch < channels.length; ch++) {
      const a = channels[ch][i0] ?? 0;
      const b = channels[ch][i0 + 1] ?? a;
      out[ch][i] = a + (b - a) * frac;
    }
  }
  return out;
}

/**
 * Bangun AudioResource dari lagu Spotify (mode direct).
 * Pipeline stream → pass-through Transform: pecah OGG page, decode vorbis,
 * resample 48k, float→s16, encode opusscript → stream opus.
 * return { resource, durationSec } — resource udah opus 48k stereo (VoiceConnection-ready).
 */
async function createSpotifyResource(spotifyId, maxQuality) {
  if (!(await ensureClient())) throw new Error('Spotify direct belum aktif (cek .env SPOTIFY_USERNAME/PASSWORD)');
  const { Readable, Transform } = require('stream');

  // 1. ambil stream terenkripsi + key (di dalam librespot udah ke-decrypt AES)
  const trackStream = await client.get.trackStream(spotifyId, maxQuality);
  const meta = await client.get.track(spotifyId).catch(() => null);
  const durationSec = meta ? Math.round(meta.duration_ms / 1000) : undefined;

  // 2. decode vorbis → PCM (decoder butuh seluruh buffer per call — buffering bertahap)
  const { OggVorbisDecoder } = require('@wasm-audio-decoders/ogg-vorbis');
  const decoder = new OggVorbisDecoder();
  await decoder.ready;

  const OpusEncoder = loadOpus();
  if (!OpusEncoder) throw new Error('opusscript gak ke-load (encoder opus)');
  // opusscript: ctor(rate, channels, application) — bitrate diatur via encoder.encoderCTL
  const encoder = new OpusEncoder(OPUS_SAMPLE_RATE, OPUS_CHANNELS, OpusEncoder.Application?.AUDIO ?? 2048);
  try { encoder.encoderCTL('set_bitrate', 128000); } catch { /* default bitrate juga oke */ }

  // 3. state buffer
  let pcmBuf = Buffer.alloc(0);      // s16le terkumpul
  let pending = Buffer.alloc(0);      // bytes OGG mentah (dari stream Spotify)

  const out = new Readable({ read() { /* push driven */ } });
  let finished = false;

  const drainFrames = () => {
    // encode tiap 960*2*2 bytes jadi 1 frame opus → push
    while (pcmBuf.length >= PCM_CHUNK) {
      const frame = pcmBuf.subarray(0, PCM_CHUNK);
      const chunk = encoder.encode(frame, PCM_CHUNK);
      if (!out.push(Buffer.from(chunk))) {
        // backpressure: Readable push false → berhenti; drain dipanggil lagi pas _read
        pcmBuf = pcmBuf.subarray(PCM_CHUNK);
        return false;
      }
      pcmBuf = pcmBuf.subarray(PCM_CHUNK);
    }
    return true;
  };

  (async () => {
    try {
      for await (const chunk of trackStream.stream) {
        if (finished) return;
        pending = Buffer.concat([pending, chunk]);
        // decode per ~64KB biar hemat — vorbis decoder nerima berkas parsial OGG
        if (pending.length >= 65536) {
          const dec = await decoder.decode(pending);
          pending = Buffer.alloc(0);
          if (dec.samplesDecoded > 0) {
            const chs = resampleTo48k(dec.channelData, dec.sampleRate);
            pcmBuf = Buffer.concat([pcmBuf, floatToS16(chs)]);
          }
          if (!drainFrames()) {
            // tunggu drain ulang saat stream kebaca lagi (data event)
            await new Promise((r) => (out.once('push-drain', r)));
          }
        }
      }
      // flush sisa
      if (pending.length) {
        const dec = await decoder.decode(pending);
        if (dec.samplesDecoded > 0) {
          const chs = resampleTo48k(dec.channelData, dec.sampleRate);
          pcmBuf = Buffer.concat([pcmBuf, floatToS16(chs)]);
        }
      }
      const decFlush = await decoder.flush();
      if (decFlush?.samplesDecoded > 0) {
        const chs = resampleTo48k(decFlush.channelData, decFlush.sampleRate);
        pcmBuf = Buffer.concat([pcmBuf, floatToS16(chs)]);
      }
      drainFrames();
      // pad sisa < 1 frame biar opus encoder happy
      if (pcmBuf.length % PCM_CHUNK !== 0) {
        const pad = Buffer.alloc(PCM_CHUNK - (pcmBuf.length % PCM_CHUNK));
        pcmBuf = Buffer.concat([pcmBuf, pad]);
        const chunk = encoder.encode(pcmBuf.subarray(0, PCM_CHUNK), PCM_CHUNK);
        out.push(Buffer.from(chunk));
      }
      out.push(null); // selesai
    } catch (err) {
      out.destroy(err);
    } finally {
      decoder.free?.();
    }
  })();

  // patch _read biar backpressure jalan
  const origRead = out._read.bind(out);
  out._read = (size) => {
    origRead(size);
    if (!drainFrames()) return;
    out.emit('push-drain');
  };

  const resource = createAudioResource(out, { inputType: StreamType.OggOpus, inlineVolume: true });
  return { resource, durationSec };
}

/** Float32 channel data (planar) → Buffer s16le interleaved */
function floatToS16(channels) {
  const nCh = channels.length;
  const n = channels[0].length;
  const out = Buffer.allocUnsafe(n * nCh * 2);
  let o = 0;
  for (let i = 0; i < n; i++) {
    for (let ch = 0; ch < nCh; ch++) {
      const v = Math.max(-1, Math.min(1, channels[ch][i] || 0));
      out.writeInt16LE(Math.round(v * 32767), o);
      o += 2;
    }
  }
  return out;
}

module.exports = { resolve, isAvailable, createSpotifyResource, extractId };
