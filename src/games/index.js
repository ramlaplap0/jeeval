/**
 * jeeval • Game engine — 3 game duel berdua (100% interaktif, tombol Discord)
 * Logika murni dipisah dari UI Discord biar gampang dites.
 *  1. TicTacToe (3x3)  — /ttt @lawan
 *  2. Connect 4 (7x6)  — /connect4 @lawan
 *  3. Tebak Kata       — /tebakkata (battle tebak kata bergiliran, hint tiap giliran)
 * Pemenang dapet bonus XP leveling biar seru dikejar.
 */
const { randomUUID } = require('crypto');
const leveling = require('../leveling');
const { readJSON, writeJSON } = require('../store');

const XP_WIN = 50;   // bonus XP pemenang
const XP_DRAW = 15;  // bonus XP dua-duanya kalau seri
const GAME_TTL_MS = 15 * 60 * 1000; // game kedaluwarsa setelah 15 menit idle

const GAMES_FILE = 'games.json'; // { gameId: {...state} } — persist biar gak hilang pas restart

// ══════════════════════════════════════════════════════════════
// 1. TIC TAC TOE — papan 3x3, index 0..8 (kiri-atas → kanan-bawah)
// ══════════════════════════════════════════════════════════════
const TTT_LINES = [
  [0, 1, 2], [3, 4, 5], [6, 7, 8], // baris
  [0, 3, 6], [1, 4, 7], [2, 5, 8], // kolom
  [0, 4, 8], [2, 4, 6]              // diagonal
];

/** Cek papan TTT: return {winner: 'X'|'O', line: [a,b,c]} atau {draw: true} atau null */
function tttCheck(board) {
  for (const line of TTT_LINES) {
    const [a, b, c] = line;
    if (board[a] && board[a] === board[b] && board[a] === board[c]) {
      return { winner: board[a], line };
    }
  }
  if (board.every(Boolean)) return { draw: true };
  return null;
}

// ══════════════════════════════════════════════════════════════
// 2. CONNECT 4 — papan 7 kolom x 6 baris, kolom 0..6 dijatuhkan
// ══════════════════════════════════════════════════════════════
const C4_COLS = 7, C4_ROWS = 6;

/** C4 grid: array kolom → array chip dari bawah ke atas */
function c4NewGrid() {
  return Array.from({ length: C4_COLS }, () => []);
}

/** Jatuhkan chip di kolom (0-6). return {ok, row} atau {ok: false} kalau penuh. */
function c4Drop(grid, col, sym) {
  if (col < 0 || col >= C4_COLS || grid[col].length >= C4_ROWS) return { ok: false };
  grid[col].push(sym);
  return { ok: true, row: grid[col].length - 1 };
}

/** Cek pemenang C4 setelah drop di (col, row). return {winner, cells} atau null */
function c4Check(grid, col, row) {
  const sym = grid[col][row];
  if (!sym) return null;
  const DIRS = [
    [[0, 1], [0, -1]],   // vertikal
    [[1, 0], [-1, 0]],   // horizontal
    [[1, 1], [-1, -1]],   // diagonal /
    [[1, -1], [-1, 1]]    // diagonal \
  ];
  for (const [[dc1, dr1], [dc2, dr2]] of DIRS) {
    const cells = [[col, row]];
    for (const [dc, dr] of [[dc1, dr1], [dc2, dr2]]) {
      let c = col + dc, r = row + dr;
      while (c >= 0 && c < C4_COLS && r >= 0 && r < C4_ROWS && grid[c][r] === sym) {
        cells.push([c, r]);
        c += dc; r += dr;
      }
    }
    if (cells.length >= 4) return { winner: sym, cells };
  }
  return null;
}

/** Papan C4 penuh semua? */
function c4Full(grid) {
  return grid.every((colStack) => colStack.length >= C4_ROWS);
}

// ══════════════════════════════════════════════════════════════
// 3. TEBAK KATA — battle 2 pemain: tebak kata rahasia bergiliran
//    Tiap giliran pemain nemu 1 huruf yang dibuka (hint makin terbuka).
//    Yang keburu lengkap → nggak ada yang menang kalau semua huruf kebuka
//    tanpa ada yang berani nebak? Solusi: tiap pemain punya "nyawa"
//    dan tebakan huruf salah ngurangin nyawa → lawan yang menang.
// ══════════════════════════════════════════════════════════════

/** Bank kata buat duel — umum, seru ditebak, 5-8 huruf, kategori campur */
const WORD_BANK = [
  { word: 'kopi', hint: 'Minuman kesukaan begadang' },
  { word: 'musik', hint: 'Dengerin ini tiap hari' },
  { word: 'gitar', hint: 'Dipetik, bukan dipukul' },
  { word: 'semangat', hint: 'Diberikan saat down' },
  { word: 'malam', hint: 'Lawan dari pagi' },
  { word: 'keyboard', hint: 'Ketikan lo pake ini' },
  { word: 'santuy', hint: 'Mode chill jeeval' },
  { word: 'gelas', hint: 'Wadah minum' },
  { word: 'kamera', hint: 'Bikin kenangan jadi gambar' },
  { word: 'pelangi', hint: 'Muncul habis hujan' },
  { word: 'kucing', hint: 'Hewan paling internet' },
  { word: 'sepatu', hint: 'Dipakai di kaki' },
  { word: 'hujan', hint: 'Turun dari langit' },
  { word: 'bulan', hint: 'Nongol di malam hari' },
  { word: 'rocket', hint: 'Terbang ke luar angkasa' },
  { word: 'server', hint: 'Tempat bot bermukim' },
  { word: 'lampu', hint: 'Nyalain pas gelap' },
  { word: 'burung', hint: 'Hewan yang terbang' },
  { word: 'jendela', hint: 'Buka ini liat luar' },
  { word: 'mobil', hint: 'Punya empat roda' },
  { word: 'escream', hint: 'Dingin manis favorit' },
  { word: 'kacamata', hint: 'Bantu mata minus' },
  { word: 'gorengan', hint: 'Cemilan asin bangka' },
  { word: 'gulali', hint: 'Manis manjulur' },
  { word: 'coklat', hint: 'Manis paling dicari' },
  { word: 'selimut', hint: 'Pemanis tidur dingin' },
  { word: 'kopi susu', hint: 'Kombinasi dua dunia' },
  { word: 'nasi goreng', hint: 'Sarapan Indonesia' },
  { word: 'roti bakar', hint: 'Cemilan tost malam' },
  { word: 'makan', hint: 'Kegiatan 3x sehari' }
];

const TEBAK_LIVES = 3; // nyawa tiap pemain — tebakan huruf salah ngurangin nyawa
const TEBAK_PENALTY = 1;

/** Ambil kata random + siapkan state */
function tebakNew() {
  const entry = WORD_BANK[Math.floor(Math.random() * WORD_BANK.length)];
  const letters = [...new Set(entry.word.replace(/ /g, ''))]; // huruf unik (spasi gak dihitung)
  return {
    word: entry.word,
    hint: entry.hint,
    revealed: new Set(), // huruf yang udah kebuka
    lives: {}             // userId → sisa nyawa
  };
}

/** Proses tebakan huruf. return {hit, solved, wrong, eliminated, display} */
function tebakGuess(state, userId, letter) {
  const clean = String(letter || '').toLowerCase().slice(0, 1);
  if (!/^[a-z]$/.test(clean)) return { invalid: true };
  if (state.revealed.has(clean)) return { repeated: true };

  const has = state.word.toLowerCase().includes(clean);
  if (has) {
    state.revealed.add(clean);
    const solved = [...state.word.replace(/ /g, '')].every((ch) => state.revealed.has(ch));
    return { hit: true, solved, display: tebakDisplay(state) };
  }
  // salah → nyawa berkurang; habis → gugur
  state.lives[userId] = (state.lives[userId] ?? TEBAK_LIVES) - TEBAK_PENALTY;
  const eliminated = state.lives[userId] <= 0;
  return { hit: false, eliminated, display: tebakDisplay(state) };
}

/** Tampilan kata: huruf kebuka atau garis */
function tebakDisplay(state) {
  return [...state.word].map((ch) => {
    if (ch === ' ') return '  ';
    return state.revealed.has(ch.toLowerCase()) ? ch.toUpperCase() : '○';
  }).join(' ');
}

// ══════════════════════════════════════════════════════════════
// STATE MANAGER — game aktif per-channel, persist ke games.json
// ══════════════════════════════════════════════════════════════
// channelId → { gameId, type, state, players: [idA, idB], turn: 0|1,
//              startedAt, updatedAt, over: bool }

function loadGames() {
  return readJSON(GAMES_FILE, {});
}

function getGame(channelId) {
  const db = loadGames();
  return db[channelId] || null;
}

/** Simpen game di channel (satu channel satu game — biar gak tabrakan) */
function setGame(channelId, game) {
  const db = loadGames();
  db[channelId] = game;
  writeJSON(GAMES_FILE, db);
}

function clearGame(channelId) {
  const db = loadGames();
  delete db[channelId];
  writeJSON(GAMES_FILE, db);
}

/** Mulai game baru: return game object siap pakai */
function newGame(channelId, type, playerA, playerB) {
  const state = type === 'ttt'
    ? { board: Array(9).fill(null) }
    : type === 'c4'
      ? { grid: c4NewGrid() }
      : tebakNew();
  if (type === 'tebak') {
    state.lives[playerA] = TEBAK_LIVES;
    state.lives[playerB] = TEBAK_LIVES;
  }
  const game = {
    gameId: randomUUID().slice(0, 8),
    type, state,
    players: [playerA, playerB],
    turn: Math.random() < 0.5 ? 0 : 1, // giliran pertama random biar adil
    startedAt: Date.now(),
    updatedAt: Date.now(),
    over: false
  };
  setGame(channelId, game);
  return game;
}

/** Ganti giliran */
function nextTurn(game) {
  game.turn = game.turn === 0 ? 1 : 0;
  game.updatedAt = Date.now();
}

/** Bonus XP pas game selesai: pemenang XP_WIN, seri XP_DRAW dua-duanya */
function rewardEnd(game, winnerIds) {
  const res = [];
  for (const pid of game.players) {
    const isWinner = winnerIds.includes(pid);
    if (isWinner || winnerIds.length === 0) { // winner kosong = seri → semua dapat
      const amount = winnerIds.length ? XP_WIN : XP_DRAW;
      res.push({ userId: pid, ...leveling.addXp(game.guildId, pid, amount, pid) });
    }
  }
  return res;
}

/** Game kedaluwarsa? (idle > 15 menit) */
function isExpired(game) {
  return Date.now() - (game.updatedAt || game.startedAt) > GAME_TTL_MS;
}

module.exports = {
  tttCheck, c4NewGrid, c4Drop, c4Check, c4Full, c4Cols: C4_COLS, c4Rows: C4_ROWS,
  tebakNew, tebakGuess, tebakDisplay, tebakLives: TEBAK_LIVES, WORD_BANK,
  newGame, getGame, setGame, clearGame, nextTurn, rewardEnd, isExpired, XP_WIN, XP_DRAW
};
