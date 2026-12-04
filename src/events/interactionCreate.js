/**
 * jeeval • Event: interactionCreate (slash commands + tombol regenerate + tombol game)
 */
const { Events } = require('discord.js');
const { loadCommands } = require('../handler');
const ai = require('../ai');
const { regenerateRow, splitText, regenMap } = require('../embeds');
const { handleGameButton, handleQuizButton, handleTebakSelect, handleRematchButton, handleCancelButton } = require('../commands/games');

const commands = loadCommands();

module.exports = {
  name: Events.InteractionCreate,
  async execute(interaction) {
    // ── Slash command ─────────────────────────────────────
    if (interaction.isChatInputCommand()) {
      const cmd = commands.get(interaction.commandName);
      if (!cmd) return;
      try {
        await cmd.execute(interaction);
      } catch (err) {
        console.error(`[cmd:${interaction.commandName}]`, err);
        const msg = `💀 Ada yang error pas jalanin command ini: \`${String(err.message || err).slice(0, 150)}\`. Coba lagi ya bestie.`;
        if (interaction.deferred || interaction.replied) {
          await interaction.editReply({ content: msg, embeds: [] }).catch(() => {});
        } else {
          await interaction.reply({ content: msg, ephemeral: true }).catch(() => {});
        }
      }
      return;
    }

    // ── Select menu tebak kata (jeeval:tebak:gameId:A-M / N-Z) ──
    if (interaction.isStringSelectMenu() && interaction.customId.startsWith('jeeval:tebak:')) {
      try {
        await handleTebakSelect(interaction);
      } catch (err) {
        console.error('[tebak-select]', err);
        await interaction.reply({
          content: `💀 Tebak kata error: \`${String(err.message || err).slice(0, 120)}\` — coba lagi ya bestie.`,
          ephemeral: true
        }).catch(() => {});
      }
      return;
    }

    // ── Tombol game (/ttt, /connect4, /tebakkata, /quiz) ───
    if (interaction.isButton() && (
      interaction.customId.startsWith('jeeval:ttt:') ||
      interaction.customId.startsWith('jeeval:c4:') ||
      interaction.customId.startsWith('jeeval:tebak:'))) {
      try {
        await handleGameButton(interaction);
      } catch (err) {
        console.error('[game-button]', err);
        await interaction.reply({
          content: `💀 Game error: \`${String(err.message || err).slice(0, 120)}\` — coba lagi ya bestie.`,
          ephemeral: true
        }).catch(() => {});
      }
      return;
    }

    // ── Tombol quiz (/quiz) ────────────────────────────────
    if (interaction.isButton() && interaction.customId.startsWith('jeeval:quiz:')) {
      try {
        await handleQuizButton(interaction);
      } catch (err) {
        console.error('[quiz-button]', err);
        await interaction.reply({
          content: `💀 Quiz error: \`${String(err.message || err).slice(0, 120)}\` — coba lagi ya bestie.`,
          ephemeral: true
        }).catch(() => {});
      }
      return;
    }

    // ── Tombol rematch semua game ──────────────────────────
    if (interaction.isButton() && interaction.customId.startsWith('jeeval:rematch:')) {
      try {
        await handleRematchButton(interaction);
      } catch (err) {
        console.error('[rematch-button]', err);
        await interaction.reply({
          content: `💀 Rematch error: \`${String(err.message || err).slice(0, 120)}\` — coba lagi ya bestie.`,
          ephemeral: true
        }).catch(() => {});
      }
      return;
    }

    // ── Tombol batal/menyerah game ─────────────────────────
    if (interaction.isButton() && interaction.customId.startsWith('jeeval:batal:')) {
      try {
        await handleCancelButton(interaction);
      } catch (err) {
        console.error('[cancel-button]', err);
        await interaction.reply({
          content: `💀 Gagal batalin game: \`${String(err.message || err).slice(0, 120)}\` — coba lagi ya bestie.`,
          ephemeral: true
        }).catch(() => {});
      }
      return;
    }

    // ── Tombol Regenerate jawaban AI ──────────────────────
    if (interaction.isButton() && interaction.customId === 'jeeval:regen') {
      const info = regenMap.get(interaction.message.id);
      if (!info) {
        return interaction.reply({ content: 'Jawaban ini udah kedaluwarsa di memori gue bestie 😅', ephemeral: true });
      }
      if (info.userId !== interaction.user.id) {
        return interaction.reply({ content: 'Ini bukan jawaban pertanyaan lo bestie 💀', ephemeral: true });
      }
      await interaction.deferUpdate();
      try {
        const reply = await ai.regenerate(info.userId, info.question);
        if (!reply) throw new Error('nggak ada yang bisa di-regenerate');
        for (const chunk of splitText(reply)) {
          await interaction.editReply({ content: chunk, components: [regenerateRow()] });
          break; // editReply cuma sekali — chunk pertama (chunk berikutnya jarang terjadi di chat)
        }
        regenMap.set(interaction.message.id, { userId: info.userId, question: info.question });
      } catch (err) {
        await interaction.followUp({ content: `💀 Gagal regenerate: \`${String(err.message).slice(0, 120)}\`` , ephemeral: true }).catch(() => {});
      }
      return;
    }
  },
  regenMap
};
