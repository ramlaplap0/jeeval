/**
 * Jeeval AI • Modul Moderasi
 * Kick, ban (permanen/temporer), unban, timeout, warn, purge + anti-spam otomatis + mod-log
 */
const config = require('../config');
const { readJSON, writeJSON } = require('../store');

const WARN_FILE = 'warnings.json';
const MODLOG_FILE = 'modlog.json';
const TEMPBAN_FILE = 'tempbans.json';
const ANTISPAM_FILE = 'antispam.json';

// ── Settings anti-spam per-guild ────────────────────────────
/** antispam.json: { guildId: { enabled, maxMsgs, windowSec, timeoutSec } } */
function getAntiSpamSettings(guildId) {
  const db = readJSON(ANTISPAM_FILE, {});
  const s = db[guildId] || {};
  return {
    enabled: s.enabled !== false,
    maxMsgs: s.maxMsgs || config.ANTISPAM_MAX_MSGS,
    windowSec: s.windowSec || config.ANTISPAM_WINDOW_SEC,
    timeoutSec: s.timeoutSec || config.ANTISPAM_TIMEOUT_SEC,
    maxMentions: s.maxMentions || config.ANTISPAM_MAX_MENTIONS
  };
}

function setAntiSpamSettings(guildId, patch) {
  const db = readJSON(ANTISPAM_FILE, {});
  db[guildId] = { ...getAntiSpamSettings(guildId), ...patch };
  writeJSON(ANTISPAM_FILE, db);
  return db[guildId];
}

// ── WARNINGS ────────────────────────────────────────────────
/** warnings.json: { "guildId_userId": [ { by, reason, at } ] } */
function getWarns(guildId, userId) {
  const db = readJSON(WARN_FILE, {});
  return db[`${guildId}_${userId}`] || [];
}

function addWarn(guildId, userId, moderatorTag, reason) {
  const db = readJSON(WARN_FILE, {});
  const key = `${guildId}_${userId}`;
  if (!db[key]) db[key] = [];
  db[key].push({ by: moderatorTag, reason, at: Date.now() });
  writeJSON(WARN_FILE, db);
  return db[key];
}

function clearWarns(guildId, userId) {
  const db = readJSON(WARN_FILE, {});
  delete db[`${guildId}_${userId}`];
  writeJSON(WARN_FILE, db);
}

/** Cek threshold auto-punishment: aksi terakhir yang tercapai, atau null */
function warnActionFor(warnCount) {
  let action = null;
  for (const t of config.WARN_AUTO) {
    if (warnCount >= t.warns) action = t;
  }
  return action; // {warns, action, durationMin}
}

// ── MOD-LOG ─────────────────────────────────────────────────
/** modlog.json: { "guildId": channelId } */
function getModLogChannel(guildId) {
  return readJSON(MODLOG_FILE, {})[guildId] || null;
}

function setModLogChannel(guildId, channelId) {
  const db = readJSON(MODLOG_FILE, {});
  db[guildId] = channelId;
  writeJSON(MODLOG_FILE, db);
}

// ── TEMPBAN (auto-unban terschedule, tahan restart) ──────────
/** tempbans.json: { "guildId": [ { userId, tag, by, reason, at, until } ] } */
function addTempBan(guildId, { userId, tag, by, reason, durationMs }) {
  const db = readJSON(TEMPBAN_FILE, {});
  if (!db[guildId]) db[guildId] = [];
  db[guildId].push({ userId, tag, by, reason, at: Date.now(), until: Date.now() + durationMs });
  writeJSON(TEMPBAN_FILE, db);
}

/** Checker: unban semua yang masa hukumannya habis (dipanggil tiap 60 dtk) */
async function checkTempBans(client) {
  const db = readJSON(TEMPBAN_FILE, {});
  const now = Date.now();
  let dirty = false;
  for (const [guildId, bans] of Object.entries(db)) {
    const due = bans.filter((b) => b.until <= now);
    if (!due.length) continue;
    for (const b of due) {
      const guild = client.guilds.cache.get(guildId);
      if (!guild) continue; // bot kekick dari server → biarkan entry kehapus juga
      try {
        await guild.bans.remove(b.userId, `Jeeval AI: tempban selesai (di-ban oleh ${b.by})`);
        await logAction(guild, {
          action: 'UNBAN',
          target: `${b.tag} (${b.userId})`,
          moderator: 'Jeeval AI otomatis',
          reason: `Tempban berakhir (semula: ${b.reason})`
        });
      } catch (err) {
        console.error(`[tempban] gagal unban ${b.tag}:`, err.message);
      }
    }
    db[guildId] = bans.filter((b) => b.until > now);
    if (!db[guildId].length) delete db[guildId];
    dirty = true;
  }
  if (dirty) writeJSON(TEMPBAN_FILE, db);
}

// ── ANTI-SPAM ───────────────────────────────────────────────
const spamTracker = new Map(); // userId → [{content, at}]

/** Catat pesan & deteksi spam. cfg = hasil getAntiSpamSettings(guildId) */
function trackMessage(userId, content, mentionCount, cfg) {
  const c = cfg || { maxMsgs: config.ANTISPAM_MAX_MSGS, windowSec: config.ANTISPAM_WINDOW_SEC, maxMentions: config.ANTISPAM_MAX_MENTIONS };
  const now = Date.now();
  const windowMs = c.windowSec * 1000;
  if (!spamTracker.has(userId)) spamTracker.set(userId, []);
  const msgs = spamTracker.get(userId).filter((m) => now - m.at < windowMs);
  msgs.push({ content, at: now });
  spamTracker.set(userId, msgs);

  const sameContent = msgs.filter((m) => m.content === content).length;
  return {
    isSpam: msgs.length > c.maxMsgs || sameContent >= 4,
    mentionSpam: mentionCount >= c.maxMentions,
    hits: msgs.length
  };
}

/** Bersihin tracker user idle (biar map nggak gede terus) */
function cleanupTracker() {
  const now = Date.now();
  const maxWindowMs = Math.max(config.ANTISPAM_WINDOW_SEC, 60) * 1000;
  for (const [id, msgs] of spamTracker) {
    const alive = msgs.filter((m) => now - m.at < maxWindowMs);
    if (alive.length === 0) spamTracker.delete(id);
    else spamTracker.set(id, alive);
  }
}
setInterval(cleanupTracker, 60000).unref?.();

// ── Embed mod-log ───────────────────────────────────────────
async function logAction(guild, { action, target, moderator, reason, extra }) {
  const channelId = getModLogChannel(guild.id);
  if (!channelId) return null;
  const channel = guild.channels.cache.get(channelId);
  if (!channel) return null;

  const { EmbedBuilder } = require('discord.js');
  const colors = { KICK: 0xf59e0b, BAN: 0xef4444, UNBAN: 0x22c55e, TIMEOUT: 0x38bdf8, WARN: 0x8b5cf6, PURGE: 0x64748b, ANTISPAM: 0x64748b };
  const embed = new EmbedBuilder()
    .setColor(colors[action] || 0x8b5cf6)
    .setTitle(`🔨 Aksi Moderasi: ${action}`)
    .setTimestamp();
  if (target) embed.addFields({ name: 'Target', value: target, inline: true });
  if (moderator) embed.addFields({ name: 'Moderator', value: moderator, inline: true });
  if (reason) embed.addFields({ name: 'Alasan', value: String(reason).slice(0, 500), inline: false });
  if (extra) embed.addFields(extra);
  try {
    return await channel.send({ embeds: [embed] });
  } catch {
    return null; // channel kehapus / kekunci — diam aja
  }
}

/** Start background jobs (dipanggil sekali dari index.js) */
function init(client) {
  setInterval(() => checkTempBans(client).catch((e) => console.error('[tempban]', e.message)), 60000).unref?.();
}

module.exports = {
  getWarns, addWarn, clearWarns, warnActionFor,
  getModLogChannel, setModLogChannel,
  getAntiSpamSettings, setAntiSpamSettings,
  addTempBan, checkTempBans,
  trackMessage, cleanupTracker, logAction, init
};
