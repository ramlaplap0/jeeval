/**
 * Jeeval AI • Modul Leveling
 * XP otomatis tiap chat + rank card + leaderboard + auto role reward
 */
const { EmbedBuilder } = require('discord.js');
const { readJSON, writeJSON } = require('../store');

const LEVEL_FILE = 'levels.json';
// levels.json: { "guildId": { "userId": { xp, msg, lastXp, name } } }

function getGuildData(guildId) {
  const db = readJSON(LEVEL_FILE, {});
  return db[guildId] || {};
}

function getUser(guildId, userId) {
  const g = getGuildData(guildId);
  return g[userId] || { xp: 0, msg: 0, lastXp: 0, name: '' };
}

/** Level dihitung dari total XP: level = 0.1 * sqrt(xp) (progressive) */
function levelFromXP(xp) {
  return Math.floor(0.1 * Math.sqrt(Math.max(xp, 0)));
}

/** XP minimal buat nyampe level tsb (inverse: (level/0.1)^2) */
function xpForLevel(level) {
  return Math.ceil(Math.pow(level / 0.1, 2));
}

function progress(guildId, userId) {
  const u = getUser(guildId, userId);
  const level = levelFromXP(u.xp);
  const curLevelBase = xpForLevel(level);
  const nextLevelBase = xpForLevel(level + 1);
  const inLevel = Math.max(u.xp - curLevelBase, 0);
  const need = Math.max(nextLevelBase - curLevelBase, 1);
  return { xp: u.xp, msg: u.msg, level, nextLevelBase, inLevel, need, pct: Math.min(inLevel / need, 1) };
}

/** Tambah XP (dengan cooldown per user). return { leveledUp, level, oldLevel } */
function addXp(guildId, userId, amount, name) {
  const db = readJSON(LEVEL_FILE, {});
  if (!db[guildId]) db[guildId] = {};
  const old = db[guildId][userId] || { xp: 0, msg: 0, lastXp: 0, name: '' };
  const oldLevel = levelFromXP(old.xp);
  const updated = {
    xp: (old.xp || 0) + amount,
    msg: (old.msg || 0) + 1,
    lastXp: Date.now(),
    name: name || old.name || ''
  };
  db[guildId][userId] = updated;
  writeJSON(LEVEL_FILE, db);
  const newLevel = levelFromXP(updated.xp);
  return { leveledUp: newLevel > oldLevel, level: newLevel, oldLevel, xp: updated.xp };
}

/** Leaderboard sorted desc */
function leaderboard(guildId, limit = 10) {
  const g = getGuildData(guildId);
  const rows = Object.entries(g)
    .map(([userId, d]) => ({ userId, xp: d.xp, msg: d.msg, name: d.name, level: levelFromXP(d.xp) }))
    .sort((a, b) => b.xp - a.xp);
  return rows.slice(0, limit);
}

// ── Rank card (embed) ───────────────────────────────────────
function rankCard(member, prog) {
  const { level, xp, nextLevelBase, inLevel, need } = prog;
  const bars = Math.round(prog.pct * 12);
  const bar = '▰'.repeat(bars) + '▱'.repeat(12 - bars);

  const embed = new EmbedBuilder()
    .setColor(0x8b5cf6)
    .setAuthor({ name: `Rank card • ${member.user.username}`, iconURL: member.user.displayAvatarURL({ size: 128 }) })
    .addFields(
      { name: '⚡ Level', value: `**${level}**`, inline: true },
      { name: '💬 Pesan', value: `${prog.msg}`, inline: true },
      { name: '✨ Total XP', value: `${xp}`, inline: true },
      { name: `📊 Progress ke level ${level + 1}`, value: `\`${bar}\` ${Math.round(prog.pct * 100)}%\n${inLevel}/${need} XP`, inline: false },
      { name: '🎯 XP buat level berikutnya', value: `${Math.max(nextLevelBase - xp, 0)} XP lagi, gaskeun!`, inline: false }
    )
    .setFooter({ text: 'Jeeval AI • AI Premium Serbabisa' })
    .setTimestamp();
  return embed;
}

module.exports = { addXp, progress, leaderboard, rankCard, levelFromXP, xpForLevel, getGuildData, getUser };
