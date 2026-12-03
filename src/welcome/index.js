/**
 * Jeeval AI • Modul Welcome
 * Pesan sambutan keren + auto-role buat member baru
 */
const { EmbedBuilder } = require('discord.js');
const { readJSON, writeJSON } = require('../store');

const WELCOME_FILE = 'welcome.json';
// welcome.json: { "guildId": { channelId, message, autoRoleId, enabled } }

function getSettings(guildId) {
  const db = readJSON(WELCOME_FILE, {});
  return db[guildId] || { channelId: null, message: null, autoRoleId: null, enabled: false };
}

function setSettings(guildId, patch) {
  const db = readJSON(WELCOME_FILE, {});
  db[guildId] = { ...getSettings(guildId), ...patch };
  writeJSON(WELCOME_FILE, db);
  return db[guildId];
}

/** Placeholder yang bisa dipakai user di pesan custom: {user}, {server}, {memberCount} */
function fillTemplate(template, member) {
  return template
    .replace(/{user}/g, `<@${member.id}>`)
    .replace(/{server}/g, member.guild.name)
    .replace(/{memberCount}/g, String(member.guild.memberCount));
}

const GAUL_GREETS = [
  'Anjay, member baru masuk bestie! 🎉',
  'Gaskeun, ada temen baru nyampe! ⚡',
  'Baru join nih, santuy aja disini~ 😎',
  'Welcome to the gang, cuy! 🔥',
  'Ada tamu khusus dateng, aura server nambah! ✨'
];

/** Embed welcome default (keren, auto ganti-ganti) */
function welcomeEmbed(member, customText) {
  const greet = GAUL_GREETS[Math.floor(Math.random() * GAUL_GREETS.length)];
  const text = customText ? fillTemplate(customText, member) : null;

  const embed = new EmbedBuilder()
    .setColor(0x8b5cf6)
    .setTitle(`👋 Selamat datang, ${member.user.username}!`)
    .setDescription(
      (text ? `${text}\n\n` : '') +
      `${greet}\n\n` +
      `Kamu member ke-${member.guild.memberCount} di **${member.guild.name}**.\n` +
      `Gaskeun perkenalan diri di channel utama — jangan sungkan, kita semua santuy disini! 💜`
    )
    .setThumbnail(member.user.displayAvatarURL({ size: 256 }))
    .addFields(
      { name: '🎭 Account dibuat', value: `<t:${Math.floor(member.user.createdTimestamp / 1000)}:R>`, inline: true },
      { name: '👥 Total member', value: `${member.guild.memberCount}`, inline: true }
    )
    .setFooter({ text: 'Jeeval AI • AI Premium Serbabisa' })
    .setTimestamp();
  return embed;
}

/** Kasih auto-role kalau diset (kalau bisa) */
async function applyAutoRole(member) {
  const s = getSettings(member.guild.id);
  if (!s.enabled || !s.autoRoleId) return false;
  const role = member.guild.roles.cache.get(s.autoRoleId);
  if (!role || !member.guild.members.me?.permissions?.has('ManageRoles')) return false;
  if (role.position >= (member.guild.members.me.roles.highest?.position ?? 0)) return false;
  try {
    await member.roles.add(role, 'Jeeval AI auto-role welcome');
    return true;
  } catch {
    return false;
  }
}

module.exports = { getSettings, setSettings, welcomeEmbed, applyAutoRole, fillTemplate };
