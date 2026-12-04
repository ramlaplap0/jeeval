/**
 * jeeval • Slash commands Misc: rank, leaderboard, welcome, help, ping, setwelcome
 */
const { SlashCommandBuilder, PermissionFlagsBits, EmbedBuilder, ChannelType } = require('discord.js');
const leveling = require('../leveling');
const welcome = require('../welcome');
const config = require('../config');

const rank = {
  data: new SlashCommandBuilder()
    .setName('rank')
    .setDescription('Lihat rank card lo ⚡')
    .addUserOption((o) => o.setName('user').setDescription('Cek rank orang lain')),
  async execute(interaction) {
    const user = interaction.options.getUser('user') || interaction.user;
    const member = interaction.guild.members.cache.get(user.id) || interaction.member;
    const prog = leveling.progress(interaction.guild.id, user.id);
    await interaction.reply({ embeds: [leveling.rankCard(member, prog)] });
  }
};

const leaderboardCmd = {
  data: new SlashCommandBuilder()
    .setName('leaderboard')
    .setDescription('Top 10 member paling aktif 🏆'),
  async execute(interaction) {
    const rows = leveling.leaderboard(interaction.guild.id, 10);
    if (!rows.length) return interaction.reply({ embeds: [{ color: 0x8b5cf6, description: 'Belum ada yang chat — gaskeun jadi yang pertama bestie 🥇' }] });
    const medals = ['🥇', '🥈', '🥉'];
    const lines = rows.map((r, i) => {
      const tag = r.userId === interaction.user.id ? '**(lo)**' : '';
      return `${medals[i] || `\`${i + 1}.\``} <@${r.userId}> ${tag} — **Level ${r.level}** • ${r.xp} XP • ${r.msg} pesan`;
    });
    await interaction.reply({
      embeds: [{
        color: 0xf59e0b,
        title: '🏆 Leaderboard Server',
        description: lines.join('\n').slice(0, 3800),
        footer: { text: 'jeeval • Premium Serbabisa' },
        timestamp: new Date().toISOString()
      }]
    });
  }
};

const setwelcome = {
  data: new SlashCommandBuilder()
    .setName('setwelcome')
    .setDescription('Atur pesan welcome member baru 👋')
    .addChannelOption((o) => o.setName('channel').setDescription('Channel tujuan pesan welcome').addChannelTypes(ChannelType.GuildText).setRequired(true))
    .addStringOption((o) => o.setName('message').setDescription('Pesan custom. Placeholder: {user} {server} {memberCount}'))
    .addRoleOption((o) => o.setName('autorole').setDescription('Role otomatis buat member baru'))
    .addBooleanOption((o) => o.setName('enable').setDescription('Nyalain welcome (default: nyala)'))
    .setDefaultMemberPermissions(PermissionFlagsBits.ManageGuild)
    .setDMPermission(false),
  async execute(interaction) {
    const channel = interaction.options.getChannel('channel', true);
    const message = interaction.options.getString('message');
    const role = interaction.options.getRole('autorole');
    const enable = interaction.options.getBoolean('enable') ?? true;

    welcome.setSettings(interaction.guild.id, {
      channelId: channel.id,
      message: message || null,
      autoRoleId: role ? role.id : null,
      enabled: enable
    });

    const lines = [
      `👋 Welcome ke **${channel}** — ${enable ? '**NYALA**' : '**MATI**'}`,
      message ? `📝 Pesan custom: "${message.replace(/{user}/g, '@user').replace(/{server}/g, 'server').replace(/{memberCount}/g, 'jumlah')}"` : '📝 Pesan: default gaul ala jeeval',
      role ? `🎭 Auto-role: ${role}` : '🎭 Auto-role: nggak diset'
    ];
    await interaction.reply({ embeds: [{ color: 0x22c55e, title: '✅ Setting Welcome Disimpan', description: lines.join('\n') }] });
  }
};

const testwelcome = {
  data: new SlashCommandBuilder()
    .setName('testwelcome')
    .setDescription('Tes tampilan pesan welcome 🧪')
    .setDefaultMemberPermissions(PermissionFlagsBits.ManageGuild)
    .setDMPermission(false),
  async execute(interaction) {
    const s = welcome.getSettings(interaction.guild.id);
    if (!s.channelId) return interaction.reply({ embeds: [{ color: 0xef4444, description: '❌ Belum diset. Pake `/setwelcome` dulu ya bestie.' }], ephemeral: true });
    const channel = interaction.guild.channels.cache.get(s.channelId);
    if (!channel) return interaction.reply({ embeds: [{ color: 0xef4444, description: '❌ Channel welcome udah kehapus. Set ulang pake `/setwelcome` ya.' }], ephemeral: true });
    const embed = welcome.welcomeEmbed(interaction.member, s.message);
    await channel.send({ embeds: [embed] });
    await interaction.reply({ embeds: [{ color: 0x22c55e, description: `🧪 Tes welcome udah dikirim ke ${channel}. Keren kan bestie? ✨` }], ephemeral: true });
  }
};

const ping = {
  data: new SlashCommandBuilder()
    .setName('ping')
    .setDescription('Cek latency bot 🏓'),
  async execute(interaction) {
    const sent = await interaction.reply({ content: '🏓 Pong!', fetchReply: true });
    const embed = new EmbedBuilder()
      .setColor(0x38bdf8)
      .setDescription(`🏓 **Pong!**\n📡 Latency: **${sent.createdTimestamp - interaction.createdTimestamp}ms**\n💓 Heartbeat: **${Math.round(interaction.client.ws.ping)}ms**\n\n${interaction.client.ws.ping < 100 ? 'Ngebut bestie ⚡' : 'Agak lemot, tapi masih santuy 😅'}`);
    await interaction.editReply({ content: null, embeds: [embed] });
  }
};

const help = {
  data: new SlashCommandBuilder()
    .setName('help')
    .setDescription('Semua fitur jeeval 📖'),
  async execute(interaction) {
    const embed = new EmbedBuilder()
      .setColor(0x8b5cf6)
      .setTitle('📖 jeeval — Premium Serbabisa')
      .setDescription(
        'Teman ngobrol Discord premium: gaul, bilingual (ID/EN), serba bisa. Manggil gue gampang banget:\n' +
        '• **Slash command:** `/ask`, `/translate`\n' +
        '• **Prefix chat:** ketik `ai! pertanyaan lo`\n' +
        '• **Mention:** tag `' + interaction.client.user.username + ' pertanyaan lo`\n' +
        '• **DM:** chat langsung ke gue (private)\n\n'
      )
      .addFields(
        { name: '💬 Ngobrol', value: '`/ask` — tanya apa aja\n`/translate` — terjemahin bahasa apa aja\n`/resetmemory` — hapus ingatan chat', inline: false },
        { name: '🔨 Moderasi', value: '`/kick` `/ban` `/unban` `/timeout`\n`/warn` `/warnings` `/clearwarns` `/purge`\n`/antispam` `/modlog` — auto-log semua aksi', inline: false },
        { name: '🎵 Music', value: '`/play` `/skip` `/stop` `/pause` `/resume`\n`/queue` `/nowplaying` `/volume` `/shuffle`\n`/remove` `/move` `/lyrics` — puter lagu dari YouTube / **Spotify (link track, album, playlist)**\n*(kalo SPOTIFY_USERNAME/PASSWORD diisi di .env: audio Spotify asli langsung, bukan via YouTube 🔥)*', inline: false },
        { name: '⚡ Leveling', value: '`/rank` — rank card lo\n`/leaderboard` — top 10 member\n*(XP otomatis tiap chat)*', inline: false },
        { name: '👋 Welcome', value: '`/setwelcome` — atur pesan & auto-role\n`/testwelcome` — tes tampilannya', inline: false },
        { name: '🎮 Game', value: '`/ttt` — duel TicTacToe berdua\n`/connect4` — duel Connect 4\n`/tebakkata` — battle tebak kata + nyawa\n`/quiz` — duel quiz umum/matematika/English A1-A2\n*(pemenang +50 XP, seri +15 XP masing-masing)*', inline: false },
        { name: '🎈 Auto-reply', value: '`/autoreply` — on/off/list\n*(1255+ frasa → 118 intent: halo→greeting, hujan→cuaca, nugas→deadline, dst — instan, non-AI)*', inline: false },
        { name: '🏓 Util', value: '`/ping` — cek latency\n`/help` — menu ini', inline: false }
      )
      .setFooter({ text: `jeeval v${config.BOT_VERSION} • Made with 💜 buat lo bestie` })
      .setTimestamp();
    await interaction.reply({ embeds: [embed] });
  }
};

const autoreplyCmd = {
  data: new SlashCommandBuilder()
    .setName('autoreply')
    .setDescription('Atur auto-reply gaul instan (non-AI) 🎈')
    .addStringOption((o) =>
      o.setName('action')
        .setDescription('Aksi: on / off / list')
        .addChoices({ name: 'on', value: 'on' }, { name: 'off', value: 'off' }, { name: 'list', value: 'list' })
        .setRequired(true)
    )
    .setDefaultMemberPermissions(PermissionFlagsBits.ManageGuild)
    .setDMPermission(false),
  async execute(interaction) {
    const action = interaction.options.getString('action', true);
    const autoreply = require('../autoreply');
    if (action === 'list') {
      const stats = autoreply.intentStats();
      // kelompokin frasa per-intent (contoh maks 8 per intent biar ringkas)
      const byIntent = new Map();
      for (const p of autoreply.listPatterns()) {
        if (!byIntent.has(p.intent)) byIntent.set(p.intent, []);
        byIntent.get(p.intent).push(p.sample);
      }
      const lines = [];
      for (const [intent, phrases] of byIntent) {
        const shown = phrases.slice(0, 8).map((p) => `\`${p}\``).join(' ');
        const extra = phrases.length > 8 ? ` +${phrases.length - 8} lagi` : '';
        lines.push(`**${intent}** — ${shown}${extra}`);
      }
      return interaction.reply({
        embeds: [{
          color: 0x8b5cf6,
          title: '🎈 Auto-reply — intent yang dikenali',
          description: `Bot ngerti **${stats.totalPhrases} frasa** dalam **${stats.totalIntents} intent** — tiap frasa dipetakin kayak \`halo → greeting\`.\n\n` +
            lines.join('\n').slice(0, 3800) +
            '\n\nPlus intent dinamis: hitungan (`12*8=?`), tanya waktu (`jam berapa`), sapaan sesuai jam server. Semua dibales **instan & gratis** (hardcode, nggak lewat AI). Nyala default; matiin pake `/autoreply off`.'
        }],
        ephemeral: true
      });
    }
    const enabled = action === 'on';
    autoreply.setEnabled(interaction.guild.id, enabled);
    await interaction.reply({
      embeds: [{
        color: enabled ? 0x22c55e : 0x64748b,
        description: enabled
          ? '🎈 **Auto-reply NYALA** — sapaan & obrolan santuy ("halo", "lagi apa", "di mana mana", dst) dibales instan tanpa AI bestie!'
          : '💤 Auto-reply dimatiin. Bot cuma ngelah kalau di-mention / pake `ai!`.'
      }]
    });
  }
};

module.exports = { rank, leaderboardCmd, setwelcome, testwelcome, ping, help, autoreplyCmd };
