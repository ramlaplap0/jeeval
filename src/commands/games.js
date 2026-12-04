/**
 * jeeval • Slash commands Games: /ttt, /connect4, /tebakkata
 * 3 game duel berdua — semua interaktif pake tombol, langsung di channel.
 */
const { SlashCommandBuilder, EmbedBuilder, ActionRowBuilder, ButtonBuilder, ButtonStyle } = require('discord.js');
const games = require('../games');
const config = require('../config');

const GAME_COLOR = 0x10b981; // hijau game

const SYM = { ttt: ['❌', '⭕'], c4: ['🔴', '🟡'] };
const symOf = (game, idx) => SYM[game.type][idx];

// ── Rendering papan ─────────────────────────────────────────────

/** Label tombol TTT per sel */
function tttLabel(board, i) {
  return board[i] === 'X' ? '❌' : board[i] === 'O' ? '⭕' : '⬜';
}

/** Papan TTT → 3 ActionRow x 3 tombol */
function tttRows(game) {
  const rows = [];
  for (let r = 0; r < 3; r++) {
    rows.push(new ActionRowBuilder().addComponents(
      ...[0, 1, 2].map((c) => {
        const i = r * 3 + c;
        const taken = game.state.board[i];
        return new ButtonBuilder()
          .setCustomId(`jeeval:ttt:${game.gameId}:${i}`)
          .setLabel(tttLabel(game.state.board, i))
          .setStyle(taken ? ButtonStyle.Secondary : ButtonStyle.Primary)
          .setDisabled(!!taken || game.over);
      })
    ));
  }
  return rows;
}

/** Papan C4 → embed text (grid 7x6) + tombol kolom 1-7 */
function c4BoardText(game) {
  const g = game.state.grid;
  let text = '';
  for (let r = games.c4Rows - 1; r >= 0; r--) {
    let line = '';
    for (let c = 0; c < games.c4Cols; c++) {
      const s = g[c][r];
      line += s === 'R' ? '🔴' : s === 'Y' ? '🟡' : '⚫';
    }
    text += line + '\n';
  }
  return text;
}

function c4Rows(game) {
  const buttons = Array.from({ length: games.c4Cols }, (_, c) => {
    const b = new ButtonBuilder()
      .setCustomId(`jeeval:c4:${game.gameId}:${c}`)
      .setLabel(String(c + 1))
      .setStyle(ButtonStyle.Primary)
      .setDisabled(game.over || game.state.grid[c].length >= games.c4Rows);
    return b;
  });
  return [new ActionRowBuilder().addComponents(...buttons)];
}

/** Embed game generik + tombol giliran */
function gameEmbed(game, title, extra) {
  const [a, b] = game.players;
  const turnMention = game.over ? null : `<@${game.players[game.turn]}>`;
  const embed = new EmbedBuilder()
    .setColor(GAME_COLOR)
    .setTitle(`🎮 ${title}`)
    .setDescription(
      (extra || '') +
      `\n<@${a}> ${symOf(game, 0)} **VS** ${symOf(game, 1)} <@${b}>` +
      (game.over ? '' : `\n\n🎯 Giliran: **${turnMention}**`)
    )
    .setFooter({ text: `jeeval v${config.BOT_VERSION} • Game Zone • 15 menit idle = hangus` })
    .setTimestamp();
  return embed;
}

// ══════════════════════════════════════════════════════════════
// /ttt — TicTacToe klasik
// ══════════════════════════════════════════════════════════════
const tttCmd = {
  data: new SlashCommandBuilder()
    .setName('ttt')
    .setDescription('Duel TicTacToe 3x3 berdua ⭕')
    .addUserOption((o) => o.setName('lawan').setDescription('Lawan lo').setRequired(true))
    .setDMPermission(false),
  async execute(interaction) {
    return startGame(interaction, 'ttt', 'TicTacToe', 'Pilih sel — bikin 3 sejajar (baris/kolom/diagonal) buat menang.');
  }
};

// ══════════════════════════════════════════════════════════════
// /connect4 — Connect Four
// ══════════════════════════════════════════════════════════════
const connect4Cmd = {
  data: new SlashCommandBuilder()
    .setName('connect4')
    .setDescription('Duel Connect 4 — jatuhkan chip, bikin 4 sejajar 🔴')
    .addUserOption((o) => o.setName('lawan').setDescription('Lawan lo').setRequired(true))
    .setDMPermission(false),
  async execute(interaction) {
    return startGame(interaction, 'c4', 'Connect 4', 'Jatuhkan chip di kolom — **4 sejajar** (manapun arahnya) = menang.');
  }
};

// ══════════════════════════════════════════════════════════════
// /tebakkata — battle tebak kata bergiliran
// ══════════════════════════════════════════════════════════════
const tebakCmd = {
  data: new SlashCommandBuilder()
    .setName('tebakkata')
    .setDescription('Duel Tebak Kata — tebak huruf, lawan nyawa! 🔤')
    .addUserOption((o) => o.setName('lawan').setDescription('Lawan lo').setRequired(true))
    .setDMPermission(false),
  async execute(interaction) {
    return startGame(interaction, 'tebak', 'Tebak Kata', 'Tebak hurufnya bergiliran — salah = nyawa lo berkurang. Yang nyawa-nya abis duluan kalah!');
  }
};

/** Starter game umum — dipake 3 command */
async function startGame(interaction, type, title, desc) {
  const opponent = interaction.options.getUser('lawan', true);
  if (opponent.id === interaction.user.id) {
    return interaction.reply({ embeds: [{ color: 0xef4444, description: '💀 Lawan diri sendiri? Main sama bot aja... eh, pilih lawan lain bestie.' }], ephemeral: true });
  }
  if (opponent.bot) {
    return interaction.reply({ embeds: [{ color: 0xef4444, description: '💀 Bot doang lawannya? Nanti gue bikinin mode vs-bot ya, sekarang lawan manusia dulu bestie.' }], ephemeral: true });
  }
  const existing = games.getGame(interaction.channel.id);
  if (existing && !existing.over && !games.isExpired(existing)) {
    return interaction.reply({ embeds: [{ color: 0xf59e0b, description: `⚠️ Masih ada game lagi di channel ini bestie — selesaikan dulu atau tunggu (${Math.ceil((15 * 60 * 1000 - (Date.now() - existing.updatedAt)) / 60000)} menit lagi hangus).` }], ephemeral: true });
  }

  const game = games.newGame(interaction.channel.id, type, interaction.user.id, opponent.id);
  game.guildId = interaction.guild.id; // buat XP reward
  games.setGame(interaction.channel.id, game);

  const embed = gameEmbed(game, title, desc + '\n');
  let components;
  if (type === 'ttt') components = tttRows(game);
  else if (type === 'c4') {
    embed.setDescription(desc + `\n${c4BoardText(game)}\n<@${game.players[0]}> 🔴 **VS** 🟡 <@${game.players[1]}>` + (game.over ? '' : `\n\n🎯 Giliran: **<@${game.players[game.turn]}>**`));
    components = c4Rows(game);
  } else {
    // tebak kata: papan huruf a-z
    components = tebakRows(game);
    embed.setDescription(
      desc + `\n\n📜 Kata: **${games.tebakDisplay(game.state)}**\n💡 Hint: *${game.state.hint}*\n` +
      `<@${game.players[0]}> VS <@${game.players[1]}>` +
      (game.over ? '' : `\n\n🎯 Giliran: **<@${game.players[game.turn]}>**`)
    );
  }
  await interaction.reply({ embeds: [embed], components });
}

/** Baris tombol huruf A-Z (3 baris x 9) utk tebak kata */
function tebakRows(game) {
  const alphabet = 'abcdefghijklmnopqrstuvwxyz';
  const rows = [];
  for (let i = 0; i < 3; i++) {
    const buttons = alphabet.slice(i * 9, i * 9 + 9).split('').map((ch) => new ButtonBuilder()
      .setCustomId(`jeeval:tebak:${game.gameId}:${ch}`)
      .setLabel(ch.toUpperCase())
      .setStyle(game.state.revealed.has(ch) ? ButtonStyle.Success : ButtonStyle.Primary)
      .setDisabled(game.over || game.state.revealed.has(ch)));
    rows.push(new ActionRowBuilder().addComponents(...buttons));
  }
  return rows;
}

// dipake sama interactionCreate pas tombol game diklik — didefinisikan di sini biar
// semua logic game nangkring di satu modul
async function handleGameButton(interaction) {
  const [, type, gameId, cell] = interaction.customId.split(':');
  const game = games.getGame(interaction.channel.id);
  if (!game || game.gameId !== gameId) {
    return interaction.reply({ content: 'Game ini udah selesai/kedaluwarsa bestie 🔒', ephemeral: true });
  }
  if (games.isExpired(game)) {
    games.clearGame(interaction.channel.id);
    return interaction.reply({ content: 'Game kedaluwarsa karena idle 15 menit bestie ⏰', ephemeral: true });
  }
  const playerIdx = game.players.indexOf(interaction.user.id);
  if (playerIdx === -1) {
    return interaction.reply({ content: 'Lo bukan pemain game ini bestie 🙅', ephemeral: true });
  }
  if (playerIdx !== game.turn && !game.over) {
    return interaction.reply({ content: `Bukan giliran lo bestie — sabar ya ⏳`, ephemeral: true });
  }
  if (game.over) {
    return interaction.reply({ content: 'Game udah beres bestie ✅', ephemeral: true });
  }

  if (type === 'ttt') {
    const i = Number(cell);
    if (game.state.board[i]) return interaction.reply({ content: 'Sel udah diisi bestie ⛔', ephemeral: true });
    game.state.board[i] = playerIdx === 0 ? 'X' : 'O';
    const res = games.tttCheck(game.state.board);
    if (res?.winner) {
      game.over = true;
      const winnerId = game.players[playerIdx];
      games.rewardEnd({ ...game, guildId: game.guildId }, [winnerId]);
      const embed = gameEmbed({ ...game, over: true }, 'TicTacToe — SELESAI',
        `🏆 **<@${winnerId}> MENANG!** +50 XP\n${boardTextTTT(game)}\n`);
      return interaction.update({ embeds: [embed], components: tttRows({ ...game, over: true }) });
    }
    if (res?.draw) {
      game.over = true;
      games.rewardEnd({ ...game, guildId: game.guildId }, []);
      const embed = gameEmbed({ ...game, over: true }, 'TicTacToe — SERI',
        `🤝 Seri! Dua-duanya dapet +15 XP\n${boardTextTTT(game)}\n`);
      return interaction.update({ embeds: [embed], components: tttRows({ ...game, over: true }) });
    }
    games.nextTurn(game);
    games.setGame(interaction.channel.id, game);
    return interaction.update({ embeds: [gameEmbed(game, 'TicTacToe', boardTextTTT(game) + '\n')], components: tttRows(game) });
  }

  if (type === 'c4') {
    const col = Number(cell);
    const sym = playerIdx === 0 ? 'R' : 'Y';
    const drop = games.c4Drop(game.state.grid, col, sym);
    if (!drop.ok) return interaction.reply({ content: 'Kolom penuh bestie ⛔', ephemeral: true });
    const win = games.c4Check(game.state.grid, col, drop.row);
    if (win) {
      game.over = true;
      const winnerId = game.players[playerIdx];
      games.rewardEnd({ ...game, guildId: game.guildId }, [winnerId]);
      const embed = gameEmbed({ ...game, over: true }, 'Connect 4 — SELESAI', `🏆 **<@${winnerId}> MENANG!** +50 XP\n${c4BoardText(game)}\n`);
      return interaction.update({ embeds: [embed], components: c4Rows({ ...game, over: true }) });
    }
    if (games.c4Full(game.state.grid)) {
      game.over = true;
      games.rewardEnd({ ...game, guildId: game.guildId }, []);
      const embed = gameEmbed({ ...game, over: true }, 'Connect 4 — SERI', `🤝 Seri! Dua-duanya dapet +15 XP\n${c4BoardText(game)}\n`);
      return interaction.update({ embeds: [embed], components: c4Rows({ ...game, over: true }) });
    }
    games.nextTurn(game);
    games.setGame(interaction.channel.id, game);
    const embed = gameEmbed(game, 'Connect 4', '')
      .setDescription(`Jatuhkan chip di kolom — **4 sejajar** = menang.\n${c4BoardText(game)}\n<@${game.players[0]}> 🔴 **VS** 🟡 <@${game.players[1]}>\n\n🎯 Giliran: **<@${game.players[game.turn]}>**`);
    return interaction.update({ embeds: [embed], components: c4Rows(game) });
  }

  if (type === 'tebak') {
    const res = games.tebakGuess(game.state, interaction.user.id, cell);
    if (res.invalid) return interaction.reply({ content: 'Tebalan huruf a-z aja bestie 🔤', ephemeral: true });
    if (res.repeated) return interaction.reply({ content: 'Huruf itu udah pernah dibuka bestie 👀', ephemeral: true });

    // update tombol huruf yang kebuka
    const updated = games.getGame(interaction.channel.id);
    let embed;
    let components;

    if (res.hit) {
      if (res.solved) {
        // kata lengkap → pemain terakhir yang nebak huruf terakhir menang
        game.over = true;
        const winnerId = interaction.user.id;
        games.rewardEnd({ ...game, guildId: game.guildId }, [winnerId]);
        embed = tebakEmbed(game, `🏆 **<@${winnerId}> MENANG!** Kata: **${game.state.word.toUpperCase()}** +50 XP`);
        components = tebakRows({ ...game, over: true });
        return interaction.update({ embeds: [embed], components });
      }
      embed = tebakEmbed(game, `✅ **${cell.toUpperCase()}** ada di kata! Giliran berganti.`);
    } else {
      const lives = game.state.lives[interaction.user.id];
      if (res.eliminated) {
        // nyawa habis → lawan yang menang
        game.over = true;
        const loserIdx = game.players.indexOf(interaction.user.id);
        const winnerId = game.players[loserIdx === 0 ? 1 : 0];
        games.rewardEnd({ ...game, guildId: game.guildId }, [winnerId]);
        embed = tebakEmbed(game, `💀 Nyawa <@${interaction.user.id}> abis — **<@${winnerId}> MENANG!** Kata: **${game.state.word.toUpperCase()}** +50 XP`);
        components = tebakRows({ ...game, over: true });
        return interaction.update({ embeds: [embed], components });
      }
      embed = tebakEmbed(game, `❌ **${cell.toUpperCase()}** nggak ada! Nyawa <@${interaction.user.id}> sisa **${lives}**.`);
    }
    games.nextTurn(game);
    games.setGame(interaction.channel.id, game);
    return interaction.update({ embeds: [embed], components: tebakRows(game) });
  }
}

function tebakEmbed(game, headline) {
  const livesInfo = game.players.map((p) => `<@${p}> ${'❤️'.repeat(Math.max(0, game.state.lives[p] ?? games.tebakLives))}`).join(' VS ');
  return new EmbedBuilder()
    .setColor(GAME_COLOR)
    .setTitle('🎮 Tebak Kata')
    .setDescription(
      `${headline}\n\n📜 Kata: **${games.tebakDisplay(game.state)}**\n💡 Hint: *${game.state.hint}*\n${livesInfo}` +
      (game.over ? '' : `\n🎯 Giliran: **<@${game.players[game.turn]}>**`)
    )
    .setFooter({ text: `jeeval v${config.BOT_VERSION} • Game Zone • salah tebak = nyawa berkurang` })
    .setTimestamp();
}

function boardTextTTT(game) {
  const b = game.state.board;
  return [0, 1, 2].map((r) => [0, 1, 2].map((c) => tttLabel(b, r * 3 + c)).join('')).join('\n');
}

// ══════════════════════════════════════════════════════════════
// /quiz — Duel Quiz (umum / matematika / english A1-A2 / campur)
// ══════════════════════════════════════════════════════════════
const quiz = require('../games/quiz');
const { CAT_LABEL } = require('../games/quiz-bank');

const quizCmd = {
  data: new SlashCommandBuilder()
    .setName('quiz')
    .setDescription('Duel Quiz berdua — pengetahuan umum, matematika, English A1/A2 🧠')
    .addUserOption((o) => o.setName('lawan').setDescription('Lawan lo').setRequired(true))
    .addStringOption((o) => o
      .setName('kategori')
      .setDescription('Kategori soal (default: campur)')
      .addChoices(
        { name: '🌍 Campur semua', value: 'campur' },
        { name: '🌍 Pengetahuan Umum', value: 'umum' },
        { name: '➗ Matematika Dasar', value: 'matematika' },
        { name: '🔤 English A1/A2', value: 'english' }
      ))
    .setDMPermission(false),
  async execute(interaction) {
    const opponent = interaction.options.getUser('lawan', true);
    if (opponent.id === interaction.user.id) {
      return interaction.reply({ embeds: [{ color: 0xef4444, description: '💀 Lawan diri sendiri? Pilih lawan lain bestie — duel butuh dua otak.' }], ephemeral: true });
    }
    if (opponent.bot) {
      return interaction.reply({ embeds: [{ color: 0xef4444, description: '💀 Bot gak bisa ikut quiz bestie — lawan manusia dulu ya.' }], ephemeral: true });
    }
    const existing = games.getGame(interaction.channel.id);
    if (existing && !existing.over && !games.isExpired(existing)) {
      return interaction.reply({ embeds: [{ color: 0xf59e0b, description: '⚠️ Masih ada game lagi di channel ini bestie — tunggu kelar dulu.' }], ephemeral: true });
    }

    const cat = interaction.options.getString('kategori') || 'campur';
    const players = [interaction.user.id, opponent.id];
    const firstTurn = Math.random() < 0.5 ? 0 : 1; // giliran random biar adil
    const qState = quiz.quizNew(players, cat, firstTurn);

    // simpen sebagai game bertipe 'quiz' — nyambung ke state manager games
    const game = {
      gameId: require('crypto').randomUUID().slice(0, 8),
      type: 'quiz',
      state: qState,
      players,
      turn: firstTurn, // turn disinkron sama soal aktif
      guildId: interaction.guild.id,
      startedAt: Date.now(),
      updatedAt: Date.now(),
      over: false
    };
    games.setGame(interaction.channel.id, game);

    await interaction.reply({ embeds: [quizEmbed(game, 'Duel dimulai! 🧠')], components: quizRows(game) });
  }
};

/** Embed soal quiz aktif / hasil final */
function quizEmbed(game, headline) {
  const st = game.state;
  const q = quiz.quizCurrent(st);
  const [a, b] = st.players;
  const scoreLine = `📊 **Skor:** <@${a}> **${st.scores[a]}** — **${st.scores[b]}** <@${b}>`;
  const catLabel = CAT_LABEL[st.cat] || '🌍 Campur';

  if (game.over) {
    const winnerId = quiz.quizWinner(st);
    const [sa, sb] = [st.scores[a], st.scores[b]];
    const title = winnerId ? 'Quiz — SELESAI 🏆' : 'Quiz — SERI 🤝';
    const verdict = winnerId
      ? `🏆 **<@${winnerId}> MENANG ${Math.max(sa, sb)}–${Math.min(sa, sb)}!** +50 XP`
      : `🤝 Seri ${sa}–${sb}! Dua-duanya +15 XP`;
    return new EmbedBuilder()
      .setColor(GAME_COLOR)
      .setTitle(title)
      .setDescription(`${verdict}\n${scoreLine}\n\nKategori: ${catLabel}`)
      .setFooter({ text: `jeeval v${config.BOT_VERSION} • Game Zone • Duel Quiz` })
      .setTimestamp();
  }

  const nomor = st.idx + 1;
  const total = st.questions.length;
  const pemain = quiz.quizPlayerAt(st, st.idx);
  return new EmbedBuilder()
    .setColor(GAME_COLOR)
    .setTitle(`🧠 Duel Quiz — ${catLabel}`)
    .setDescription(
      `${headline}\n\n**Soal ${nomor}/${total}${st.suddenDeath ? ' ⚡ SUDDEN DEATH' : ''}**\n` +
      `❓ ${q.q}\n\n` +
      `${scoreLine}\n\n🎯 Dijawab: **<@${pemain}>**`
    )
    .setFooter({ text: `jeeval v${config.BOT_VERSION} • Game Zone • jawab pake tombol di bawah` })
    .setTimestamp();
}

/** 4 tombol pilihan jawaban (A/B/C/D) + tombol skip */
function quizRows(game) {
  const st = game.state;
  const q = quiz.quizCurrent(st);
  if (!q || game.over) return [];
  const labels = ['A', 'B', 'C', 'D'];
  const buttons = q.options.map((opt, i) => new ButtonBuilder()
    .setCustomId(`jeeval:quiz:${game.gameId}:${i}`)
    .setLabel(`${labels[i]} — ${String(opt).slice(0, 70)}`)
    .setStyle(ButtonStyle.Primary));
  return [new ActionRowBuilder().addComponents(...buttons)];
}

/** Handler tombol quiz — dipanggil dari interactionCreate */
async function handleQuizButton(interaction) {
  const [, , gameId, choice] = interaction.customId.split(':');
  const game = games.getGame(interaction.channel.id);
  if (!game || game.gameId !== gameId || game.type !== 'quiz') {
    return interaction.reply({ content: 'Quiz ini udah selesai/kedaluwarsa bestie 🔒', ephemeral: true });
  }
  if (games.isExpired(game)) {
    games.clearGame(interaction.channel.id);
    return interaction.reply({ content: 'Quiz kedaluwarsa karena idle 15 menit bestie ⏰', ephemeral: true });
  }
  const st = game.state;
  const pemain = quiz.quizPlayerAt(st, st.idx);
  if (interaction.user.id !== pemain && !game.over) {
    return interaction.reply({ content: 'Bukan giliran lo bestie — sabar ya ⏳', ephemeral: true });
  }
  if (game.over) {
    return interaction.reply({ content: 'Quiz udah beres bestie ✅', ephemeral: true });
  }

  const pick = Number(choice);
  const q = quiz.quizCurrent(st);
  const res = quiz.quizAnswer(st, pick);
  game.updatedAt = Date.now();

  // jawaban benar/salah → feedback singkat
  const benar = res.correct ? '✅' : `❌ (jawaban benar: **${q.options[res.correctIdx]}**)`;
  const headline = `**<@${interaction.user.id}>** milih **${String(q.options[pick]).slice(0, 40)}** — ${benar}`;

  if (res.over) {
    game.over = true;
    const winnerId = quiz.quizWinner(st);
    games.rewardEnd(game, winnerId ? [winnerId] : []);
    games.clearGame(interaction.channel.id);
    return interaction.update({ embeds: [quizEmbed(game, '')], components: [] });
  }

  // giliran sinkron sama soal baru
  game.turn = st.players.indexOf(quiz.quizPlayerAt(st, st.idx));
  games.setGame(interaction.channel.id, game);
  return interaction.update({ embeds: [quizEmbed(game, headline)], components: quizRows(game) });
}

module.exports = { tttCmd, connect4Cmd, tebakCmd, quizCmd, handleGameButton, handleQuizButton };
