/**
 * ╔═══════════════════════════════════════════════════════════════╗
 * ║  Jeeval AI — Bot Discord AI Premium • Gaul • Bilingual • Serbabisa ║
 * ║  jalan di mana aja (Termux-friendly, zero native module)       ║
 * ╚═══════════════════════════════════════════════════════════════╝
 */
const { Client, GatewayIntentBits, Partials } = require('discord.js');
const config = require('./src/config');
const { registerEvents } = require('./src/events');
const { flushAll } = require('./src/store');

if (!config.TOKEN) {
  console.error(`
❌ DISCORD_TOKEN belum diisi bestie!

   1. Copy .env.example jadi .env   →  cp .env.example .env
   2. Isi token bot dari Discord Developer Portal
   3. Isi OPENROUTER_API_KEY dari https://openrouter.ai/keys
   4. Jalanin lagi: node index.js

📖 Panduan lengkap ada di README.md
`);
  process.exit(1);
}

const client = new Client({
  intents: [
    GatewayIntentBits.Guilds,
    GatewayIntentBits.GuildMembers,      // welcome member baru (PRIVILEGED — nyalain di portal!)
    GatewayIntentBits.GuildMessages,
    GatewayIntentBits.MessageContent,   // baca pesan (PRIVILEGED — nyalain di portal!)
    GatewayIntentBits.GuildVoiceStates, // music
    GatewayIntentBits.GuildModeration,   // ban events
    GatewayIntentBits.DirectMessages,   // AI via DM
    GatewayIntentBits.GuildMessageReactions
  ],
  partials: [Partials.Channel, Partials.Message]
});

registerEvents(client);

// Graceful shutdown: flush DB ke disk sebelum mati (biar data nggak bolong)
function shutdown(signal) {
  console.log(`\n${signal} diterima — flush data & tutup koneksi…`);
  try { flushAll(); } catch {}
  try { client.destroy(); } catch {}
  process.exit(0);
}
process.on('SIGINT', () => shutdown('SIGINT'));
process.on('SIGTERM', () => shutdown('SIGTERM'));

client.login(config.TOKEN).catch((err) => {
  console.error('\n❌ Gagal login ke Discord:', err.message);
  if (/disallowed intents/i.test(err.message)) {
    console.error(`
⚠️  Token valid tapi intent-nya belum diaktifin:
   → https://discord.com/developers/applications
   → pilih app lo → Bot → aktifin "SERVER MEMBERS INTENT" & "MESSAGE CONTENT INTENT"
   → Save Changes, jalanin lagi.
`);
  }
  process.exit(1);
});
