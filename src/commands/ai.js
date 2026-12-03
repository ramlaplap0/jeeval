/**
 * Jeeval AI • Slash commands kategori AI (ask, translate, resetmemory)
 */
const { SlashCommandBuilder } = require('discord.js');
const ai = require('../ai');
const { regenerateRow, splitText, regenMap } = require('../embeds');
const { langName, LANG_NAMES } = require('../prompts');

const ask = {
  data: new SlashCommandBuilder()
    .setName('ask')
    .setDescription('Tanya Jeeval AI apa aja — gue jawab gaya gaul 💜')
    .addStringOption((o) =>
      o.setName('prompt').setDescription('Pertanyaan lo bestie').setRequired(true).setMaxLength(1500)
    ),
  async execute(interaction) {
    await interaction.deferReply();
    const prompt = interaction.options.getString('prompt', true);
    try {
      const reply = await ai.chat(interaction.user.id, prompt);
      const first = reply.slice(0, 1800);
      const sent = await interaction.editReply({
        content: `💬 **${interaction.user.username}:** ${prompt.slice(0, 200)}\n\n${first}`,
        components: [regenerateRow()]
      });
      regenMap.set(sent.id, { userId: interaction.user.id, question: prompt });
    } catch (err) {
      await interaction.editReply({ content: `💀 Gagal nanya ke AI: \`${err.message.slice(0, 150)}\` — coba lagi bentar ya bestie.` });
    }
  }
};

const translateCmd = {
  data: new SlashCommandBuilder()
    .setName('translate')
    .setDescription('Terjemahin teks ke bahasa apa aja 🌍')
    .addStringOption((o) =>
      o.setName('text').setDescription('Teks yang mau diterjemahin').setRequired(true).setMaxLength(1500)
    )
    .addStringOption((o) =>
      o.setName('target')
        .setDescription('Bahasa tujuan (default: auto)')
        .addChoices(...Object.keys(LANG_NAMES).slice(0, 24).map((k) => ({ name: `${LANG_NAMES[k]} (${k})`, value: k })))
    )
    .addStringOption((o) =>
      o.setName('source')
        .setDescription('Bahasa sumber (default: auto-detect)')
        .addChoices(...Object.keys(LANG_NAMES).slice(0, 24).map((k) => ({ name: `${LANG_NAMES[k]} (${k})`, value: k })))
    )
    .addBooleanOption((o) => o.setName('secret').setDescription('Hasilnya cuma lo yang liat (ephemeral)')),
  async execute(interaction) {
    await interaction.deferReply({ ephemeral: interaction.options.getBoolean('secret') || false });
    const text = interaction.options.getString('text', true);
    const target = interaction.options.getString('target') || ai.autoTarget(text);
    const source = interaction.options.getString('source');
    try {
      const result = await ai.translate(text, target, source);
      await interaction.editReply({
        embeds: [{
          color: 0x38bdf8,
          title: `🌍 Terjemahan → ${result.targetName}`,
          description: `**Hasil:**\n${result.text.slice(0, 2000)}`,
          footer: { text: `Jeeval AI • sumber: ${result.sourceName}` },
          timestamp: new Date().toISOString()
        }]
      });
    } catch (err) {
      await interaction.editReply({ content: `💀 Gagal translate: \`${err.message.slice(0, 150)}\` — coba lagi ya bestie.` });
    }
  }
};

const resetMemory = {
  data: new SlashCommandBuilder()
    .setName('resetmemory')
    .setDescription('Hapus ingatan chat lo dengan Jeeval AI (memori perlima baru) 🧹'),
  async execute(interaction) {
    ai.resetHistory(interaction.user.id);
    await interaction.reply({
      embeds: [{ color: 0x22c55e, description: '🧹 Beres! Ingatan obrolan lo udah gue format ulang. Mulai lagi dari nol ya bestie 💜' }]
    });
  }
};

module.exports = { ask, translateCmd, resetMemory };
