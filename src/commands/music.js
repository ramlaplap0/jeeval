/**
 * Jeeval AI • Slash commands Music
 * play, pause, resume, skip, stop, queue, nowplaying, volume, shuffle, remove
 */
const { SlashCommandBuilder } = require('discord.js');
const music = require('../music');
const { errEmbed } = require('../util');

function requireVoice(interaction) {
  const vc = interaction.member?.voice?.channel;
  if (!vc) {
    throw new Error('Masuk voice channel dulu bestie, baru gaskeun muter lagu 🎧');
  }
  return vc;
}

const play = {
  data: new SlashCommandBuilder()
    .setName('play')
    .setDescription('Puter lagu dari YouTube / Spotify (nama, link video, playlist, atau link Spotify) 🎵')
    .addStringOption((o) => o.setName('query').setDescription('Judul lagu / link YouTube / link Spotify (track, album, playlist)').setRequired(true)),
  async execute(interaction) {
    await interaction.deferReply();
    try {
      const vc = requireVoice(interaction);
      const query = interaction.options.getString('query', true);
      await music.join(vc, interaction.channel);
      const res = await music.addToQueue(interaction.guild.id, query, interaction.user.username);
      const first = res.songs[0];
      const fromSpotify = res.type.startsWith('spotify');
      const src = fromSpotify ? '🟢 Spotify → 🎬 YouTube' : '▶️ YouTube';
      if (res.type === 'playlist' || res.type === 'spotify_list') {
        await interaction.editReply({
          embeds: [{
            color: 0xf472b6,
            title: `📃 Playlist: ${res.playlistTitle}`,
            description: `**${res.songs.length} lagu** masuk queue (dari ${interaction.user.username}) 🎶\nSumber: ${src}\nNgelaper: **${first.title}** — ${first.duration || 'live'}\nSisanya nyusul otomatis bestie 🔥`
          }]
        });
      } else {
        const spNote = fromSpotify ? '\n*(Link Spotify digue cariin padanan audionya di YouTube — Spotify nggak ngijinin bot stream langsung)*' : '';
        await interaction.editReply({
          embeds: [{ color: 0xf472b6, description: `🎵 **${first.title}**\n⏱️ Durasi: ${first.duration || 'live'} • Sumber: ${src} • diminta oleh ${interaction.user.username}${res.willStartNow ? ' — gaskeun muter!' : ` (posisi queue #${res.position})`}${spNote}` }]
        });
      }
      music.maybeStart(interaction.guild.id);
    } catch (err) {
      await interaction.editReply({ ...errEmbed(String(err.message).slice(0, 200)) }).catch(() => {});
    }
  }
};

const skip = {
  data: new SlashCommandBuilder()
    .setName('skip')
    .setDescription('Skip lagu yang lagi diputar ⏭️'),
  async execute(interaction) {
    try {
      const title = music.skip(interaction.guild.id);
      await interaction.reply({ embeds: [{ color: 0x38bdf8, description: `⏭️ **${title}** di-skip. Gaskeun lagu berikutnya!` }] });
    } catch (err) {
      await interaction.reply({ ...errEmbed(err.message), ephemeral: true });
    }
  }
};

const stopCmd = {
  data: new SlashCommandBuilder()
    .setName('stop')
    .setDescription('Stop musik & cabut dari voice 🛑'),
  async execute(interaction) {
    const s = music.getSession(interaction.guild.id);
    if (!s) return interaction.reply({ ...errEmbed('Nggak ada sesi musik yang jalan bestie.'), ephemeral: true });
    music.stop(interaction.guild.id);
    await interaction.reply({ embeds: [{ color: 0x22c55e, description: '🛑 Musik di-stop & gue cabut dari voice. Makasih udah manggil gue 💜' }] });
  }
};

const pauseCmd = {
  data: new SlashCommandBuilder()
    .setName('pause')
    .setDescription('Pause lagu ⏸️'),
  async execute(interaction) {
    try {
      music.pause(interaction.guild.id);
      await interaction.reply({ embeds: [{ color: 0xf59e0b, description: '⏸️ Lagu di-pause. Santuy dulu bestie.' }] });
    } catch (err) {
      await interaction.reply({ ...errEmbed(err.message), ephemeral: true });
    }
  }
};

const resume = {
  data: new SlashCommandBuilder()
    .setName('resume')
    .setDescription('Lanjutin lagu yang di-pause ▶️'),
  async execute(interaction) {
    try {
      music.resume(interaction.guild.id);
      await interaction.reply({ embeds: [{ color: 0x22c55e, description: '▶️ Lagu lanjut. Gaskeun bestie! 🔥' }] });
    } catch (err) {
      await interaction.reply({ ...errEmbed(err.message), ephemeral: true });
    }
  }
};

const queue = {
  data: new SlashCommandBuilder()
    .setName('queue')
    .setDescription('Lihat antrian lagu 📜'),
  async execute(interaction) {
    const { current, queue: q } = music.getQueue(interaction.guild.id);
    if (!current && !q.length) return interaction.reply({ ...errEmbed('Queue kosong bestie. `/play` dulu gaskeun 🎵'), ephemeral: true });
    const lines = [];
    if (current) lines.push(`▶️ **Lagi jalan:** ${current.title} • ${current.duration || 'live'} — diminta ${current.requestedBy}`);
    if (q.length) {
      lines.push('\n**Antrian:**');
      q.slice(0, 15).forEach((song, i) => lines.push(`\`${i + 1}.\` ${song.title} • ${song.duration || 'live'} — diminta ${song.requestedBy}`));
      if (q.length > 15) lines.push(`… dan ${q.length - 15} lagu lagi`);
    } else {
      lines.push('\nAntrian kosong — ini lagu terakhir.');
    }
    await interaction.reply({ embeds: [{ color: 0xf472b6, title: '📜 Music Queue', description: lines.join('\n').slice(0, 3800) }] });
  }
};

const np = {
  data: new SlashCommandBuilder()
    .setName('nowplaying')
    .setDescription('Lagu apa yang lagi diputar 🎶'),
  async execute(interaction) {
    const { current } = music.getQueue(interaction.guild.id);
    if (!current) return interaction.reply({ ...errEmbed('Nggak ada lagu yang jalan bestie.'), ephemeral: true });
    await interaction.reply({
      embeds: [{
        color: 0xf472b6,
        title: '🎶 Now Playing',
        description: `**${current.title}**\n⏱️ ${current.duration || 'live'} • 🎤 ${current.author || '-'} • ${current.searchQuery ? '🟢 Spotify' : '▶️ YouTube'}\nDiminta oleh **${current.requestedBy}**`,
        url: current.url
      }]
    });
  }
};

const volume = {
  data: new SlashCommandBuilder()
    .setName('volume')
    .setDescription('Atur volume musik 🔊')
    .addIntegerOption((o) => o.setName('percent').setDescription('5-100').setRequired(true).setMinValue(5).setMaxValue(100)),
  async execute(interaction) {
    try {
      const pct = interaction.options.getInteger('percent', true);
      const vol = music.setVolume(interaction.guild.id, pct / 100);
      await interaction.reply({ embeds: [{ color: 0x22c55e, description: `🔊 Volume diset ke **${pct}%**. ${pct >= 80 ? 'Anjay kenceng, tetep santuy 🗿' : 'Nice, enak didengernya bestie.'}` }] });
    } catch (err) {
      await interaction.reply({ ...errEmbed(err.message), ephemeral: true });
    }
  }
};

const shuffle = {
  data: new SlashCommandBuilder()
    .setName('shuffle')
    .setDescription('Acak antrian lagu 🔀'),
  async execute(interaction) {
    try {
      music.shuffleQueue(interaction.guild.id);
      await interaction.reply({ embeds: [{ color: 0x8b5cf6, description: '🔀 Queue diacak. Kejutan lagu apa ya bestie? ✨' }] });
    } catch (err) {
      await interaction.reply({ ...errEmbed(err.message), ephemeral: true });
    }
  }
};

const remove = {
  data: new SlashCommandBuilder()
    .setName('remove')
    .setDescription('Hapus lagu dari antrian 🗑️')
    .addIntegerOption((o) => o.setName('number').setDescription('Nomor lagu di queue').setRequired(true).setMinValue(1)),
  async execute(interaction) {
    try {
      const removed = music.removeAt(interaction.guild.id, interaction.options.getInteger('number', true));
      await interaction.reply({ embeds: [{ color: 0x22c55e, description: `🗑️ **${removed.title}** dihapus dari queue.` }] });
    } catch (err) {
      await interaction.reply({ ...errEmbed(err.message), ephemeral: true });
    }
  }
};

module.exports = { play, skip, stopCmd, pauseCmd, resume, queue, np, volume, shuffle, remove };
