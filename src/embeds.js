/**
 * jeeval • Embed builder & util visual v2 — premium & clean
 * Semua tampilan bot konsisten pake helper di sini biar keliatan premium.
 * Palet: ungu utama + aksen per-kategori, footer rapi, progress bar utk musik & level.
 */
const { EmbedBuilder, ActionRowBuilder, ButtonBuilder, ButtonStyle } = require('discord.js');

const BRAND = {
  name: 'jeeval',
  color: {
    primary: 0x8b5cf6, // ungu premium
    success: 0x22c55e,
    error: 0xef4444,
    warn: 0xf59e0b,
    info: 0x38bdf8,
    music: 0xe879f9,  // pink-ungu music
    musicNow: 0xa855f7
  }
};

function base(color = BRAND.color.primary, footerText) {
  return new EmbedBuilder()
    .setColor(color)
    .setFooter({ text: footerText || `${BRAND.name} • Premium Serbabisa` })
    .setTimestamp();
}

function success(text) {
  return base(BRAND.color.success).setDescription(`✅ **${text}**`);
}

function error(text) {
  return base(BRAND.color.error).setDescription(`❌ **${text}**`);
}

function warn(text) {
  return base(BRAND.color.warn).setDescription(`⚠️ **${text}**`);
}

function info(title, description) {
  return base(BRAND.color.info).setTitle(title).setDescription(description);
}

/** Banner pas bot baru nyala (dipake pas pertama kali ready) */
function startupBanner(client, totalServers) {
  return base(BRAND.color.primary)
    .setTitle('🚀 jeeval udah online bestie!')
    .setDescription('Temen ngobrol yang gaul, bilingual, dan serbabisa. Gaskeun ngajak ngobrol!')
    .addFields(
      { name: '👩‍💻 Akun', value: `${client.user.tag}`, inline: true },
      { name: '🌐 Server', value: `${totalServers}`, inline: true },
      { name: '⚡ Prefix', value: '`ai!` • mention • DM • slash', inline: true }
    );
}

/** Bar progress ASCII buat rank card, volume, now playing, dll */
function progressBar(pct, length = 14) {
  const p = Math.min(Math.max(pct, 0), 1);
  const filled = Math.round(p * length);
  return '▬'.repeat(filled) + '‐'.repeat(length - filled);
}

/** Thumbnail YouTube dari videoId (tanpa request tambahan) */
function ytThumb(videoId) {
  return videoId ? `https://i.ytimg.com/vi/${videoId}/hqdefault.jpg` : null;
}

/**
 * Embed "Now Playing" premium: judul, artis, progress bar ⏺, durasi, pemesan.
 */
function nowPlayingEmbed(song, elapsedSec = null) {
  const total = parseDurationToSec(song?.duration);
  const e = base(BRAND.color.musicNow, `${BRAND.name} music • now playing`);
  e.setAuthor({ name: song?.spotifyId ? 'Spotify 🟢 • Direct' : 'Now Playing', iconURL: undefined });
  let desc = `**${song?.title || 'Lagi jalan'}**`;
  if (song?.author) desc += `\n🎤 ${song.author}`;
  if (total && elapsedSec != null) {
    const pct = Math.min(elapsedSec / total, 1);
    const fmt = (s) => `${Math.floor(s / 60)}:${String(Math.floor(s % 60)).padStart(2, '0')}`;
    desc += `\n${progressBar(pct)} \`${fmt(elapsedSec)} / ${song.duration}\``;
  } else if (song?.duration) {
    desc += `\n⏱️ ${song.duration}`;
  }
  desc += `\n🎧 Diminta oleh **${song?.requestedBy || '-'}**`;
  e.setDescription(desc);
  // thumbnail: cover Spotify (kalau direct) → fallback thumbnail YouTube
  if (song?.cover) {
    e.setThumbnail(song.cover);
  } else if (song?.videoId || song?.url) {
    const id = song.videoId || String(song.url || '').match(/([\w-]{11})/)?.[1];
    if (id) e.setThumbnail(ytThumb(id));
  }
  if (song?.url) e.setURL(song.url);
  return e;
}

/**
 * Embed "Added to queue" premium.
 */
function addedToQueueEmbed(song, position, total, willStartNow) {
  const e = base(BRAND.color.music, `${BRAND.name} music • queue`);
  e.setAuthor({ name: willStartNow ? 'Langsung diputar' : `Masuk queue #${position}` });
  let desc = `🎵 **${song?.title || 'lagu'}**`;
  if (song?.duration) desc += `\n⏱️ ${song.duration}`;
  if (song?.author) desc += `\n🎤 ${song.author}`;
  if (total > 1) desc += `\n📃 Total di queue: **${total} lagu**`;
  desc += `\n🎧 Diminta oleh ${song?.requestedBy || '-'}`;
  e.setDescription(desc);
  const id = song?.videoId || String(song?.url || '').match(/([\w-]{11})/)?.[1];
  if (id) e.setThumbnail(ytThumb(id));
  return e;
}

/** "xx:yy" / "x:yy:zz" → detik; return null kalau bukan durasi */
function parseDurationToSec(raw) {
  const m = String(raw || '').match(/^(\d+):(\d{1,2})(?::(\d{1,2}))?$/);
  if (!m) return null;
  if (m[3]) return +m[1] * 3600 + +m[2] * 60 + +m[3];
  return +m[1] * 60 + +m[2];
}

/**
 * Potong teks panjang jadi beberapa chunk < 1900 karakter,
 * aman buat dikirim sebagai beberapa pesan Discord.
 */
function splitText(text, chunkSize = 1900) {
  const chunks = [];
  let rest = String(text || '').trim();
  while (rest.length > chunkSize) {
    let cut = rest.lastIndexOf('\n', chunkSize);
    if (cut < chunkSize * 0.5) cut = rest.lastIndexOf(' ', chunkSize);
    if (cut < chunkSize * 0.5) cut = chunkSize;
    chunks.push(rest.slice(0, cut));
    rest = rest.slice(cut).trimStart();
  }
  if (rest) chunks.push(rest);
  return chunks;
}

/** Baris tombol "regenerate" buat jawaban AI */
function regenerateRow() {
  return new ActionRowBuilder().addComponents(
    new ButtonBuilder()
      .setCustomId('jeeval:regen')
      .setLabel('🔄 Regenerate')
      .setStyle(ButtonStyle.Secondary)
  );
}

/** Map: messageId → { userId, question } buat tombol Regenerate jawaban AI */
const regenMap = new Map();

module.exports = {
  BRAND, base, success, error, warn, info, startupBanner, progressBar, splitText,
  regenerateRow, regenMap, nowPlayingEmbed, addedToQueueEmbed, ytThumb, parseDurationToSec
};
