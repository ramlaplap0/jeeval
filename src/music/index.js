/**
 * jeeval • Modul Music v2 — premium & tahan-banting
 * Play YouTube & Spotify (via padanan YouTube), queue, skip, stop, pause, resume, volume, np.
 * Termux-friendly: opusscript (pure JS) + stream webm/opus langsung, TANPA ffmpeg.
 *
 * Perbaikan bug playback (v2):
 *  1. Search YouTube sekarang lewat halaman results (src/music/yt.js) — jalan walau youtubei API
 *     di-rate-limit (IP datacenter). play-dl.search cuma dipakai buat stream (IP rumahan/HP).
 *  2. Stream multi-tier: play-dl.stream → retry berjeda → error jelas buat user.
 *  3. Link Spotify: metadata dari embed SSR; kalau gagal → fallback searchQuery generik
 *     (judul ditempel pas padanan YouTube ketemu).
 */
const {
  joinVoiceChannel, createAudioPlayer, createAudioResource,
  NoSubscriberBehavior, AudioPlayerStatus, entersState, VoiceConnectionStatus
} = require('@discordjs/voice');
const play = require('play-dl');
const config = require('../config');
const spotify = require('./spotify');
const spotifyDirect = require('./spotify-direct');
const yt = require('./yt');

// guildId → { textChannel, queue: [song], current, player, connection, volume, lastActive, advancing, startedAt }
const sessions = new Map();

const sleep = (ms) => new Promise((r) => setTimeout(r, ms));

function getSession(guildId) {
  return sessions.get(guildId);
}

function ensureSession(guildId, textChannel) {
  if (!sessions.has(guildId)) {
    sessions.set(guildId, {
      textChannel,
      queue: [],
      current: null,
      player: createAudioPlayer({ behaviors: { noSubscriber: NoSubscriberBehavior.Play } }),
      connection: null,
      volume: config.MUSIC_DEFAULT_VOLUME,
      lastActive: Date.now(),
      advancing: false,
      destroyed: false
    });
    const s = sessions.get(guildId);
    s.player.on(AudioPlayerStatus.Idle, () => onSongEnd(guildId));
    s.player.on('error', (err) => {
      console.error('[music] player error:', err.message);
      onSongEnd(guildId, true);
    });
  } else {
    sessions.get(guildId).textChannel = textChannel;
  }
  return sessions.get(guildId);
}

/**
 * Resolve lagu Spotify / judul bebas → 1 entri YouTube {title,url,duration,author}.
 * Urutan: (1) search results-page (lolos rate-limit datacenter), (2) play-dl.search.
 */
async function findStreamable(song) {
  const query = song.searchQuery || `${song.title || ''} ${song.author || ''} audio`.trim();
  // tier 1: results page resolver
  try {
    const found = await yt.search(query, 1);
    if (found.length) return found[0];
  } catch (err) {
    console.error('[music] yt.search gagal:', err.message);
  }
  // tier 2: play-dl search
  const found = await play.search(query, { limit: 1, source: { youtube: 'video' } });
  if (!found.length) throw new Error('Padanan YouTube-nya nggak ketemu');
  return found[0];
}

/** Stream dgn retry (rate-limit transien sering lolos di percobaan ke-2/ke-3). */
async function streamWithRetry(url, retries = 2) {
  let lastErr;
  for (let i = 0; i <= retries; i++) {
    try {
      return await play.stream(url, { quality: 2 }); // quality 2 = audio only (webm/opus)
    } catch (err) {
      lastErr = err;
      if (!/429|4:29|too many|rate.?limit/i.test(String(err.message))) throw err; // cuma retry kalau rate-limit
      await sleep(1500 * (i + 1));
    }
  }
  throw lastErr;
}

/** Ngambil lagu berikutnya dari queue & muter (iteratif — aman dari stack overflow) */
async function playNext(guildId) {
  const s = sessions.get(guildId);
  if (!s || s.destroyed || s.advancing) return;

  let failures = 0;
  s.advancing = true;
  try {
    while (true) {
      if (s.destroyed) return;
      const song = s.queue.shift();
      if (!song) {
        s.current = null;
        s.textChannel?.send('📻 Queue abis. Kalo mau lanjut, gaskeun `/play` lagi ya bestie! 💜').catch(() => {});
        return;
      }
      s.current = song;
      s.lastActive = Date.now();
      try {
        // ① Jalur DIRECT Spotify: lagu asli dari server Spotify (kalo kredensial diisi)
        if (song.spotifyId && (await spotifyDirect.isAvailable())) {
          try {
            const { resource, durationSec } = await spotifyDirect.createSpotifyResource(song.spotifyId, config.SPOTIFY_QUALITY);
            if (durationSec && !song.duration) song.duration = fmtSpotifyDuration(durationSec);
            resource.volume.setVolume(s.volume);
            s.player.play(resource);
            s.startedAt = Date.now();
            s.textChannel?.send(`▶️ **Now playing (Spotify 🟢):** ${song.title} — diminta sama ${song.requestedBy} 🔥`).catch(() => {});
            scheduleAutoLeaveCheck(guildId);
            return;
          } catch (err) {
            // direct gagal ( DRM/session/token ) → gaskeun fallback YouTube, jangan matiin queue
            console.error('[music] spotify direct gagal, fallback YouTube:', err.message);
            s.textChannel?.send(`⚠️ Spotify direct kandas (\`${String(err.message).slice(0, 90)}\`) — gue cariin padanan YouTube-nya ya bestie.`).catch(() => {});
          }
        }
        // ② Jalur YouTube (default): URL belum ada → cari pas mau diputr (lazy, hemat request).
        let url = song.url;
        if (!url && song.searchQuery) {
          const found = await findStreamable(song);
          url = found.url;
          if (found.title && (!song.title || song.title === 'Spotify track')) song.title = found.title; // fallback judul
          if (found.duration && !song.duration) song.duration = found.duration;
          if (found.author && (!song.author || song.author === 'Spotify')) song.author = found.author;
        }
        const stream = await streamWithRetry(url);
        const resource = createAudioResource(stream.stream, { inlineVolume: true });
        resource.volume.setVolume(s.volume);
        s.player.play(resource);
        s.startedAt = Date.now();
        s.textChannel?.send(`▶️ **Now playing:** ${song.title} — diminta sama ${song.requestedBy} 🔥`).catch(() => {});
        scheduleAutoLeaveCheck(guildId);
        return; // sukses → keluar loop
      } catch (err) {
        failures++;
        console.error(`[music] gagal stream "${song.title}":`, err.message);
        const rate = /429|too many|rate.?limit/i.test(String(err.message));
        s.textChannel
          ?.send(`💀 Gagal muter **${song.title || 'lagu ini'}** (\`${String(err.message).slice(0, 90)}\`)${rate ? ' — YouTube lagi rate-limit, gue coba lagu berikutnya dulu' : ' — skip ke lagu berikutnya ya bestie'}.`)
          .catch(() => {});
        if (failures >= 3) {
          s.textChannel?.send('😮‍💨 3 lagu berurutan gagal dimuter — kemungkinan YouTube lagi nge-block / rate-limit. Coba lagi nanti ya bestie.').catch(() => {});
          stop(guildId);
          return;
        }
        // lanjut lagu berikutnya di loop (iteratif, bukan rekursif)
      }
    }
  } finally {
    s.advancing = false;
  }
}

async function onSongEnd(guildId) {
  const s = sessions.get(guildId);
  if (!s || s.destroyed) return;
  s.lastActive = Date.now();
  playNext(guildId);
}

/** Check berkala: cabut kalau nggak ada pendengar / idle lama */
function scheduleAutoLeaveCheck(guildId, delayMs = 30000) {
  const s = sessions.get(guildId);
  if (!s || s.destroyed) return;
  setTimeout(() => autoLeaveCheck(guildId), delayMs).unref?.();
}

function autoLeaveCheck(guildId) {
  const s = sessions.get(guildId);
  if (!s || s.destroyed || !s.connection) return;

  const listeners = countListeners(s);
  const idleMs = Date.now() - s.lastActive;

  if (listeners === 0) {
    stop(guildId, 'Nggak ada yang dengerin lagi, gue cabut dulu ya bestie. Pura-pura sibuk dulu ~ 😎');
    return;
  }
  if (s.player.state.status === AudioPlayerStatus.Idle && idleMs > config.MUSIC_LEAVE_AFTER_SEC * 1000) {
    stop(guildId, 'Queue udah lama kosong — gue cabut dulu ya bestie 👋');
    return;
  }
  scheduleAutoLeaveCheck(guildId);
}

function countListeners(s) {
  try {
    const channel = s.textChannel?.guild?.channels?.cache?.get(s.connection.joinConfig.channelId);
    if (!channel || !channel.members) return 0;
    return channel.members.filter((m) => !m.user.bot).size;
  } catch {
    return 1; // nggak yakin → anggap ada yang denger, jangan ngambek cabut
  }
}

/** Join voice channel user & mulai sesi */
async function join(voiceChannel, textChannel) {
  const guildId = voiceChannel.guild.id;
  const s = ensureSession(guildId, textChannel);

  if (!s.connection) {
    s.connection = joinVoiceChannel({
      channelId: voiceChannel.id,
      guildId,
      adapterCreator: voiceChannel.guild.voiceAdapterCreator,
      selfDeaf: true
    });
    try {
      await entersState(s.connection, VoiceConnectionStatus.Ready, 30000);
    } catch (err) {
      stop(guildId);
      throw new Error('Gagal connect ke voice channel: ' + err.message);
    }
    s.connection.on('disconnected', () => {
      stop(guildId, 'Koneksi voice putus — gue cabut dulu ya bestie 👋');
    });
    s.connection.on('error', () => stop(guildId));
    scheduleAutoLeaveCheck(guildId);
  }
  return s;
}

/**
 * Resolve query (judul / link video / playlist YouTube / link Spotify) → daftar lagu.
 * return { type: 'video'|'playlist'|'spotify_track'|'spotify_list', songs, playlistTitle, partial }
 */
async function resolveQuery(query) {
  const q = String(query || '').trim();

  // 1. Link Spotify (track / album / playlist)
  //    ① DIRECT (audio Spotify asli) — aktif kalo SPOTIFY_USERNAME/PASSWORD diisi & Premium
  //    ② fallback lama: metadata embed SSR → cari padanan YouTube
  if (spotify.parseLink(q)) {
    // ① jalur direct (kalo ada kredensial & login sukses)
    try {
      const direct = await spotifyDirect.resolve(q);
      if (direct) {
        const songs = direct.songs.map((t) => ({
          title: t.artist ? `${t.title} — ${t.artist}` : t.title,
          url: null,
          spotifyId: t.spotifyId, // kunci direct play
          searchQuery: `${t.title} ${t.artist || ''} audio`, // fallback kalau direct kandas
          duration: t.durationSec ? fmtSpotifyDuration(t.durationSec) : undefined,
          author: t.artist || 'Spotify'
        }));
        return {
          type: direct.type === 'track' ? 'spotify_track' : 'spotify_list',
          playlistTitle: direct.title,
          songs,
          partial: false,
          direct: true
        };
      }
    } catch (err) {
      console.error('[music] spotifyDirect.resolve error (fallback ke jalur YouTube):', err.message);
    }
    // ② jalur lama — metadata embed SSR + padanan YouTube
    const sp = await spotify.resolve(q);
    if (sp) {
      const songs = sp.songs.map((t) => ({
        title: t.artist && t.title ? `${t.title} — ${t.artist}` : t.title,
        url: null,                        // di-cari pas mau diputar (lazy)
        searchQuery: t.artist && t.title
          ? `${t.title} ${t.artist} audio`
          : t.searchQuery,                // fallback generik kalau metadata nggak keambil
        duration: t.durationSec ? fmtSpotifyDuration(t.durationSec) : undefined,
        author: t.artist || 'Spotify'
      }));
      return {
        type: sp.type === 'track' ? 'spotify_track' : 'spotify_list',
        playlistTitle: sp.title,
        songs,
        partial: !!sp.partial
      };
    }
  }

  // 2. Validasi URL YouTube via play.validate
  if (/^https?:\/\//i.test(q)) {
    const kind = await play.validate(q).catch(() => false);
    if (kind === 'yt_video') {
      // metadata via embed page (lolos rate-limit) → fallback play-dl
      const id = String(q).match(/([\w-]{11})/)?.[1];
      const info = id ? await yt.videoInfo(id) : null;
      if (info) {
        return { type: 'video', songs: [{ title: info.title, url: info.url, author: info.channel }] };
      }
      const pd = await play.video_basic_info(q).catch(() => null);
      if (pd) {
        const d = pd.video_details;
        return { type: 'video', songs: [{ title: d.title, url: d.url, duration: d.durationRaw, author: d.channel?.name }] };
      }
      throw new Error('Videonya nggak bisa gue baca bestie — coba judul lagunya aja ya');
    }
    if (kind === 'yt_playlist') {
      // playlist_info kadang gagal di beberapa playlist → defensive, fallback cari video biasa
      try {
        const pl = await play.playlist_info(q, { incomplete: true });
        const videos = pl.videos.slice(0, config.MUSIC_MAX_QUEUE); // tahan fetch berat
        return {
          type: 'playlist',
          playlistTitle: detitle(pl.title),
          songs: videos.map((v) => ({ title: v.title, url: v.url, duration: v.durationRaw, author: v.channel?.name }))
        };
      } catch {
        // fallback: ekstrak `v=` kalau ada (link watch dengan list) → play single video
        const vm = q.match(/[?&]v=([\w-]{11})/);
        if (vm) return resolveQuery(`https://www.youtube.com/watch?v=${vm[1]}`);
        throw new Error('Playlist-nya nggak bisa gue baca bestie — coba link video biasa ya');
      }
    }
    // URL non-YouTube / tak dikenal → cari pake string URL-nya sebagai keyword
  }

  // 3. Keyword search — UTAMA via results page (lolos rate-limit datacenter), fallback play-dl
  try {
    const results = await yt.search(q, 1);
    if (results.length) {
      const r = results[0];
      return { type: 'video', songs: [{ title: r.title, url: r.url, duration: r.duration, author: r.author }] };
    }
  } catch (err) {
    console.error('[music] yt.search gagal:', err.message);
  }
  const results = await play.search(q, { limit: 1, source: { youtube: 'video' } });
  if (!results.length) throw new Error('Lagunya nggak ketemu bestie, coba keyword lain ya');
  const r = results[0];
  return { type: 'video', songs: [{ title: r.title, url: r.url, duration: r.durationRaw, author: r.channel?.name }] };
}

/** 75 → "1:15" (durasi Spotify ms→menit:detik buat tampilan queue) */
function fmtSpotifyDuration(sec) {
  if (!sec || sec < 0) return undefined;
  const m = Math.floor(sec / 60);
  const s = sec % 60;
  return `${m}:${String(s).padStart(2, '0')}`;
}

/** Judul playlist YouTube kadang kepotong → bersihin sisanya */
function detitle(t) {
  return String(t || '').replace(/\s+/g, ' ').trim();
}

/** Tambahin hasil resolve ke queue. return ringkasan. */
async function addToQueue(guildId, query, requestedBy) {
  const resolved = await resolveQuery(query);
  const s = ensureSession(guildId);
  const freeSlots = config.MUSIC_MAX_QUEUE - s.queue.length;
  if (freeSlots <= 0) {
    throw new Error(`Queue udah penuh (max ${config.MUSIC_MAX_QUEUE} lagu), sabar ya bestie`);
  }
  const songs = resolved.songs.slice(0, freeSlots);
  s.queue.push(...songs.map((song) => ({ ...song, requestedBy })));
  return {
    type: resolved.type,
    playlistTitle: resolved.playlistTitle,
    partial: resolved.partial,
    direct: !!resolved.direct,
    songs,
    position: s.queue.length,
    willStartNow: !s.current && s.player.state.status !== AudioPlayerStatus.Playing
  };
}

/** Mulai play kalau player idle */
function maybeStart(guildId) {
  const s = sessions.get(guildId);
  if (!s || s.destroyed) return;
  if (!s.current && s.player.state.status !== AudioPlayerStatus.Playing) {
    playNext(guildId);
  }
}

function skip(guildId) {
  const s = sessions.get(guildId);
  if (!s || !s.current) throw new Error('Nggak ada lagu yang lagi diputar bestie');
  const title = s.current.title;
  s.player.stop(true); // → Idle → onSongEnd → playNext
  return title;
}

function pause(guildId) {
  const s = sessions.get(guildId);
  if (!s || s.player.state.status !== AudioPlayerStatus.Playing) throw new Error('Nggak ada lagu yang lagi diputar');
  s.player.pause();
}

function resume(guildId) {
  const s = sessions.get(guildId);
  if (!s || s.player.state.status !== AudioPlayerStatus.Paused) throw new Error('Player lagi jalan / nggak ada yang dipause');
  s.player.unpause();
  s.lastActive = Date.now();
}

function setVolume(guildId, vol) {
  const s = sessions.get(guildId);
  if (!s?.current) throw new Error('Nggak ada lagu yang diputar — volume cuma bisa diatur pas lagu jalan');
  s.volume = Math.min(Math.max(vol, 0.05), 1);
  const res = s.player.state?.resource;
  if (res?.volume) res.volume.setVolume(s.volume);
  return s.volume;
}

function getQueue(guildId) {
  const s = sessions.get(guildId);
  if (!s) return { current: null, queue: [] };
  return { current: s.current, queue: s.queue, elapsedMs: s.current ? Date.now() - (s.startedAt || Date.now()) : 0 };
}

function stop(guildId, message) {
  const s = sessions.get(guildId);
  if (!s) return;
  s.destroyed = true;
  try { s.player.stop(true); } catch {}
  try { s.connection?.destroy(); } catch {}
  sessions.delete(guildId);
  if (message && s.textChannel) s.textChannel.send(message).catch(() => {});
}

function shuffleQueue(guildId) {
  const s = sessions.get(guildId);
  if (!s || s.queue.length < 2) throw new Error('Queue kosong / terlalu pendek buat di-shuffle bestie');
  for (let i = s.queue.length - 1; i > 0; i--) {
    const j = Math.floor(Math.random() * (i + 1));
    [s.queue[i], s.queue[j]] = [s.queue[j], s.queue[i]];
  }
}

function removeAt(guildId, index /* 1-based */) {
  const s = sessions.get(guildId);
  if (!s || index < 1 || index > s.queue.length) throw new Error('Nomor lagu nggak valid bestie');
  const [removed] = s.queue.splice(index - 1, 1);
  return removed;
}

function moveSong(guildId, from /* 1-based */, to /* 1-based */) {
  const s = sessions.get(guildId);
  if (!s || from < 1 || from > s.queue.length) throw new Error('Nomor asal nggak valid bestie');
  if (to < 1 || to > s.queue.length) throw new Error('Nomor tujuan nggak valid bestie');
  const [song] = s.queue.splice(from - 1, 1);
  s.queue.splice(to - 1, 0, song);
  return song;
}

module.exports = {
  join, addToQueue, resolveQuery, maybeStart, skip, pause, resume, setVolume,
  getQueue, stop, shuffleQueue, removeAt, moveSong, getSession, countListeners
};
