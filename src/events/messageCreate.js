/**
 * Jeeval AI • Event: messageCreate
 * - Trigger AI lewat prefix (ai!), mention, DM
 * - Anti-spam otomatis (setting per-guild, via /antispam)
 * - XP leveling otomatis
 */
const { Events } = require('discord.js');
const config = require('../config');
const ai = require('../ai');
const moderation = require('../moderation');
const leveling = require('../leveling');
const autoreply = require('../autoreply');
const { regenerateRow, splitText, regenMap } = require('../embeds');

const cooldowns = new Map(); // userId → timestamp terakhir manggil AI
const REGEN_MAP_CAP = 50;   // batasi ukuran regenMap (hindari memory leak pelan)

function aiTrigger(message, client) {
  // DM → selalu AI
  if (!message.guild) return { text: message.content, kind: 'dm' };
  const content = message.content || '';
  const prefix = config.PREFIX;
  const mention = new RegExp(`^<@!?${client.user.id}>`);
  if (content.toLowerCase().startsWith(prefix)) {
    return { text: content.slice(prefix.length).trim(), kind: 'prefix' };
  }
  const m = content.match(mention);
  if (m) return { text: content.slice(m[0].length).trim(), kind: 'mention' };
  return null;
}

module.exports = {
  name: Events.MessageCreate,
  async execute(message, client) {
    if (message.author.bot) return;

    // ── 0. Auto-reply gaul INSTANT (hardcode, tanpa AI, gratis) ──
    // Pesan sapaan/obrolan santuy dibales instan; kalau cocok, nggak lanjut ke AI sama sekali.
    const triggerAI = aiTrigger(message, client);
    if (!triggerAI) {
      const instant = autoreply.tryReply(message.author.id, message.content, message.guild?.id);
      if (instant) {
        message.reply(instant).catch(() => {});
        return;
      }
    }

    // ── 1. Trigger AI (prefix / mention / DM) ─────────────
    const trigger = aiTrigger(message, client);
    if (trigger && trigger.text) {
      // Cooldown AI biar nggak ke-spam (dan hemat credit OpenRouter)
      const now = Date.now();
      const last = cooldowns.get(message.author.id) || 0;
      if (now - last < config.AI_COOLDOWN_SEC * 1000) {
        return message.reply(`⏳ Santuy bestie, tunggu ${Math.ceil((config.AI_COOLDOWN_SEC * 1000 - (now - last)) / 1000)} detik lagi ya 😄`)
          .then((m) => setTimeout(() => m.delete().catch(() => {}), 5000))
          .catch(() => {});
      }
      cooldowns.set(message.author.id, now);

      message.channel.sendTyping?.().catch(() => {});
      try {
        const reply = await ai.chat(message.author.id, trigger.text);
        const chunks = splitText(reply);
        // reply pertama pakai reply + tombol regenerate
        const sent = await message.reply({ content: chunks[0], components: [regenerateRow()] });
        regenMap.set(sent.id, { userId: message.author.id, question: trigger.text });
        if (regenMap.size > REGEN_MAP_CAP) {
          // buang yang paling lama (Map = insertion order)
          regenMap.delete(regenMap.keys().next().value);
        }
        for (const chunk of chunks.slice(1)) {
          await message.channel.send(chunk);
        }
      } catch (err) {
        console.error('[ai]', err);
        await message.reply(`💀 Gue lagi nggak bisa jawab: \`${String(err.message || err).slice(0, 150)}\`. Coba lagi bentar ya bestie.`).catch(() => {});
      }
      return; // pesan AI-trigger nggak dihitung XP/spam
    }

    if (!message.guild) return; // DM non-AI diabaikan

    // ── 2. Anti-spam (setting per-guild) ────────────────────
    const as = moderation.getAntiSpamSettings(message.guild.id);
    if (as.enabled !== false) {
      const mentions = message.mentions.users.size + message.mentions.roles.size;
      const track = moderation.trackMessage(message.author.id, message.content, mentions, as);
      if (track.isSpam || track.mentionSpam) {
        try {
          await message.delete();
          const member = message.member;
          if (member?.moderatable) {
            await member.timeout(as.timeoutSec * 1000, 'Jeeval AI anti-spam otomatis');
          }
          await moderation.logAction(message.guild, {
            action: 'ANTISPAM',
            target: `${message.author.tag} (${message.author.id})`,
            moderator: 'Jeeval AI otomatis',
            reason: track.mentionSpam ? `Mention massal (${mentions}x)` : `Spam ${track.hits} pesan / ${as.windowSec}s`
          });
          message.channel
            .send(`🤖 **${message.author.username}** kena timeout ${Math.round(as.timeoutSec / 60)} menit — kebanyakan spam bestie. Jaga suasana santuy ya 🔫`)
            .catch(() => {});
        } catch { /* nggak punya izin — diam aja */ }
        return;
      }
    }

    // ── 3. Leveling XP ──────────────────────────────────────
    const user = leveling.getUser(message.guild.id, message.author.id);
    if (Date.now() - (user.lastXp || 0) > config.XP_COOLDOWN_SEC * 1000) {
      const amount = Math.floor(Math.random() * (config.XP_MAX - config.XP_MIN + 1)) + config.XP_MIN;
      const res = leveling.addXp(message.guild.id, message.author.id, amount, message.author.username);
      if (res.leveledUp) {
        await message.channel
          .send(`⬆️ Anjay <@${message.author.id}> naik ke **level ${res.level}**! Gaskeun terus bestie 🔥`)
          .then((m) => setTimeout(() => m.delete().catch(() => {}), 8000))
          .catch(() => {});
      }
    }
  }
};
