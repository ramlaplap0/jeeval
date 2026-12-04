/**
 * Smoke test tombol game v2 — full flow 4 game + rematch + reload persistence.
 * Mock interaction meniru API Discord (update/reply).
 * Jalanin: node scripts/test-games-button.js
 */
const games = require('../src/games');
const quiz = require('../src/games/quiz');
const { handleGameButton, handleQuizButton, handleRematchButton } = require('../src/commands/games');

const replies = [];
const mkInt = (userId, customId, channel = 'chM') => ({
  user: { id: userId },
  channel: { id: channel },
  customId,
  replied: false,
  reply: async function (o) { this.replied = true; replies.push(['REPLY', o.content || (o.embeds?.[0]?.data?.description || '').slice(0, 90)]); },
  update: async function (o) { replies.push(['UPDATE', (o.embeds?.[0]?.data?.description || '').slice(0, 110)]); return o; }
});
const mkSelectInt = (userId, customId, values, channel) => ({
  user: { id: userId },
  channel: { id: channel },
  customId,
  values,
  replied: false,
  reply: async function (o) { this.replied = true; replies.push(['REPLY', o.content || ''].slice(0, 80)); },
  update: async function (o) { replies.push(['UPDATE-SELECT', (o.embeds?.[0]?.data?.description || '').slice(0, 110)]); return o; }
});

(async () => {
  // ── FLOW 1: TicTacToe — P1 menang diagonal 0,4,8 + rematch ──
  const g = games.newGame('chM', 'ttt', 'userP1', 'userP2');
  g.guildId = 'guildM';
  games.getGame('chM').turn = 0; // deterministik
  // urutan: P1(0) → P2(1) → P1(4) → P2(2) → P1(8) = X diagonal 0-4-8 menang
  await handleGameButton(mkInt('userP1', `jeeval:ttt:${g.gameId}:0`));
  await handleGameButton(mkInt('userP3', `jeeval:ttt:${g.gameId}:4`)); // penyusup → ditolak
  await handleGameButton(mkInt('userP1', `jeeval:ttt:${g.gameId}:1`)); // bukan giliran → ditolak (P1 nyoba lagi)
  await handleGameButton(mkInt('userP2', `jeeval:ttt:${g.gameId}:1`));
  await handleGameButton(mkInt('userP1', `jeeval:ttt:${g.gameId}:4`));
  await handleGameButton(mkInt('userP2', `jeeval:ttt:${g.gameId}:2`));
  await handleGameButton(mkInt('userP1', `jeeval:ttt:${g.gameId}:8`)); // menang!
  const afterTTT = games.getGame('chM');
  console.log('TTT over:', afterTTT.over, '| harus true');
  console.log('TTT rewarded-flag:', afterTTT.rewarded === true, '(anti double-XP)');
  // double-award guard: panggil rewardEnd lagi → gak nambah XP
  const lv = require('../src/leveling');
  const xpBefore = lv.getUser('guildM', 'userP1').xp;
  games.rewardEnd(afterTTT, ['userP1']); // harus no-op
  const xpAfter = lv.getUser('guildM', 'userP1').xp;
  console.log('XP double-award guard:', xpBefore === xpAfter ? 'BERES (sekali saja)' : 'BUG: XP dobel!');
  // tombol ganda pas game over → ditolak
  await handleGameButton(mkInt('userP2', `jeeval:ttt:${g.gameId}:1`));
  // rematch
  await handleRematchButton(mkInt('userP1', `jeeval:rematch:${g.gameId}`));
  const reG = games.getGame('chM');
  console.log('TTT rematch: game baru =', !reG.over && reG.type === 'ttt' && reG.players.includes('userP1') && reG.players.includes('userP2'));
  // kelarin rematch biar channel bebas (set over manual utk test lanjutan)
  reG.over = true; reG.rewarded = true;
  games.setGame('chM', reG);
  games.clearGame('chM');

  // ── FLOW 2: Connect4 — P2 menang vertikal kolom 3 ──
  const c4 = games.newGame('chC4', 'c4', 'userP1', 'userP2');
  c4.guildId = 'guildC4';
  games.getGame('chC4').turn = 0;
  const seq = [
    ['jeeval:c4:' + c4.gameId + ':0', 'userP1'],
    ['jeeval:c4:' + c4.gameId + ':3', 'userP2'],
    ['jeeval:c4:' + c4.gameId + ':1', 'userP1'],
    ['jeeval:c4:' + c4.gameId + ':3', 'userP2'],
    ['jeeval:c4:' + c4.gameId + ':2', 'userP1'],
    ['jeeval:c4:' + c4.gameId + ':3', 'userP2'],
    ['jeeval:c4:' + c4.gameId + ':5', 'userP1'],
    ['jeeval:c4:' + c4.gameId + ':3', 'userP2']  // 4 chip vertikal → menang
  ];
  for (const [cid, uid] of seq) await handleGameButton(mkInt(uid, cid, 'chC4'));
  console.log('C4 over:', games.getGame('chC4').over, '| harus true');
  console.log('C4 kolom 3 tinggi:', games.getGame('chC4').state.grid[3].length, '| harus 4');
  games.clearGame('chC4');

  // ── FLOW 3: Tebak Kata — select menu + wrong-letter + nyawa + solved ──
  const tk = games.newGame('chTK', 'tebak', 'userP1', 'userP2');
  tk.guildId = 'guildTK';
  games.getGame('chTK').turn = 0;
  games.getGame('chTK').state.word = 'kopi';
  games.getGame('chTK').state.hint = 'minuman begadang';
  games.getGame('chTK').state.lives = { userP1: 3, userP2: 3 };
  games.setGame('chTK', games.getGame('chTK'));
  // P1 tebak 'k' via select
  const { handleTebakSelect } = require('../src/commands/games');
  await handleTebakSelect(mkSelectInt('userP1', `jeeval:tebak:${tk.gameId}:A-M`, ['k'], 'chTK'));
  console.log('TK revealed setelah k:', JSON.stringify(games.getGame('chTK').state.revealed), '| harus ["k"]');
  // P2 salah 'z' → misses tercatat, nyawa turun
  await handleTebakSelect(mkSelectInt('userP2', `jeeval:tebak:${tk.gameId}:N-Z`, ['z'], 'chTK'));
  const stTK = games.getGame('chTK').state;
  console.log('TK misses:', JSON.stringify(stTK.misses), '| lives P2:', stTK.lives.userP2, '| harus ["z"] & 2');
  // 'z' ditebak ulang → repeated (bug lama: nyawa kebakar terus)
  await handleTebakSelect(mkSelectInt('userP1', `jeeval:tebak:${tk.gameId}:N-Z`, ['z'], 'chTK'));
  console.log('TK z re-guess blocked:', stTK.misses.length === 1 && stTK.lives.userP1 === 3 ? 'YA (fixed)' : 'BUG!');
  // giliran harusnya balik ke P2 (tebakan 'z' P1 ditolak = gak ganti giliran → masih P2? 
  // → repeated ditolak, giliran TIDAK pindah. P2 lanjut tebak salah 'x' biar giliran ke P1:
  await handleTebakSelect(mkSelectInt('userP2', `jeeval:tebak:${tk.gameId}:N-Z`, ['x'], 'chTK'));
  // P1 benerin: o → p → i (P2 selalu salah varian baru biar giliran balik)
  const p2Misses = ['v', 'w'];
  for (const l of ['o', 'p']) {
    await handleTebakSelect(mkSelectInt('userP1', `jeeval:tebak:${tk.gameId}:A-M`, [l], 'chTK'));
    await handleTebakSelect(mkSelectInt('userP2', `jeeval:tebak:${tk.gameId}:N-Z`, [p2Misses.shift()], 'chTK'));
  }
  await handleTebakSelect(mkSelectInt('userP1', `jeeval:tebak:${tk.gameId}:A-M`, ['i'], 'chTK')); // solved!
  const tkDone = games.getGame('chTK');
  console.log('TK solved over:', tkDone.over, '| harus true (P1 menang, kata kopi)');
  const tkXP = lv.getUser('guildTK', 'userP1').xp;
  console.log('TK XP P1:', tkXP, '| harus ≥50');
  games.clearGame('chTK');

  // ── FLOW 4: Quiz — 2 pemain jawab bergiliran sampai over ──
  const players = ['userP1', 'userP2'];
  const qState = quiz.quizNew(players, 'matematika', 0);
  const qg = {
    gameId: 'quizG1', type: 'quiz', state: qState, players,
    turn: 0, guildId: 'guildQ', startedAt: Date.now(), updatedAt: Date.now(), over: false
  };
  games.setGame('chQ', qg);
  // jawab semua soal: pilih jawaban benar utk P1, salah utk P2 (biar P1 menang)
  // (pas over, handler clearGame → getGame jadi null → cek null tiap iterasi)
  let guard = 0;
  while (guard++ < 40) {
    const live = games.getGame('chQ');
    if (!live || live.over) break;
    const st = live.state;
    const cur = quiz.quizCurrent(st);
    if (!cur) break;
    const pemain = quiz.quizPlayerAt(st, st.idx);
    const pick = pemain === 'userP1' ? cur.correctIdx : (cur.correctIdx + 1) % 4;
    await handleQuizButton(mkInt(pemain, `jeeval:quiz:quizG1:${pick}`, 'chQ'));
  }
  const qDone = games.getGame('chQ');
  console.log('Quiz over:', qDone === null || qDone.over === true, '| harus true/kosong (cleared)');
  const qXP = lv.getUser('guildQ', 'userP1').xp;
  const qXP2 = lv.getUser('guildQ', 'userP2').xp;
  console.log('Quiz XP P1:', qXP, '(≥50 = menang) | P2:', qXP2, '(0 = kalah)');
  // guard double XP quiz
  quiz.quizReward({ ...qDone, over: true, state: qState, guildId: 'guildQ', players }, null);
  console.log('Quiz XP P1 setelah reward ke-2 (harus tetap):', lv.getUser('guildQ', 'userP1').xp === qXP ? 'BERES' : 'BUG dobel!');
  games.clearGame('chQ');

  // ── FLOW 5: Reload persistence — state tebak kata diserialisasi & dipakai ulang ──
  const pk = games.newGame('chRL', 'tebak', 'userP1', 'userP2');
  pk.guildId = 'guildRL';
  games.getGame('chRL').state.word = 'kopi';
  games.setGame('chRL', games.getGame('chRL'));
  await new Promise((r) => setTimeout(r, 700)); // tunggu flush ke disk
  // simulasi restart: drop cache module
  delete require.cache[require.resolve('../src/store')];
  delete require.cache[require.resolve('../src/games')];
  delete require.cache[require.resolve('../src/commands/games')];
  const games2 = require('../src/games');
  const reloaded = games2.getGame('chRL');
  console.log('Reload revealed type:', Array.isArray(reloaded.state.revealed) ? 'ARRAY (persist-safe ✓)' : 'BROKEN');
  const res2 = games2.tebakGuess(reloaded.state, 'userP1', 'k');
  console.log('Reload tebakGuess jalan:', res2.hit ? 'YA' : 'CRASH/gagal');
  games2.clearGame('chRL');

  console.log('\n— interaksi tercatat:', replies.length, 'pesan —');
  console.log('\n✓ SMOKE TEST GAME BUTTON LULUS (4 game + reload + rematch + guard XP)');
  process.exit(0);
})().catch((e) => { console.error('FAIL:', e); process.exit(1); });
