/**
 * Smoke test v3 — retry/batal/auto-clear:
 *  - startGame 4 game (mock slash interaction) → komponen PASTI valid Discord
 *    (flat array ActionRow, max 5 baris, max 5 tombol per baris — nested array = API error)
 *  - tombol Batal: belum ada langkah → batal instan (channel bebas, gak ada XP)
 *  - tombol Menyerah: udah ada langkah → lawan menang + XP
 *  - blocked → auto-clear: game 0 langkah + 2 mnt / idle 5 mnt → slot kebebas langsung
 * Jalanin: node scripts/test-retry-cancel.js
 */
const games = require('../src/games');
const quiz = require('../src/games/quiz');
const cmds = require('../src/commands/games');

// ── Mock interaction ─────────────────────────────────────────────
const calls = [];
const mkSlash = (channelId, userId, opponentId) => ({
  user: { id: userId },
  channel: { id: channelId },
  guild: { id: 'guildT' },
  replied: false,
  options: { getUser: () => ({ id: opponentId, bot: false }), getString: () => null },
  reply: async function (o) { this.replied = true; calls.push(['SLASH-REPLY', o.components || [], (o.embeds?.[0]?.description || o.embeds?.[0]?.data?.description || '').slice(0, 70)]); return o; },
  update: async function (o) { calls.push(['UPDATE', o.components || [], (o.embeds?.[0]?.data?.description || o.embeds?.[0]?.description || '').slice(0, 70)]); return o; }
});
const mkBtn = (userId, customId, channelId) => ({
  user: { id: userId },
  channel: { id: channelId },
  customId,
  replied: false,
  reply: async function (o) { this.replied = true; calls.push(['BTN-REPLY', o.content || ''].slice(0, 70)); },
  update: async function (o) { calls.push(['UPDATE', o.components || [], (o.embeds?.[0]?.data?.description || '').slice(0, 70)]); return o; }
});

/** Validasi komponen persis kayak Discord API: array flat dari ActionRow */
function assertComponentsValid(components, label) {
  if (!Array.isArray(components)) throw new Error(`${label}: components harus ARRAY — malah dapet ${typeof components} (bug nested array!)`);
  if (components.length === 0) return;
  if (components.length > 5) throw new Error(`${label}: ${components.length} baris > 5 (limit Discord)`);
  components.forEach((row, i) => {
    const comps = row?.toJSON?.().components || row?.components;
    if (!comps) throw new Error(`${label} baris ${i + 1}: bukan ActionRow — dapet ${JSON.stringify(row).slice(0, 60)}`);
    if (comps.length > 5) throw new Error(`${label} baris ${i + 1}: ${comps.length} tombol > 5 (limit Discord)`);
  });
}

(async () => {
  let pass = 0;
  const ok = (cond, label) => { if (!cond) throw new Error('GAGAL: ' + label); console.log('✓', label); pass++; };

  // ── 1. startGame 4 game — komponen valid ──
  const cases = [
    ['ttt', cmds.tttCmd, 'chA'],
    ['c4', cmds.connect4Cmd, 'chB'],
    ['tebak', cmds.tebakCmd, 'chC'],
    ['quiz', cmds.quizCmd, 'chD']
  ];
  for (const [type, cmd, ch] of cases) {
    const ix = mkSlash(ch, 'userA', 'userB');
    await cmd.execute(ix);
    const last = calls.filter(([k]) => k === 'SLASH-REPLY').pop();
    assertComponentsValid(last[1], `startGame ${type}`);
    ok(true, `startGame /${cmd.data.name} kirim komponen valid (${last[1].length} baris)`);
  }

  // ── 2. Batal sebelum langkah — instan, gak ada XP ──
  {
    const g = games.getGame('chA'); // ttt 0 langkah
    ok(g && g.moveCount === 0, 'game baru moveCount=0');
    await cmds.handleCancelButton(mkBtn('userB', `jeeval:batal:${g.gameId}`, 'chA'));
    ok(games.getGame('chA') === null, 'batal instan → slot channel langsung kebebas');
    const lv = require('../src/leveling');
    ok(lv.getUser('guildT', 'userA').xp === 0 && lv.getUser('guildT', 'userB').xp === 0, 'batal pra-langkah: 0 XP (gak ada yang dianggap menang)');
    // channel bebas → bisa mulai game baru LANGSUNG (retry gak nunggu apa2)
    const ix = mkSlash('chA', 'userA', 'userB');
    await cmds.tttCmd.execute(ix);
    ok(games.getGame('chA')?.type === 'ttt', 'retry /ttt di channel yang sama LANGSUNG berhasil');
  }

  // ── 3. Menyerah pas udah ada langkah — lawan menang + XP ──
  {
    const g = games.getGame('chA');
    g.turn = 0;
    // userA jalan 1 langkah → moveCount=1
    await cmds.handleGameButton(mkBtn('userA', `jeeval:ttt:${g.gameId}:0`, 'chA'));
    ok(games.getGame('chA').moveCount === 1, 'nextTurn nambah moveCount');
    // userB nyerah → userA menang
    await cmds.handleCancelButton(mkBtn('userB', `jeeval:batal:${g.gameId}`, 'chA'));
    const lv = require('../src/leveling');
    ok(lv.getUser('guildT', 'userA').xp >= 50, 'menyerah setelah ada langkah → lawan dapat XP menang');
    ok(games.getGame('chA') === null, 'slot kebebas abis menyerah');
  }

  // ── 4. Blocked → auto-clear (gak nunggu 15 menit) ──
  {
    // game 0 langkah didiamkan 2 menit → isStale → startGame baru berhasil
    const g = games.getGame('chD'); // quiz
    ok(g && g.moveCount === 0, 'quiz baru moveCount=0');
    g.updatedAt = Date.now() - (games.NO_MOVE_TTL_MS + 1000); // pura2 udah 2 mnt+
    games.setGame('chD', g);
    const ix = mkSlash('chD', 'userX', 'userY');
    await cmds.quizCmd.execute(ix);
    ok(games.getGame('chD').players[0] === 'userX', 'game 0 langkah 2 mnt → slot auto-clear → quiz baru mulai');
    // game AKTIF (ada langkah) idle 5 menit → juga kebenerin
    const g2 = games.getGame('chD');
    g2.moveCount = 1; g2.updatedAt = Date.now() - (games.ABANDON_TTL_MS + 1000);
    games.setGame('chD', g2);
    const ix2 = mkSlash('chD', 'userP', 'userQ');
    await cmds.quizCmd.execute(ix2);
    ok(games.getGame('chD').players[0] === 'userP', 'game aktif idle 5 mnt → auto-clear → bisa mulai baru');
    // game aktif idle 4 mnt (belum 5) → TETEP diblokir (biar gak nge-judge game orang seenaknya)
    const g3 = games.getGame('chD');
    g3.moveCount = 1; g3.updatedAt = Date.now() - (4 * 60 * 1000);
    games.setGame('chD', g3);
    const ix3 = mkSlash('chD', 'userZ', 'userW');
    await cmds.quizCmd.execute(ix3);
    ok(games.getGame('chD').players[0] === 'userP', 'game aktif idle 4 mnt → masih diblokir (adil, gak dicabut)');
    // ...tapi masih diblokir = pemainnya bisa pencet 🏳️ sendiri
    await cmds.handleCancelButton(mkBtn('userP', `jeeval:batal:${g3.gameId}`, 'chD'));
    ok(games.getGame('chD') === null, 'tombol menyerah tetap jalan buat game yang masih diblokir slot');
  }

  // ── 5. Komponen in-game juga tetep valid (ttt abis 1 langkah) ──
  {
    const ix = mkSlash('chB', 'userA', 'userB'); // c4
    const g = games.getGame('chB');
    await cmds.handleGameButton(mkBtn(g.players[g.turn], `jeeval:c4:${g.gameId}:3`, 'chB'));
    const upd = calls.filter(([k]) => k === 'UPDATE').pop();
    assertComponentsValid(upd[1], 'c4 in-game');
    ok(true, 'komponen in-game c4 valid setelah langkah (+ baris batal)');
    // cek baris terakhir = tombol menyerah/batal
    const lastRow = upd[1][upd[1].length - 1];
    const btnId = lastRow.toJSON().components[0].custom_id || lastRow.toJSON().components[0].customId;
    ok(String(btnId).startsWith('jeeval:batal:'), 'baris terakhir = tombol Batal/Menyerah');
  }

  // cleanup
  for (const ch of ['chA', 'chB', 'chC', 'chD']) games.clearGame(ch);
  console.log(`\n✓ SMOKE TEST RETRY/BATAL LULUS (${pass} assertion) — gak ada lagi tunggu 15 menit!`);
  process.exit(0);
})().catch((e) => { console.error('FAIL:', e.message); process.exit(1); });
