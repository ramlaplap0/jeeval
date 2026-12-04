/**
 * jeeval • Duel Quiz engine — battle pengetahuan 2 pemain bergiliran
 * Mekanik: 5 soal per pemain (10 total), jawab lewat tombol 4 pilihan.
 * Poin tiap jawaban benar. Seri pas 10 soal habis → sudden death (1 soal
 * tambahan per pemain sampai ada yang unggul). Kategori: umum/matematika/english/campur.
 */
const { QUIZ_BANK } = require('./quiz-bank');

const ROUNDS_PER_PLAYER = 5; // total 10 soal regular
const MAX_SUDDEN_DEATH_PAIRS = 3; // maks 3 pasang (6 soal) extra — sisanya seri

/** Shuffle array (Fisher-Yates) — return copy */
function shuffled(arr) {
  const a = [...arr];
  for (let i = a.length - 1; i > 0; i--) {
    const j = Math.floor(Math.random() * (i + 1));
    [a[i], a[j]] = [a[j], a[i]];
  }
  return a;
}

/** Ambil N soal dari kategori ('campur' = semua) + acak urutan 4 opsinya */
function quizDraw(cat, count) {
  const pool = cat === 'campur' ? QUIZ_BANK : QUIZ_BANK.filter((q) => q.cat === cat);
  return shuffled(pool).slice(0, count).map((q) => {
    const options = shuffled([q.a, ...q.wrong]);
    return { ...q, options, correctIdx: options.indexOf(q.a) };
  });
}

/**
 * Bikin state quiz baru.
 * @param {string[]} players [idA, idB]
 * @param {string} cat umum|matematika|english|campur
 * @param {number} firstTurn 0|1 — indeks pemain yang jawab soal pertama
 */
function quizNew(players, cat, firstTurn) {
  return {
    cat,
    players,
    firstTurn,          // soal idx ke-i dijawab players[(firstTurn + i) % 2]
    questions: quizDraw(cat, ROUNDS_PER_PLAYER * 2),
    idx: 0,             // soal yang aktif sekarang
    scores: { [players[0]]: 0, [players[1]]: 0 },
    suddenDeath: false, // nyala pas seri abis 10 soal
    over: false,
    rewarded: false,   // guard anti double-award XP
    askedIds: []       // soal yang udah kepake (array — persist-safe, bukan Set)
  };
}

/** Pemain yang harus jawab soal idx ke-i */
function quizPlayerAt(state, i) {
  return state.players[(state.firstTurn + i) % 2];
}

/** Soal aktif sekarang (atau null kalau over) */
function quizCurrent(state) {
  return state.over ? null : state.questions[state.idx] || null;
}

/**
 * Jawab soal aktif dengan pilihan tombol (0-3).
 * return {correct, correctIdx, isLast, scores, over, winner}
 */
function quizAnswer(state, choice) {
  const q = quizCurrent(state);
  if (!q) return { over: true };
  state.askedIds.push(q.id);
  const correct = choice === q.correctIdx;

  if (correct) {
    const pid = quizPlayerAt(state, state.idx);
    state.scores[pid] += 1;
  }

  state.idx += 1;

  // soal regular abis?
  if (state.idx >= state.questions.length) {
    const [a, b] = state.players;
    const [sa, sb] = [state.scores[a], state.scores[b]];
    const sdPairs = (state.questions.length - ROUNDS_PER_PLAYER * 2) / 2;
    if (sa !== sb) {
      state.over = true;
    } else if (sdPairs >= MAX_SUDDEN_DEATH_PAIRS) {
      // udah 3 pasang sudden death (6 soal extra) masih seri → stop sebagai seri
      state.over = true;
    } else {
      // seri → sudden death: tambah PASANGAN soal baru (1 per pemain),
      // filter duplikat best-effort — bank 236, kategori terkecil 76 > 12 tarkanan
      state.suddenDeath = true;
      const more = quizDraw(state.cat, 2).filter((x) => !state.askedIds.includes(x.id));
      if (more.length < 2) more.push(...quizDraw(state.cat, 2 - more.length));
      state.questions.push(...more);
    }
  }

  const [a, b] = state.players;
  const winner = state.over ? (state.scores[a] > state.scores[b] ? a : b) : null;
  return {
    correct,
    correctIdx: q.correctIdx,
    isLast: state.idx >= state.questions.length,
    scores: { ...state.scores },
    over: state.over,
    winner
  };
}

/** Finalisasi skor → id pemenang atau null (nggak akan null di over) */
function quizWinner(state) {
  const [a, b] = state.players;
  const [sa, sb] = [state.scores[a], state.scores[b]];
  return sa === sb ? null : (sa > sb ? a : b);
}

/** Guard reward quiz — dipanggil handler SEKALI di akhir (anti double-click race) */
function quizReward(game, winnerId) {
  if (game.state?.rewarded || game.rewarded) return [];
  const winnerIds = winnerId ? [winnerId] : [];
  const { rewardEnd } = require('./index');
  const res = rewardEnd({ ...game, state: undefined, rewarded: undefined, guildId: game.guildId }, winnerIds);
  game.state.rewarded = true; // tandai SETELAH reward sukses dijalankan
  game.rewarded = true;
  return res;
}

module.exports = {
  quizNew, quizAnswer, quizPlayerAt, quizCurrent, quizWinner, quizDraw, quizReward,
  ROUNDS_PER_PLAYER, QUIZ_BANK
};
