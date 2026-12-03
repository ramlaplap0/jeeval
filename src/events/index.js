/**
 * Jeeval AI • Registrasi semua event handlers
 */
const fs = require('fs');
const path = require('path');

function registerEvents(client) {
  const dir = path.join(__dirname);
  const files = fs.readdirSync(dir).filter((f) => f.endsWith('.js') && f !== 'index.js');

  for (const file of files) {
    const ev = require(path.join(dir, file));
    const once = ev.once || false;
    client[once ? 'once' : 'on'](ev.name, (...args) => ev.execute(...args, client));
  }
}

module.exports = { registerEvents };
