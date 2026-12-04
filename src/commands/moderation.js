/**
 * jeeval • Slash commands Moderasi
 * kick, ban, unban, timeout, warn, warnings, clearwarns, purge, modlog, antispam
 */
const { SlashCommandBuilder, PermissionFlagsBits, EmbedBuilder, ChannelType } = require('discord.js');
const moderation = require('../moderation');
const { parseDuration } = require('../util');

const DUR_HELP = 'Format: 30s, 10m, 1h, 2d (boleh gabung: 1h30m)';

async function modlogSend(interaction, action, target, reason, extra) {
  await moderation.logAction(interaction.guild, { action, target, moderator: interaction.user.tag, reason, extra });
}

const kick = {
  data: new SlashCommandBuilder()
    .setName('kick')
    .setDescription('Kusir member dari server 🥾')
    .addUserOption((o) => o.setName('user').setDescription('Siapa yang di-kick').setRequired(true))
    .addStringOption((o) => o.setName('reason').setDescription('Alasan'))
    .setDefaultMemberPermissions(PermissionFlagsBits.KickMembers)
    .setDMPermission(false),
  async execute(interaction) {
    const user = interaction.options.getUser('user', true);
    const reason = interaction.options.getString('reason') || 'Nggak disebutin';
    const member = interaction.guild.members.cache.get(user.id);
    if (!member) return interaction.reply({ ...err('User nggak ada di server ini bestie.'), ephemeral: true });
    if (member.id === interaction.user.id) return interaction.reply({ ...err('Nggak bisa kick diri sendiri bestie 💀'), ephemeral: true });
    if (member.id === interaction.client.user.id) return interaction.reply({ ...err('Gue nggak bakal nge-kick diri sendiri bestie 😤'), ephemeral: true });
    if (!member.kickable) return interaction.reply({ ...err('Gue nggak bisa kick dia — posisi role dia lebih tinggi dari gue 😭'), ephemeral: true });
    try {
      await member.kick(`oleh ${interaction.user.tag}: ${reason}`);
      await modlogSend(interaction, 'KICK', `${user.tag} (${user.id})`, reason);
      await interaction.reply({ embeds: [{ color: 0xf59e0b, description: `🥾 **${user.tag}** udah di-kick. Alasan: ${reason}` }] });
    } catch (e) {
      await interaction.reply({ ...err('Gagal kick: ' + e.message), ephemeral: true });
    }
  }
};

const ban = {
  data: new SlashCommandBuilder()
    .setName('ban')
    .setDescription('Ban member dari server 🔨')
    .addUserOption((o) => o.setName('user').setDescription('Siapa yang di-ban').setRequired(true))
    .addStringOption((o) => o.setName('reason').setDescription('Alasan'))
    .addStringOption((o) => o.setName('duration').setDescription(`Masa ban sementara — ${DUR_HELP}. Kosong = permanen`))
    .setDefaultMemberPermissions(PermissionFlagsBits.BanMembers)
    .setDMPermission(false),
  async execute(interaction) {
    const user = interaction.options.getUser('user', true);
    const reason = interaction.options.getString('reason') || 'Nggak disebutin';
    const dur = parseDuration(interaction.options.getString('duration'));
    if (user.id === interaction.user.id) return interaction.reply({ ...err('Nggak bisa ban diri sendiri bestie 💀 — opsinya ada /timeout 5m buat mute diri'), ephemeral: true });
    if (user.id === interaction.client.user.id) return interaction.reply({ ...err('Gue? diban? gak akan gue ban gue sendiri bestie 😤'), ephemeral: true });
    const member = interaction.guild.members.cache.get(user.id);
    if (member && !member.bannable) return interaction.reply({ ...err('Gue nggak bisa ban dia — role dia lebih tinggi 😭'), ephemeral: true });
    try {
      await interaction.guild.members.ban(user.id, { reason: `oleh ${interaction.user.tag}: ${reason}`, deleteMessageSeconds: dur ? 0 : 604800 });
      if (dur) {
        // Tempban beneran: dijadwalkan auto-unban oleh background job (tahan restart)
        moderation.addTempBan(interaction.guild.id, {
          userId: user.id, tag: user.tag, by: interaction.user.tag, reason, durationMs: dur
        });
      }
      await modlogSend(interaction, 'BAN', `${user.tag} (${user.id})`, reason + (dur ? ` • sementara ${interaction.options.getString('duration')} (auto-unban)` : ' • permanen'));
      await interaction.reply({ embeds: [{ color: 0xef4444, description: `🔨 **${user.tag}** udah di-ban${dur ? ` sementara (${interaction.options.getString('duration')})` : ' permanen'}. Alasan: ${reason}` }] });
    } catch (e) {
      await interaction.reply({ ...err('Gagal ban: ' + e.message), ephemeral: true });
    }
  }
};

const unban = {
  data: new SlashCommandBuilder()
    .setName('unban')
    .setDescription('Buka banned user 🕊️')
    .addStringOption((o) => o.setName('user_id').setDescription('ID user yang di-unban').setRequired(true))
    .addStringOption((o) => o.setName('reason').setDescription('Alasan'))
    .setDefaultMemberPermissions(PermissionFlagsBits.BanMembers)
    .setDMPermission(false),
  async execute(interaction) {
    const userId = interaction.options.getString('user_id', true).replace(/[^\d]/g, '');
    const reason = interaction.options.getString('reason') || 'Diampuni 🙏';
    try {
      await interaction.guild.bans.remove(userId, `oleh ${interaction.user.tag}: ${reason}`);
      await modlogSend(interaction, 'UNBAN', userId, reason);
      await interaction.reply({ embeds: [{ color: 0x22c55e, description: `🕊️ User **${userId}** udah di-unban. Welcome back bestie.` }] });
    } catch (e) {
      await interaction.reply({ ...err(`Gagal unban (ID valid nggak? udah ke-ban emang?): ${e.message.slice(0, 100)}`), ephemeral: true });
    }
  }
};

const timeout = {
  data: new SlashCommandBuilder()
    .setName('timeout')
    .setDescription('Bisukan member sementara (mute) 🔇')
    .addUserOption((o) => o.setName('user').setDescription('Siapa yang di-mute').setRequired(true))
    .addStringOption((o) => o.setName('duration').setDescription(DUR_HELP).setRequired(true))
    .addStringOption((o) => o.setName('reason').setDescription('Alasan'))
    .setDefaultMemberPermissions(PermissionFlagsBits.ModerateMembers)
    .setDMPermission(false),
  async execute(interaction) {
    const user = interaction.options.getUser('user', true);
    const ms = parseDuration(interaction.options.getString('duration', true));
    const reason = interaction.options.getString('reason') || 'Nggak disebutin';
    const member = interaction.guild.members.cache.get(user.id);
    if (user.id === interaction.user.id) return interaction.reply({ ...err('Mute diri sendiri? Yaudah gapapa — tapi minimal 5 detik bestie 💀'), ephemeral: true });
    if (user.id === interaction.client.user.id) return interaction.reply({ ...err('Gue nggak bisa mute diri sendiri bestie 😤'), ephemeral: true });
    if (!ms || ms < 5000) return interaction.reply({ ...err('Durasi minimal 5 detik bestie.'), ephemeral: true });
    if (ms > 28 * 86400000) return interaction.reply({ ...err('Max timeout Discord 28 hari.'), ephemeral: true });
    if (!member || !member.moderatable) return interaction.reply({ ...err('Gue nggak bisa mute dia 😭 (role lebih tinggi / bukan member)'), ephemeral: true });
    try {
      await member.timeout(ms, `oleh ${interaction.user.tag}: ${reason}`);
      await modlogSend(interaction, 'TIMEOUT', `${user.tag} (${user.id})`, `${reason} • ${interaction.options.getString('duration')}`);
      await interaction.reply({ embeds: [{ color: 0x38bdf8, description: `🔇 **${user.tag}** dibisukan selama **${interaction.options.getString('duration')}**. Santuy dulu ya bestie.` }] });
    } catch (e) {
      await interaction.reply({ ...err('Gagal timeout: ' + e.message), ephemeral: true });
    }
  }
};

const warn = {
  data: new SlashCommandBuilder()
    .setName('warn')
    .setDescription('Kasih peringatan ke member ⚠️')
    .addUserOption((o) => o.setName('user').setDescription('Siapa yang di-warn').setRequired(true))
    .addStringOption((o) => o.setName('reason').setDescription('Alasan warn').setRequired(true)),
  async execute(interaction) {
    const user = interaction.options.getUser('user', true);
    const reason = interaction.options.getString('reason', true);
    const warns = await moderation.addWarn(interaction.guild.id, user.id, interaction.user.tag, reason);
    await modlogSend(interaction, 'WARN', `${user.tag} (${user.id})`, `${reason} • total ${warns.length} warn`);

    const threshold = moderation.warnActionFor(warns.length);
    let autoActionText = '';
    if (threshold && threshold.action === 'timeout') {
      const member = interaction.guild.members.cache.get(user.id);
      if (member?.moderatable) {
        await member.timeout(threshold.durationMin * 60000, `Auto: ${warns.length} warn`);
        autoActionText = `\n⚡ **Otomatis:** udah ${warns.length} warn → di-timeout ${threshold.durationMin} menit.`;
      }
    } else if (threshold && threshold.action === 'ban') {
      const member = interaction.guild.members.cache.get(user.id);
      if (member?.bannable) {
        await interaction.guild.members.ban(user.id, { reason: `Auto: ${warns.length} warn` });
        autoActionText = `\n🔨 **Otomatis:** udah ${warns.length} warn → auto-ban. Anjay.`;
      }
    }

    await interaction.reply({
      embeds: [{
        color: 0xf59e0b,
        description: `⚠️ **${user.tag}** kena warn #${warns.length}.\nAlasan: ${reason}${autoActionText}`
      }]
    });
    // DM ke user kalau bisa
    try {
      await user.send(`⚠️ Lo kena warn #${warns.length} di server **${interaction.guild.name}**.\nAlasan: ${reason}\nSantuy ya, jangan diulang bestie 💜`);
    } catch { /* DM tertutup, gapapa */ }
  }
};

const warnsCmd = {
  data: new SlashCommandBuilder()
    .setName('warnings')
    .setDescription('Lihat daftar warn user 📋')
    .addUserOption((o) => o.setName('user').setDescription('Cek warn siapa').setRequired(true)),
  async execute(interaction) {
    const user = interaction.options.getUser('user', true);
    const list = moderation.getWarns(interaction.guild.id, user.id);
    if (!list.length) return interaction.reply({ embeds: [{ color: 0x22c55e, description: `✨ **${user.tag}** bersih, nggak ada warn. Good kid bestie!` }] });
    const lines = list.map((w, i) => `\`${i + 1}.\` **${w.reason}** — <t:${Math.floor(w.at / 1000)}:R> oleh ${w.by}`).join('\n');
    await interaction.reply({
      embeds: [{ color: 0x8b5cf6, title: `📋 Warns: ${user.tag} (${list.length} total)`, description: lines.slice(0, 3800) }]
    });
  }
};

const clearwarns = {
  data: new SlashCommandBuilder()
    .setName('clearwarns')
    .setDescription('Hapus semua warn user 🧹')
    .addUserOption((o) => o.setName('user').setDescription('Bersihin warn siapa').setRequired(true))
    .setDefaultMemberPermissions(PermissionFlagsBits.ModerateMembers)
    .setDMPermission(false),
  async execute(interaction) {
    const user = interaction.options.getUser('user', true);
    await moderation.clearWarns(interaction.guild.id, user.id);
    await modlogSend(interaction, 'WARN', `${user.tag} (${user.id})`, 'Semua warn dibersihin (clearwarns)');
    await interaction.reply({ embeds: [{ color: 0x22c55e, description: `🧹 Warn **${user.tag}** udah dibersihin semua. Start fresh bestie!` }] });
  }
};

const purge = {
  data: new SlashCommandBuilder()
    .setName('purge')
    .setDescription('Hapus pesan massal 🧹')
    .addIntegerOption((o) => o.setName('count').setDescription('Jumlah pesan (2-100)').setRequired(true).setMinValue(2).setMaxValue(100))
    .addUserOption((o) => o.setName('user').setDescription('Hapus dari user ini aja'))
    .setDefaultMemberPermissions(PermissionFlagsBits.ManageMessages)
    .setDMPermission(false),
  async execute(interaction) {
    const count = interaction.options.getInteger('count', true);
    const user = interaction.options.getUser('user');
    try {
      let deleted = 0;
      if (user) {
        // Bulk fetch lalu filter per user (nggak semua versi support bulk filter)
        const msgs = await interaction.channel.messages.fetch({ limit: 100 });
        const targets = msgs.filter((m) => m.author.id === user.id && !m.pinned).first(count);
        if (!targets.length) {
          return interaction.reply({ ...err(`Nggak ada pesan ${user.tag} dalam 100 pesan terakhir bestie.`), ephemeral: true });
        }
        deleted = (await interaction.channel.bulkDelete(targets, true)).size;
      } else {
        deleted = (await interaction.channel.bulkDelete(count, true)).size;
      }
      if (deleted === 0) {
        return interaction.reply({ ...err('Nggak ada yang kehapus — pesan >14 hari nggak bisa bulk-delete bestie.'), ephemeral: true });
      }
      await modlogSend(interaction, 'PURGE', `${interaction.channel} (#${interaction.channel.name})`, `Hapus ${deleted} pesan${user ? ` dari ${user.tag}` : ''}`);
      await interaction.reply({ embeds: [{ color: 0x22c55e, description: `🧹 **${deleted}** pesan udah dihapus${user ? ` dari **${user.tag}**` : ''}. Bersih kaleee ✨` }], ephemeral: true });
    } catch (e) {
      await interaction.reply({ ...err('Gagal purge (pesan >14 hari nggak bisa bulk-delete): ' + e.message), ephemeral: true });
    }
  }
};

const modlogCmd = {
  data: new SlashCommandBuilder()
    .setName('modlog')
    .setDescription('Set channel log aksi moderasi 📜')
    .addChannelOption((o) =>
      o.setName('channel').setDescription('Channel buat log moderasi').addChannelTypes(ChannelType.GuildText).setRequired(true)
    )
    .setDefaultMemberPermissions(PermissionFlagsBits.ManageGuild)
    .setDMPermission(false),
  async execute(interaction) {
    const channel = interaction.options.getChannel('channel', true);
    moderation.setModLogChannel(interaction.guild.id, channel.id);
    await interaction.reply({ embeds: [{ color: 0x22c55e, description: `📜 Mod-log diset ke ${channel}. Semua aksi moderasi gue catet di situ ya bestie.` }] });
  }
};

const antispamCmd = {
  data: new SlashCommandBuilder()
    .setName('antispam')
    .setDescription('Set anti-spam otomatis 🤖')
    .addBooleanOption((o) => o.setName('enable').setDescription('Nyalain/matikin anti-spam').setRequired(true))
    .addIntegerOption((o) => o.setName('max_msgs').setDescription('Max pesan dalam jendela (default 5)'))
    .addIntegerOption((o) => o.setName('window_sec').setDescription('Jendela deteksi (default 5s)'))
    .addIntegerOption((o) => o.setName('timeout_min').setDescription('Durasi timeout (default 10m)'))
    .setDefaultMemberPermissions(PermissionFlagsBits.ManageGuild)
    .setDMPermission(false),
  async execute(interaction) {
    const gid = interaction.guild.id;
    const patch = {
      enabled: interaction.options.getBoolean('enable', true),
      maxMsgs: interaction.options.getInteger('max_msgs') || undefined,
      windowSec: interaction.options.getInteger('window_sec') || undefined,
      timeoutSec: (interaction.options.getInteger('timeout_min') || undefined) * 60
    };
    const s = moderation.setAntiSpamSettings(gid, patch);
    await interaction.reply({
      embeds: [{
        color: s.enabled ? 0x22c55e : 0x64748b,
        description: s.enabled
          ? `🤖 **Anti-spam NYALA** — max **${s.maxMsgs}** pesan / ${s.windowSec}s, pelanggar kena timeout **${s.timeoutSec / 60} menit**. Spammer siap jadi juru kalem bestie 🔥`
          : '💤 Anti-spam dimatiin. Semoga server lo tetap santuy.'
      }]
    });
  }
};

// helper kecil
function err(text) { return require('../util').errEmbed(text); }

module.exports = { kick, ban, unban, timeout, warn, warnsCmd, clearwarns, purge, modlogCmd, antispamCmd };
