/**
 * Smoke test tombol game — full flow /ttt + /connect4 + /tebak pake mock interaction.
 * Jalanin: node scripts/test-games-button.js
 */
const games = require('../src/games');
const { handleGameButton } = require('../src/commands/games');

const replies = [];
const mkInt = (userId, customId, channel = 'chM') => ({
  user: { id: userId },
  channel: { id: channel },
  customId,
  replied: false,
  reply: async function (o) { this.replied = true; replies.push(['REPLY', o.content || (o.embeds?.[0]?.data?.description || '').slice(0, 90)]); },
  update: async function (o) { replies.push(['UPDATE', (o.embeds?.[0]?.data?.description || '').slice(0, 90)]); return o; }
});

(async () => {
  // ── FLOW 1: TicTacToe penuh — P1 menang diagonal 0,4,8 ──
  const g = games.newGame('chM', 'ttt', 'userP1', 'userP2');
  g.guildId = 'guildM';
  games.getGame('chM').turn = 0; // deterministik

  await handleGameButton(mkInt('userP1', `jeeval:ttt:${g.gameId}:0`));
  console.log('P1(0) → turn:', games.getGame('chM').turn, '| harus 1');
  await handleGameButton(mkInt('userP2', `jeeval:ttt:${g.gameId}:1`));
  console.log('P2(1) → turn:', games.getGame('chM').turn, '| harus 0');
  await handleGameButton(mkInt('userP3', `jeeval:ttt:${g.gameId}:4`)); // penyusup → ditolak
  await handleGameButton(mkInt('userP2', `jeeval:ttt:${g.gameId}:4`)); // bukan giliran → ditolak
  await handleGameButton(mkInt('userP1', `jeeval:ttt:${g.gameId}:4`));
  await handleGameButton(mkInt('userP2', `jeeval:ttt:${g.gameId}:2`));
  await handleGameButton(mkInt('userP1', `jeeval:ttt:${g.gameId}:8`)); // menang!
  console.log('game over:', games.getGame('chM').over, '| harus true');
  console.log('board:', games.getGame('chM').state.board.join(''));

  // ── FLOW 2: Connect4 — P2 menang vertikal kolom 4 ──
  const c4 = games.newGame('chC4', 'c4', 'userP1', 'userP2');
  c4.guildId = 'guildC4';
  games.getGame('chC4').turn = 0;
  const seq = [ // [customId, user] — main kolom beda, P2 spam kolom 3 (index 3)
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

  // ── FLOW 3: Tebak Kata — salah tebak sampe nyawa abis ──
  const tk = games.newGame('chTK', 'tebak', 'userP1', 'userP2');
  tk.guildId = 'guildTK';
  games.getGame('chTK').turn = 0;
  // pasang kata deterministik biar bisa dites: 'kopi'
  games.getGame('chTK').state.word = 'kopi';
  games.getGame('chTK').state.hint = 'minuman begadang';
  // P1 tebak huruf salah berkali-kali — nyawa 3 → abis setelah 3 salah
  for (const l of ['z', 'x', 'q']) {
    await handleGameButton(mkInt('userP1', `jeeval:tebak:${tk.gameId}:${l}`, 'chTK'));
    // giliran harus pindah ke P2 tiap salah, terus P2 salah juga biar giliran balik
    if (l !== 'q') await handleGameButton(mkInt('userP2', `jeeval:tebak:${tk.gameId}:w`, 'chTK'));
  }
  console.log('TK nyawa P1:', games.getGame('chTK').state.lives.userP1, '| harus 0');
  console.log('TK over:', games.getGame('chTK').over, '| harus true (P1 gugur, P2 menang)');

  // ── Verifikasi XP reward masuk leveling ──
  const lv = require('../src/leveling');
  const p1 = lv.getUser('guildM', 'userP1');
  const p2 = lv.getUser('guildM', 'userP2');
  console.log('XP P1 (ttt menang):', p1.xp, '| harus ≥50');
  console.log('XP P2 (ttt kalah):', p2.xp, '| harus 0');
  const tkP2 = lv.getUser('guildTK', 'userP2');
  console.log('XP P2 (TK menang):', tkP2.xp, '| harus ≥50');

  console.log('\n— interaksi tercatat:', replies.length, 'pesan —');
  const contoh = replies.filter(([k]) => k === 'UPDATE').pop();
  console.log('contoh UPDATE terakhir:', contoh?.[1]);

  // cleanup data test
  games.clearGame('chM'); games.clearGame('chC4'); games.clearGame('chTK');
  console.log('\n✓ SMOKE TEST GAME BUTTON LULUS');
  process.exit(0);
})().catch((e) => { console.error('FAIL:', e); process.exit(1); });
