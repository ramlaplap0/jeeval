/**
 * Jeeval AI • Event: guildMemberAdd (welcome + auto-role)
 */
const { Events } = require('discord.js');
const welcome = require('../welcome');

module.exports = {
  name: Events.GuildMemberAdd,
  async execute(member) {
    const s = welcome.getSettings(member.guild.id);
    if (!s.enabled || !s.channelId) return;
    const channel = member.guild.channels.cache.get(s.channelId);
    if (!channel) return;
    try {
      const embed = welcome.welcomeEmbed(member, s.message);
      await channel.send({ embeds: [embed] });
    } catch { /* channel kekunci — skip */ }
    await welcome.applyAutoRole(member);
  }
};
