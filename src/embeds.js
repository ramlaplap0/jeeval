/**
 * Jeeval AI • Embed builder & util visual
 * Semua tampilan bot konsisten pake helper di sini biar keliatan premium.
 */
const { EmbedBuilder, ActionRowBuilder, ButtonBuilder, ButtonStyle } = require('discord.js');

const BRAND = {
  name: 'Jeeval AI',
  color: {
    primary: 0x8b5cf6, // ungu premium
    success: 0x22c55e,
    error: 0xef4444,
    warn: 0xf59e0b,
    info: 0x38bdf8,
    music: 0xf472b6
  }
};

function base(color = BRAND.color.primary) {
  return new EmbedBuilder()
    .setColor(color)
    .setFooter({ text: `${BRAND.name} • AI Premium Serbabisa` })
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
    .setTitle('🚀 Jeeval AI udah online bestie!')
    .setDescription('Bot AI premium yang gaul, bilingual, dan serbabisa. Gaskeun ngajak ngobrol!')
    .addFields(
      { name: '👩‍💻 Bot', value: `${client.user.tag}`, inline: true },
      { name: '🌐 Server', value: `${totalServers}`, inline: true },
      { name: '⚡ Prefix AI', value: '`ai!` • mention • DM • slash', inline: true }
    );
}

/** Bar progress ASCII buat rank card, volume, dll */
function progressBar(pct, length = 12) {
  const filled = Math.round(Math.min(Math.max(pct, 0), 1) * length);
  return '▰'.repeat(filled) + '▱'.repeat(length - filled);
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

module.exports = { BRAND, base, success, error, warn, info, startupBanner, progressBar, splitText, regenerateRow, regenMap };
