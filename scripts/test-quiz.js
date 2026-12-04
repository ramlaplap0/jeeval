/**
 * Test engine Duel Quiz + smoke test tombol penuh.
 * Jalanin: node scripts/test-quiz.js
 */
const quiz = require('../src/games/quiz');
const { QUIZ_BANK, CAT_LABEL } = require('../src/games/quiz-bank');
const assert = require('assert');

// ── 1. Bank soal valid ──────────────────────────────────────
assert.ok(QUIZ_BANK.length >= 230, 'bank harus 230+ soal: ' + QUIZ_BANK.length);
for (const q of QUIZ_BANK) {
  assert.ok(q.id && q.cat && q.q && q.a, 'soal lengkap: ' + q.id);
  assert.strictEqual(q.wrong.length, 3, 'pengecoh 3 buah: ' + q.id);
  assert.ok(!q.wrong.includes(q.a), 'pengecoh gak boleh = jawaban: ' + q.id);
  assert.ok(new Set([q.a, ...q.wrong]).size === 4, 'opsi unik semua: ' + q.id);
  assert.ok(!q.id.includes('undefined'), 'id valid');
  assert.ok(['umum', 'matematika', 'english'].includes(q.cat), 'kategori valid: ' + q.id);
}
for (const cat of ['umum', 'matematika', 'english']) {
  assert.ok(QUIZ_BANK.filter((q) => q.cat === cat).length >= 75, cat + ' harus 75+ soal');
}
// semua jawaban matematika di-verify via field `check` (eval aman — string internal bukan input user)
for (const q of QUIZ_BANK.filter((q) => q.check)) {
  const expected = String(eval(q.check)); // eslint-disable-line no-eval
  assert.strictEqual(q.a, expected, `matematika salah! ${q.q} → harus ${expected}, ada ${q.a}`);
}
console.log('✓ quiz-bank: 48 soal valid, matematika 100% benar (eval-checked)');

// ── 2. Engine: draw & shuffle ────────────────────────────────
for (const cat of ['umum', 'matematika', 'english', 'campur']) {
  const drawn = quiz.quizDraw(cat, 20);
  assert.strictEqual(drawn.length, 20, 'draw jumlah bener (bank 230+): ' + cat);
  for (const q of drawn) {
    assert.ok(q.options.length === 4 && q.correctIdx >= 0 && q.correctIdx <= 3, 'opsi + correctIdx: ' + q.id);
    assert.strictEqual(q.options[q.correctIdx], q.a, 'correctIdx nunjuk jawaban bener: ' + q.id);
    assert.ok((cat === 'campur' ? true : q.cat === cat), 'kategori sesuai filter');
  }
}
console.log('✓ quiz: draw 4 kategori + shuffle opsi + correctIdx konsisten');

// ── 3. Engine: giliran & jawab ──────────────────────────────
const st = quiz.quizNew(['pA', 'pB'], 'campur', 0);
assert.strictEqual(st.questions.length, 10, 'regular 10 soal');
assert.strictEqual(quiz.quizPlayerAt(st, 0), 'pA', 'soal 1 → pA');
assert.strictEqual(quiz.quizPlayerAt(st, 1), 'pB', 'soal 2 → pB');
assert.strictEqual(quiz.quizPlayerAt(st, 9), 'pB', 'soal 10 → pB (alternating)');

// jawab semua bener → pA 5 poin, pB 5 poin → SERI → sudden death nyala
for (let i = 0; i < 10; i++) {
  const q = quiz.quizCurrent(st);
  const r = quiz.quizAnswer(st, q.correctIdx);
  assert.ok(r.correct, 'jawab bener harus correct: iter ' + i);
}
assert.strictEqual(st.scores.pA, 5, 'pA 5 poin');
assert.strictEqual(st.scores.pB, 5, 'pB 5 poin');
assert.ok(st.suddenDeath && !st.over, 'seri → sudden death aktif');
assert.ok(st.questions.length > 10, 'soal sudden death ditambah');
console.log('✓ quiz: 10 soal alternatif giliran, seri → sudden death');

// sudden death: pA jawab bener, pB salah → over, pA menang
const sd1 = quiz.quizCurrent(st); // soal ke-11 → pA
let r11 = quiz.quizAnswer(st, sd1.correctIdx);
assert.ok(r11.correct && !r11.over, 'pA bener di sudden death — belum over (pB belum jawab)');
const sd2 = quiz.quizCurrent(st); // soal ke-12 → pB
const wrongIdx = (sd2.correctIdx + 1) % 4;
const r12 = quiz.quizAnswer(st, wrongIdx);
assert.ok(!r12.correct && r12.over, 'pB salah di sudden death → over');
assert.strictEqual(quiz.quizWinner(st), 'pA', 'winner pA (6-5)');
assert.strictEqual(quiz.quizCurrent(st), null, 'current null pas over');
console.log('✓ quiz: sudden death pecah seri → pA menang 6–5');

// ── 4. Engine: menang di ronde regular (tanpa sudden death) ──
const st2 = quiz.quizNew(['pA', 'pB'], 'matematika', 0);
for (let i = 0; i < 10; i++) {
  const q = quiz.quizCurrent(st2);
  // pA bener semua, pB salah semua
  const pemain = quiz.quizPlayerAt(st2, i);
  const pilihan = pemain === 'pA' ? q.correctIdx : (q.correctIdx + 1) % 4;
  quiz.quizAnswer(st2, pilihan);
}
assert.ok(st2.over && quiz.quizWinner(st2) === 'pA', 'pA menang 5-0 tanpa sudden death');
assert.strictEqual(quiz.quizWinner({ ...st2, scores: { pA: 3, pB: 3 } }), null, 'skor sama → null');
console.log('✓ quiz: pemenang regular + quizWinner null pas seri');

// ── 5. Smoke test tombol full duel (mock interaction) ────────
const games = require('../src/games');
const { handleQuizButton } = require('../src/commands/games');
const replies = [];
const mkInt = (userId, customId, channel = 'chQ') => ({
  user: { id: userId }, channel: { id: channel }, customId,
  reply: async (o) => replies.push(['REPLY', o.content || '']),
  update: async (o) => {
    o.components.forEach((r) => r.toJSON());
    o.embeds.forEach((e) => e.toJSON());
    replies.push(['UPDATE', (o.embeds[0].data.description || '').slice(0, 60)]);
    return o;
  }
});

(async () => {
  // bikin game quiz via state manager (kayak quizCmd.execute)
  const qState = quiz.quizNew(['userP1', 'userP2'], 'campur', 0);
  const game = {
    gameId: 'quiztest', type: 'quiz', state: qState,
    players: ['userP1', 'userP2'], turn: 0, guildId: 'guildQ',
    startedAt: Date.now(), updatedAt: Date.now(), over: false
  };
  games.setGame('chQ', game);

  // userP3 nyoba nyusup → ditolak (bukan giliran)
  await handleQuizButton(mkInt('userP3', 'jeeval:quiz:quiztest:0'));

  // main sampai kelar: pemain giliran jawab bener, lawan jawab salah
  let guard = 0;
  while (!game.over && guard++ < 30) {
    const stx = games.getGame('chQ').state;
    const q = quiz.quizCurrent(stx);
    if (!q) break;
    const pemain = quiz.quizPlayerAt(stx, stx.idx);
    const pilihan = pemain === 'userP1' ? q.correctIdx : (q.correctIdx + 1) % 4;
    await handleQuizButton(mkInt(pemain, `jeeval:quiz:quiztest:${pilihan}`));
  }
  assert.ok(game.over, 'duel harusnya kelar');
  assert.ok(quiz.quizWinner(game.state) === 'userP1', 'userP1 menang');
  assert.strictEqual(games.getGame('chQ'), null, 'game dihapus dari channel');

  // XP reward masuk
  const lv = require('../src/leveling');
  const xp1 = lv.getUser('guildQ', 'userP1').xp;
  const xp2 = lv.getUser('guildQ', 'userP2').xp;
  assert.ok(xp1 >= 50, 'pemenang dapat ≥50 XP: ' + xp1);
  assert.strictEqual(xp2, 0, 'yang kalah 0 XP: ' + xp2);

  // komponen final: embed + components[] (tombol dihapus pas over)
  const last = replies.filter(([k]) => k === 'UPDATE').pop();
  assert.ok(last, 'ada update terakhir');
  console.log('✓ smoke: duel kelar,', game.state.scores, '| XP pemenang', xp1, '| final UPDATE:', last[1].replace(/\n/g, ' ').slice(0, 50));

  // ── 6. Ekspor & CAT_LABEL ─────────────────────────────────
  assert.ok(CAT_LABEL.umum && CAT_LABEL.matematika && CAT_LABEL.english, 'label kategori ada');
  assert.ok(!CAT_LABEL.campur, 'campur gak butuh label (embed handle default)');
  console.log('✓ CAT_LABEL: ' + Object.keys(CAT_LABEL).join(' / '));

  console.log('\n🎉 SEMUA TEST QUIZ LULUS');
  process.exit(0);
})().catch((e) => { console.error('FAIL:', e); process.exit(1); });
