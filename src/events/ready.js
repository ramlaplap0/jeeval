/**
 * Jeeval AI • Event: ready — daftarin slash commands + background jobs
 */
const { Events, REST, Routes, ActivityType } = require('discord.js');
const { loadCommands } = require('../handler');
const moderation = require('../moderation');
const { flushAll } = require('../store');
const config = require('../config');

module.exports = {
  name: Events.ClientReady,
  once: true,
  async execute(client) {
    console.log(`\n🚀 Jeeval AI online sebagai ${client.user.tag} — ${client.guilds.cache.size} server\n`);

    // Daftarin slash commands (global — bisa nyampe semua server dalam ~1 jam)
    try {
      const commands = [...loadCommands().values()].map((c) => c.data.toJSON());
      const rest = new REST({ version: '10' }).setToken(config.TOKEN);
      await rest.put(Routes.applicationCommands(client.user.id), { body: commands });
      console.log(`✅ ${commands.length} slash commands terdaftar ke Discord\n`);
    } catch (err) {
      console.error('❌ Gagal daftar slash commands:', err.message);
    }

    // Background jobs: auto-unban tempban + mod-log dkk.
    moderation.init(client);

    // Set presence yang keren
    const setPresence = () => {
      const acts = [
        { name: 'ai! tanya apa aja • /help', type: ActivityType.Watching },
        { name: 'obrolan bestie-bestie 💜', type: ActivityType.Listening },
        { name: '/help • serba bisa 🔥', type: ActivityType.Playing }
      ];
      const pick = acts[Math.floor(Math.random() * acts.length)];
      client.user.setPresence({ activities: [pick], status: 'online' });
    };
    setPresence();
    setInterval(setPresence, 5 * 60 * 1000).unref?.();

    // Cek tempban yang jatuh tempo saat startup (nggak nunggu 60 detik pertama)
    moderation.checkTempBans(client).catch((e) => console.error('[tempban]', e.message));
  }
};
