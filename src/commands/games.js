/**
 * jeeval • Slash commands Games: /ttt, /connect4, /tebakkata, /quiz
 * 4 game duel berdua — tombol interaktif + polish premium:
 *  - Board unicode (TTT grid, C4 kolom, kata monospace)
 *  - Highlight kemenangan (sel menang dibedain)
 *  - Rematch button: gaskeun ulang di channel sama
 *  - Tebak kata: input huruf lewat select menu dinamis (hanya huruf sisa —
 *    selalu ≤ 25 opsi, aman dari limit Discord; tombol 26 huruf gak mungkin)
 */
const { SlashCommandBuilder, EmbedBuilder, ActionRowBuilder, ButtonBuilder, ButtonStyle, StringSelectMenuBuilder } = require('discord.js');
const games = require('../games');
const config = require('../config');

const GAME_COLOR = 0x10b981; // hijau game
const WIN_COLOR = 0xf59e0b;  // emas kemenangan
const DRAW_COLOR = 0x8b949e; // abu seri

const SYM = { ttt: ['❌', '⭕'], c4: ['🔴', '🟡'], tebak: ['🅰️', '🅱️'], quiz: ['🧠', '🧠'] };
const symOf = (game, idx) => SYM[game.type][idx];

// ── Rendering papan ─────────────────────────────────────────────

/** Label tombol TTT per sel (sel menang = dibedain via style) */
function tttLabel(board, i) {
  return board[i] === 'X' ? '❌' : board[i] === 'O' ? '⭕' : '➕';
}

/** Papan TTT → 3 ActionRow x 3 tombol. Sel menang (winLine) dibedain. */
function tttRows(game, winLine) {
  const rows = [];
  for (let r = 0; r < 3; r++) {
    rows.push(new ActionRowBuilder().addComponents(
      ...[0, 1, 2].map((c) => {
        const i = r * 3 + c;
        const taken = game.state.board[i];
        const isWin = winLine?.includes(i);
        return new ButtonBuilder()
          .setCustomId(`jeeval:ttt:${game.gameId}:${i}`)
          .setLabel(tttLabel(game.state.board, i))
          .setStyle(isWin ? ButtonStyle.Success : taken ? ButtonStyle.Secondary : ButtonStyle.Primary)
          .setDisabled(!!taken || game.over);
      })
    ));
  }
  return rows;
}

/** Papan C4 → text grid 7x6 (⚫ kosong 🔴 merah 🟡 kuning, chip menang = 💥) */
function c4BoardText(game, winCells) {
  const g = game.state.grid;
  const win = new Set((winCells || []).map(([c, r]) => `${c},${r}`));
  let text = '';
  for (let r = games.c4Rows - 1; r >= 0; r--) {
    let line = '';
    for (let c = 0; c < games.c4Cols; c++) {
      const s = g[c][r];
      if (win.has(`${c},${r}`)) line += '💥';
      else line += s === 'R' ? '🔴' : s === 'Y' ? '🟡' : '⚫';
    }
    text += line + '\n';
  }
  // nomor kolom biar gampang dibaca
  text += ['1️⃣', '2️⃣', '3️⃣', '4️⃣', '5️⃣', '6️⃣', '7️⃣'].join('');
  return text;
}

function c4Rows(game) {
  // 7 kolom > 5 tombol per baris (limit Discord) → pecah 2 baris: kolom 1-4 & 5-7
  const mkBtn = (c) => new ButtonBuilder()
    .setCustomId(`jeeval:c4:${game.gameId}:${c}`)
    .setLabel(String(c + 1))
    .setStyle(ButtonStyle.Primary)
    .setDisabled(game.over || game.state.grid[c].length >= games.c4Rows);
  const first = [0, 1, 2, 3].map(mkBtn);
  const second = [4, 5, 6].map(mkBtn);
  return [
    new ActionRowBuilder().addComponents(...first),
    new ActionRowBuilder().addComponents(...second)
  ];
}

/** Embed game generik + tombol giliran */
function gameEmbed(game, title, extra, color) {
  const [a, b] = game.players;
  const turnMention = game.over ? null : `<@${game.players[game.turn]}>`;
  const embed = new EmbedBuilder()
    .setColor(color || GAME_COLOR)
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

/** Baris tombol Batal/Menyerah — nempel di game AKTIF (bukan yang udah over) */
function cancelRow(game) {
  return new ActionRowBuilder().addComponents(
    new ButtonBuilder()
      .setCustomId(`jeeval:batal:${game.gameId}`)
      .setLabel(game.moveCount ? '🏳️ Menyerah' : '❌ Batalin Game')
      .setStyle(ButtonStyle.Danger)
  );
}

/** Baris tombol rematch (muncul pas game over) */
function rematchRow(game) {
  return new ActionRowBuilder().addComponents(
    new ButtonBuilder()
      .setCustomId(`jeeval:rematch:${game.gameId}`)
      .setLabel('🔁 Rematch')
      .setStyle(ButtonStyle.Success),
    new ButtonBuilder()
      .setCustomId(`jeeval:rematch:${game.gameId}:no`)
      .setLabel('🗑️ Tutup')
      .setStyle(ButtonStyle.Secondary)
  );
}

/** Nempel tombol batal ke daftar baris game aktif */
function withCancel(rows, game) {
  return [...rows, cancelRow(game)];
}

// ═════════════════════════════════════════════════════════════════
// /ttt — TicTacToe klasik
// ═════════════════════════════════════════════════════════════════
const tttCmd = {
  data: new SlashCommandBuilder()
    .setName('ttt')
    .setDescription('Duel TicTacToe 3x3 berdua ⭕')
    .addUserOption((o) => o.setName('lawan').setDescription('Lawan lo').setRequired(true))
    .setDMPermission(false),
  async execute(interaction) {
    return startGame(interaction, 'ttt', 'TicTacToe', 'Pilih sel — bikin **3 sejajar** (baris/kolom/diagonal) buat menang.');
  }
};

// ═════════════════════════════════════════════════════════════════
// /connect4 — Connect Four
// ═════════════════════════════════════════════════════════════════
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

// ═════════════════════════════════════════════════════════════════
// /tebakkata — battle tebak kata bergiliran
// ═════════════════════════════════════════════════════════════════
const tebakCmd = {
  data: new SlashCommandBuilder()
    .setName('tebakkata')
    .setDescription('Duel Tebak Kata — tebak huruf, lawan nyawa! 🔤')
    .addUserOption((o) => o.setName('lawan').setDescription('Lawan lo').setRequired(true))
    .setDMPermission(false),
  async execute(interaction) {
    return startGame(interaction, 'tebak', 'Tebak Kata', 'Tebak hurufnya bergiliran lewat menu di bawah — salah = nyawa berkurang. Nyawa abis duluan = kalah!');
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
  if (existing && !existing.over && !games.isStale(existing)) {
    // slot masih kepake game AKTIF — kasih tau sisa detik (maks 5 menit, gak 15 lagi)
    const sisa = games.staleInSec(existing);
    return interaction.reply({ embeds: [{ color: 0xf59e0b, description: `⚠️ Masih ada game lagi di channel ini bestie — selesaiin dulu, pencet tombol **🏳️ Menyerah**-nya, atau tunggu **${sisa} detik** biar slot kebebas otomatis.` }], ephemeral: true });
  }
  // game lama gagal jalan / ditinggal / udah over → bersihin slot biar langsung bisa mulai baru
  if (existing) games.clearGame(interaction.channel.id);

  const game = games.newGame(interaction.channel.id, type, interaction.user.id, opponent.id);
  game.guildId = interaction.guild.id; // buat XP reward
  games.setGame(interaction.channel.id, game);

  const embed = gameEmbed(game, title, desc + '\n');
  let components;
  if (type === 'ttt') components = withCancel(tttRows(game), game);
  else if (type === 'c4') {
    embed.setDescription(desc + `\n${c4BoardText(game)}\n<@${game.players[0]}> 🔴 **VS** 🟡 <@${game.players[1]}>` + (game.over ? '' : `\n\n🎯 Giliran: **<@${game.players[game.turn]}>**`));
    components = withCancel(c4Rows(game), game);
  } else {
    components = [...tebakSelect(game), cancelRow(game)]; // tebakSelect balikin 2 row — flatten!
    embed.setDescription(
      desc + `\n\n📜 Kata: **${games.tebakDisplay(game.state)}**\n💡 Hint: *${game.state.hint}*\n` +
      `<@${game.players[0]}> VS <@${game.players[1]}>` +
      (game.over ? '' : `\n\n🎯 Giliran: **<@${game.players[game.turn]}>** — pilih huruf di menu bawah`)
    );
  }
  await interaction.reply({ embeds: [embed], components });
}

/**
 * Select menu huruf tebak kata — CUMA huruf yang belum pernah ditebak
 * (revealed + misses). Awal 26 opsi → tapi max 25! Maka: huruf yang udah
 * diketahui GAK ada di kata di-skip dari opsi? Gak bisa — belum ditebak
 * belum tahu. Solusi 25: gabung I/J? No — solusi bersih: 26 tetap muat
 * karena Discord limit Select = 25... jadi: tampilkan 25 huruf + opsi
 * "huruf lainnya" gak mungkin.
 * → Kompromi elegan: menu dibagi 2 page otomatis kalau > 25? Ribet.
 * → SOLUSI FINAL: hanya VOKAL + KONSONAN UMUM (20 huruf paling sering
 *    di bahasa Indonesia) → sisa huruf langka diabaikan dari menu,
 *    tebakan tetap bisa via typed command? Tambahan ribet.
 * → AMAN & SIMPEL: tampilkan semua 26 — cek real limit Discord:
 *    StringSelectMenu = 25 options MAX. 26 gak muat.
 * Praktisnya: A-Z dibagi 2 menu (A-M, N-Z) dalam 2 baris? Bisa!
 */
function tebakSelect(game) {
  const state = game.state;
  const used = new Set([...state.revealed, ...state.misses]);
  // dua menu: A-M (13) dan N-Z (13) — masing-masing ≤ 25 opsi, total 2 baris
  const mk = (label, letters) => new StringSelectMenuBuilder()
    .setCustomId(`jeeval:tebak:${game.gameId}:${label}`)
    .setPlaceholder(`🔤 Pilih huruf ${label}...`)
    .setMinValues(1).setMaxValues(1)
    .addOptions(...letters
      .filter((ch) => !used.has(ch))
      .map((ch) => ({ label: `Huruf ${ch.toUpperCase()}`, value: ch }))
    )
    .setDisabled(game.over || letters.every((ch) => used.has(ch)));
  return [
    new ActionRowBuilder().addComponents(mk('A-M', 'abcdefghijklm'.split(''))),
    new ActionRowBuilder().addComponents(mk('N-Z', 'nopqrstuvwxyz'.split('')))
  ];
}

// dipake sama interactionCreate pas tombol game diklik — didefinisikan di sini biar
// semua logic game nangkring di satu modul
async function handleGameButton(interaction) {
  const [, type, gameId, cell] = interaction.customId.split(':');
  const game = games.getGame(interaction.channel.id);
  if (!game || game.gameId !== gameId) {
    return interaction.reply({ content: 'Game ini udah selesai/kedaluwarsa bestie 🔒', ephemeral: true });
  }
  // game over dicek DULU — slot-nya dipertahanin biar tombol 🔁 Rematch tetep nyambung
  if (game.over) {
    return interaction.reply({ content: 'Game udah beres bestie ✅ — pencet 🔁 Rematch kalau mau main lagi!', ephemeral: true });
  }
  if (games.isExpired(game) || games.isStale(game)) {
    games.clearGame(interaction.channel.id);
    return interaction.reply({ content: 'Game udah kedaluwarsa/ditinggal bestie ⏰ — slot kebebas, mulai game baru kapan aja!', ephemeral: true });
  }
  const playerIdx = game.players.indexOf(interaction.user.id);
  if (playerIdx === -1) {
    return interaction.reply({ content: 'Lo bukan pemain game ini bestie 🙅', ephemeral: true });
  }
  if (playerIdx !== game.turn) {
    return interaction.reply({ content: 'Bukan giliran lo bestie — sabar ya ⏳', ephemeral: true });
  }

  if (type === 'ttt') {
    const i = Number(cell);
    if (game.state.board[i]) return interaction.reply({ content: 'Sel udah diisi bestie ⛔', ephemeral: true });
    game.state.board[i] = playerIdx === 0 ? 'X' : 'O';
    const res = games.tttCheck(game.state.board);
    if (res?.winner) {
      game.over = true;
      const winnerId = game.players[playerIdx];
      games.rewardEnd(game, [winnerId]);
      const embed = gameEmbed({ ...game, over: true }, 'TicTacToe — SELESAI',
        `🏆 **<@${winnerId}> MENANG!** +${games.XP_WIN} XP\n${boardTextTTT(game, res.line)}\n`, WIN_COLOR);
      const rows = tttRows({ ...game, over: true }, res.line);
      rows.push(rematchRow(game));
      games.setGame(interaction.channel.id, game); // persist over (biar gak di-replay)
      return interaction.update({ embeds: [embed], components: rows });
    }
    if (res?.draw) {
      game.over = true;
      games.rewardEnd(game, []);
      const embed = gameEmbed({ ...game, over: true }, 'TicTacToe — SERI',
        `🤝 Seri! Dua-duanya dapet +${games.XP_DRAW} XP\n${boardTextTTT(game)}\n`, DRAW_COLOR);
      const rows = tttRows({ ...game, over: true });
      rows.push(rematchRow(game));
      games.setGame(interaction.channel.id, game);
      return interaction.update({ embeds: [embed], components: rows });
    }
    games.nextTurn(game);
    games.setGame(interaction.channel.id, game);
    return interaction.update({ embeds: [gameEmbed(game, 'TicTacToe', boardTextTTT(game) + '\n')], components: withCancel(tttRows(game), game) });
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
      games.rewardEnd(game, [winnerId]);
      const embed = gameEmbed({ ...game, over: true }, 'Connect 4 — SELESAI',
        `🏆 **<@${winnerId}> MENANG!** +${games.XP_WIN} XP\n${c4BoardText(game, win.cells)}\n`, WIN_COLOR);
      const rows = c4Rows({ ...game, over: true });
      rows.push(rematchRow(game));
      games.setGame(interaction.channel.id, game);
      return interaction.update({ embeds: [embed], components: rows });
    }
    if (games.c4Full(game.state.grid)) {
      game.over = true;
      games.rewardEnd(game, []);
      const embed = gameEmbed({ ...game, over: true }, 'Connect 4 — SERI',
        `🤝 Seri! Dua-duanya dapet +${games.XP_DRAW} XP\n${c4BoardText(game)}\n`, DRAW_COLOR);
      const rows = c4Rows({ ...game, over: true });
      rows.push(rematchRow(game));
      games.setGame(interaction.channel.id, game);
      return interaction.update({ embeds: [embed], components: rows });
    }
    games.nextTurn(game);
    games.setGame(interaction.channel.id, game);
    const embed = gameEmbed(game, 'Connect 4', '')
      .setDescription(`Jatuhkan chip di kolom — **4 sejajar** = menang.\n${c4BoardText(game)}\n<@${game.players[0]}> 🔴 **VS** 🟡 <@${game.players[1]}>\n\n🎯 Giliran: **<@${game.players[game.turn]}>**`);
    return interaction.update({ embeds: [embed], components: withCancel(c4Rows(game), game) });
  }

  if (type === 'tebak') {
    const res = games.tebakGuess(game.state, interaction.user.id, cell);
    if (res.invalid) return interaction.reply({ content: 'Tebakan huruf a-z aja bestie 🔤', ephemeral: true });
    if (res.repeated) return interaction.reply({ content: 'Huruf itu udah pernah ditebak bestie 👀', ephemeral: true });

    if (res.hit) {
      if (res.solved) {
        game.over = true;
        const winnerId = interaction.user.id;
        games.rewardEnd(game, [winnerId]);
        const embed = tebakEmbed({ ...game, over: true }, `🏆 **<@${winnerId}> MENANG!** Kata: **${game.state.word.toUpperCase()}** +${games.XP_WIN} XP`, WIN_COLOR);
        const rows = tebakSelect({ ...game, over: true });
        rows.push(rematchRow(game));
        games.setGame(interaction.channel.id, game);
        return interaction.update({ embeds: [embed], components: rows });
      }
      games.nextTurn(game);
      games.setGame(interaction.channel.id, game);
      return interaction.update({ embeds: [tebakEmbed(game, `✅ **${cell.toUpperCase()}** ada di kata!`)], components: withCancel(tebakSelect(game), game) });
    }
    const lives = game.state.lives[interaction.user.id];
    if (res.eliminated) {
      game.over = true;
      const loserIdx = game.players.indexOf(interaction.user.id);
      const winnerId = game.players[loserIdx === 0 ? 1 : 0];
      games.rewardEnd(game, [winnerId]);
      const embed = tebakEmbed({ ...game, over: true }, `💀 Nyawa <@${interaction.user.id}> abis — **<@${winnerId}> MENANG!** Kata: **${game.state.word.toUpperCase()}** +${games.XP_WIN} XP`, WIN_COLOR);
      const rows = tebakSelect({ ...game, over: true });
      rows.push(rematchRow(game));
      games.setGame(interaction.channel.id, game);
      return interaction.update({ embeds: [embed], components: rows });
    }
    games.nextTurn(game);
    games.setGame(interaction.channel.id, game);
    return interaction.update({ embeds: [tebakEmbed(game, `❌ **${cell.toUpperCase()}** nggak ada! Nyawa <@${interaction.user.id}> sisa **${lives}**.`)], components: withCancel(tebakSelect(game), game) });
  }
}

/** Handler select menu tebak kata (A-M / N-Z) */
async function handleTebakSelect(interaction) {
  const [, , gameId] = interaction.customId.split(':');
  const letter = interaction.values?.[0];
  if (!letter) return interaction.deferUpdate();
  // pakai jalur yang sama dengan tombol — cukup panggil handler umum
  const fakeCustomId = `jeeval:tebak:${gameId}:${letter}`;
  const original = interaction.customId;
  Object.defineProperty(interaction, 'customId', { value: fakeCustomId, writable: true, configurable: true });
  try {
    await handleGameButton(interaction);
  } finally {
    Object.defineProperty(interaction, 'customId', { value: original, writable: true, configurable: true });
  }
}

function tebakEmbed(game, headline, color) {
  const livesInfo = game.players.map((p) => {
    const n = Math.max(0, game.state.lives[p] ?? games.tebakLives);
    return `<@${p}> ${'❤️'.repeat(n)}${'🖤'.repeat(games.tebakLives - n)}`;
  }).join(' ⚔️ ');
  const missed = game.state.misses?.length ? `\n🕳️ Meleset: ${game.state.misses.map((m) => `\`${m.toUpperCase()}\``).join(' ')}` : '';
  return new EmbedBuilder()
    .setColor(color || GAME_COLOR)
    .setTitle('🎮 Tebak Kata')
    .setDescription(
      `${headline}\n\n📜 Kata: **${games.tebakDisplay(game.state)}**\n💡 Hint: *${game.state.hint}*\n${livesInfo}${missed}` +
      (game.over ? '' : `\n\n🎯 Giliran: **<@${game.players[game.turn]}>**`)
    )
    .setFooter({ text: `jeeval v${config.BOT_VERSION} • Game Zone • salah tebak = nyawa berkurang` })
    .setTimestamp();
}

/** Board text TTT — sel menang dibold pakai 🏆 */
function boardTextTTT(game, winLine) {
  const b = game.state.board;
  const win = new Set(winLine || []);
  return [0, 1, 2].map((r) => [0, 1, 2].map((c) => {
    const i = r * 3 + c;
    const sym = b[i] === 'X' ? '❌' : b[i] === 'O' ? '⭕' : '➕';
    return win.has(i) ? `【${sym}】` : sym;
  }).join('')).join('\n');
}

// ═════════════════════════════════════════════════════════════════
// /quiz — Duel Quiz (umum / matematika / english A1-A2 / campur)
// ═════════════════════════════════════════════════════════════════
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
    if (existing && !existing.over && !games.isStale(existing)) {
      const sisa = games.staleInSec(existing);
      return interaction.reply({ embeds: [{ color: 0xf59e0b, description: `⚠️ Masih ada game lagi di channel ini bestie — selesaiin dulu, pencet **🏳️ Menyerah**-nya, atau tunggu **${sisa} detik**.` }], ephemeral: true });
    }
    if (existing) games.clearGame(interaction.channel.id);

    const cat = interaction.options.getString('kategori') || 'campur';
    const players = [interaction.user.id, opponent.id];
    const firstTurn = Math.random() < 0.5 ? 0 : 1; // giliran random biar adil
    const qState = quiz.quizNew(players, cat, firstTurn);

    const game = {
      gameId: require('crypto').randomUUID().slice(0, 8),
      type: 'quiz',
      state: qState,
      players,
      turn: firstTurn,
      guildId: interaction.guild.id,
      startedAt: Date.now(),
      updatedAt: Date.now(),
      moveCount: 0, // konsisten sama newGame — deteksi game gagal jalan
      over: false
    };
    games.setGame(interaction.channel.id, game);

    await interaction.reply({ embeds: [quizEmbed(game, 'Duel dimulai! 🧠')], components: withCancel(quizRows(game), game) });
  }
};

/** Embed soal quiz aktif / hasil final */
function quizEmbed(game, headline, color) {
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
      ? `🏆 **<@${winnerId}> MENANG ${Math.max(sa, sb)}–${Math.min(sa, sb)}!** +${games.XP_WIN} XP`
      : `🤝 Seri ${sa}–${sb}! Dua-duanya +${games.XP_DRAW} XP`;
    return new EmbedBuilder()
      .setColor(color || (winnerId ? WIN_COLOR : DRAW_COLOR))
      .setTitle(title)
      .setDescription(`${verdict}\n${scoreLine}\n\nKategori: ${catLabel}`)
      .setFooter({ text: `jeeval v${config.BOT_VERSION} • Game Zone • Duel Quiz` })
      .setTimestamp();
  }

  const nomor = st.idx + 1;
  const total = st.questions.length;
  const pemain = quiz.quizPlayerAt(st, st.idx);
  const progress = '▰'.repeat(Math.min(10, Math.ceil((st.idx / total) * 10))) + '▱'.repeat(10 - Math.min(10, Math.ceil((st.idx / total) * 10)));
  return new EmbedBuilder()
    .setColor(GAME_COLOR)
    .setTitle(`🧠 Duel Quiz — ${catLabel}`)
    .setDescription(
      `${headline}\n\n**Soal ${nomor}/${total}${st.suddenDeath ? ' ⚡ SUDDEN DEATH' : ''}** ${progress}\n` +
      `❓ ${q.q}\n\n` +
      `${scoreLine}\n\n🎯 Dijawab: **<@${pemain}>**`
    )
    .setFooter({ text: `jeeval v${config.BOT_VERSION} • Game Zone • jawab pake tombol di bawah` })
    .setTimestamp();
}

/** 4 tombol pilihan jawaban (A/B/C/D) */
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
  // game over dicek DULU — slot-nya dipertahanin biar tombol 🔁 Rematch tetep nyambung
  if (game.over) {
    return interaction.reply({ content: 'Quiz udah beres bestie ✅ — pencet 🔁 Rematch kalau mau main lagi!', ephemeral: true });
  }
  if (games.isExpired(game) || games.isStale(game)) {
    games.clearGame(interaction.channel.id);
    return interaction.reply({ content: 'Quiz udah kedaluwarsa/ditinggal bestie ⏰ — slot kebebas, mulai game baru kapan aja!', ephemeral: true });
  }
  const st = game.state;
  const pemain = quiz.quizPlayerAt(st, st.idx);
  if (interaction.user.id !== pemain) {
    return interaction.reply({ content: 'Bukan giliran lo bestie — sabar ya ⏳', ephemeral: true });
  }

  const pick = Number(choice);
  const q = quiz.quizCurrent(st);
  const res = quiz.quizAnswer(st, pick);
  game.updatedAt = Date.now();
  game.moveCount = (game.moveCount || 0) + 1; // soal kejawab = langkah jalan (deteksi game gagal jalan)

  const benar = res.correct ? '✅ **BENAR!**' : `❌ **SALAH** — jawaban: **${q.options[res.correctIdx]}**`;
  const headline = `**<@${interaction.user.id}>** milih **${String(q.options[pick]).slice(0, 40)}** — ${benar}`;

  if (res.over) {
    game.over = true;
    const winnerId = quiz.quizWinner(st);
    quiz.quizReward(game, winnerId); // XP sekali saja (guarded)
    games.clearGame(interaction.channel.id);
    return interaction.update({ embeds: [quizEmbed(game, '')], components: [rematchRow(game)] });
  }

  game.turn = st.players.indexOf(quiz.quizPlayerAt(st, st.idx));
  games.setGame(interaction.channel.id, game);
  return interaction.update({ embeds: [quizEmbed(game, headline)], components: withCancel(quizRows(game), game) });
}

/** Handler tombol rematch — gaskeun ulang game yang sama di channel sama */
async function handleRematchButton(interaction) {
  const [, , gameId, action] = interaction.customId.split(':');
  const game = games.getGame(interaction.channel.id);
  // game over ATAU udah kehapus → boleh rematch asal masih ada pemainnya di context
  if (action === 'no') {
    // tutup: disable semua tombol
    return interaction.update({ components: [] });
  }
  if (!game || game.gameId !== gameId || !game.over) {
    return interaction.reply({ content: 'Game udah keganti/kehapus bestie 🔒 — mulai ulang pake slash command ya.', ephemeral: true });
  }
  // cek pengklik harus salah satu pemain
  if (!game.players.includes(interaction.user.id)) {
    return interaction.reply({ content: 'Rematch cuma buat pemainnya bestie 🙅', ephemeral: true });
  }
  // duel baru: type sama, pemain TETAP urutan sama (yang kalah mulai duluan)
  const type = game.type;
  const players = [...game.players];
  const newG = games.newGame(interaction.channel.id, type, players[0], players[1]);
  newG.guildId = game.guildId;
  newG.players = players; // pastiin persis
  if (type === 'quiz') {
    // quiz perlu state khusus
    const firstTurn = Math.random() < 0.5 ? 0 : 1;
    newG.state = quiz.quizNew(players, game.state.cat, firstTurn);
    newG.turn = firstTurn;
    newG.type = 'quiz';
  }
  games.setGame(interaction.channel.id, newG);

  const titleMap = { ttt: 'TicTacToe', c4: 'Connect 4', tebak: 'Tebak Kata', quiz: 'Duel Quiz' };
  const descMap = {
    ttt: 'Pilih sel — bikin **3 sejajar** (baris/kolom/diagonal) buat menang.',
    c4: 'Jatuhkan chip di kolom — **4 sejajar** (manapun arahnya) = menang.',
    tebak: 'Tebak hurufnya bergiliran lewat menu di bawah — salah = nyawa berkurang.',
    quiz: `${CAT_LABEL[game.state.cat] || 'Campur'} — jawab pake tombol, skor ditunggangi ⚡`
  };
  const embed = gameEmbed(newG, `${titleMap[type]} — REMATCH! 🔁`, descMap[type] + '\n', WIN_COLOR);
  let components;
  if (type === 'ttt') components = tttRows(newG);
  else if (type === 'c4') {
    embed.setDescription(descMap[type] + `\n${c4BoardText(newG)}\n<@${newG.players[0]}> 🔴 **VS** 🟡 <@${newG.players[1]}>\n\n🎯 Giliran: **<@${newG.players[newG.turn]}>**`);
    components = c4Rows(newG);
  } else if (type === 'tebak') {
    embed.setDescription(
      descMap[type] + `\n\n📜 Kata: **${games.tebakDisplay(newG.state)}**\n💡 Hint: *${newG.state.hint}*\n` +
      `<@${newG.players[0]}> VS <@${newG.players[1]}>\n\n🎯 Giliran: **<@${newG.players[newG.turn]}>** — pilih huruf di menu bawah`
    );
    components = tebakSelect(newG);
  } else {
    components = quizRows(newG);
    embed.setDescription(`Duel dimulai! 🧠\n\n🎯 Dijawab: **<@${quiz.quizPlayerAt(newG.state, 0)}**`);
  }
  return interaction.update({ embeds: [embed], components });
}

/** Handler tombol batal/menyerah — pemain aja yang boleh (bukan giliran juga boleh) */
async function handleCancelButton(interaction) {
  const [, , gameId] = interaction.customId.split(':');
  const game = games.getGame(interaction.channel.id);
  if (!game || game.gameId !== gameId || game.over) {
    return interaction.reply({ content: 'Game ini udah beres/gak nyambung bestie 🔒', ephemeral: true });
  }
  if (!game.players.includes(interaction.user.id)) {
    return interaction.reply({ content: 'Batal cuma bisa dipencet pemainnya bestie 🙅', ephemeral: true });
  }

  const quitter = interaction.user.id;
  // game belum ada langkah → batalin DONGKRak, gak ada yang menang/kalah (gak ada XP)
  if (!game.moveCount) {
    game.over = true;
    games.clearGame(interaction.channel.id);
    const embed = new EmbedBuilder()
      .setColor(DRAW_COLOR)
      .setTitle('🎮 Game Dibatalin')
      .setDescription(`❌ **<@${quitter}>** batalin game-nya sebelum mulai.\nSlot channel udah kebebas — gaskeun mulai game baru kapan aja! 🚀`)
      .setFooter({ text: `jeeval v${config.BOT_VERSION} • Game Zone` })
      .setTimestamp();
    return interaction.update({ embeds: [embed], components: [rematchRow(game)] });
  }
  // udah ada langkah → MENYERAH: lawan dinyatakan menang (dapet XP)
  game.over = true;
  const winnerId = game.players[game.players.indexOf(quitter) === 0 ? 1 : 0];
  games.rewardEnd(game, [winnerId]);
  games.clearGame(interaction.channel.id);
  const titleMap = { ttt: 'TicTacToe', c4: 'Connect 4', tebak: 'Tebak Kata', quiz: 'Duel Quiz' };
  let extra = '';
  if (game.type === 'tebak') extra = `\n📜 Katanya: **${game.state.word.toUpperCase()}**`;
  const embed = new EmbedBuilder()
    .setColor(WIN_COLOR)
    .setTitle(`🏳️ ${titleMap[game.type]} — Menyerah`)
    .setDescription(`**<@${quitter}>** nyerah — **<@${winnerId}>** MENANG karena lawannya angkat bendera putih! 🏆 +${games.XP_WIN} XP${extra}\n\nSlot channel kebebas — rematch gaskeun?`)
    .setFooter({ text: `jeeval v${config.BOT_VERSION} • Game Zone` })
    .setTimestamp();
  return interaction.update({ embeds: [embed], components: [rematchRow(game)] });
}

module.exports = {
  tttCmd, connect4Cmd, tebakCmd, quizCmd,
  handleGameButton, handleQuizButton, handleTebakSelect, handleRematchButton, handleCancelButton
};
