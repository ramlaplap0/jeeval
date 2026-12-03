/**
 * Jeeval AI • Command handler: load semua slash command dari folder commands
 */
const fs = require('fs');
const path = require('path');

/** Kumpulin semua command dari module commands/*.js */
function loadCommands() {
  const commands = new Map(); // name → command object
  const dir = path.join(__dirname, 'commands');
  const files = fs.readdirSync(dir).filter((f) => f.endsWith('.js'));

  for (const file of files) {
    const mod = require(path.join(dir, file));
    for (const cmd of Object.values(mod)) {
      if (cmd?.data?.name) commands.set(cmd.data.name, cmd);
    }
  }
  return commands;
}

module.exports = { loadCommands };
