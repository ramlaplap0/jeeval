/**
 * jeeval • Unit test logika murni (tanpa koneksi Discord)
 * Run: node test/logic.test.js
 */
const assert = require('assert');

// ── 1. Leveling math ───────────────────────────────────────
const leveling = require('../src/leveling');

// level = 0.1 * sqrt(xp)
assert.strictEqual(leveling.levelFromXP(0), 0);
assert.strictEqual(leveling.levelFromXP(100), 1);       // 0.1*10 = 1
assert.strictEqual(leveling.levelFromXP(400), 2);       // 0.1*20 = 2
assert.strictEqual(leveling.levelFromXP(2500), 5);      // 0.1*50 = 5
// xpForLevel = (level/0.1)^2
assert.strictEqual(leveling.xpForLevel(1), 100);
assert.strictEqual(leveling.xpForLevel(2), 400);
assert.strictEqual(leveling.xpForLevel(5), 2500);
// progress konsisten: di batas level tepat → pct 0
const p = leveling.progressOf
// simulate addXp via temp store
const { addXp, progress, leaderboard } = leveling;
console.log('✓ leveling: levelFromXP & xpForLevel benar');

// ── 2. Bahasa: heuristik Indonesia ──────────────────────────
const { looksIndonesian, langName } = require('../src/prompts');
assert.ok(looksIndonesian('halo apa kabar kamu hari ini yang baik'));
assert.ok(looksIndonesian('gue mau nanya gimana cara bikin bot discord gak ngerti banget'));
assert.ok(!looksIndonesian('hello how are you today my friend lets build something great'));
assert.ok(!looksIndonesian('this is a test of english text with normal words'));
assert.ok(langName('id') === 'Indonesian');
assert.ok(langName('ja') === 'Japanese');
assert.ok(langName('xx') === null);
console.log('✓ prompts: deteksi bahasa Indonesia & langName benar');

// ── 3. Anti-spam tracker ───────────────────────────────────
const moderation = require('../src/moderation');
const cfg = moderation.getAntiSpamSettings('guild-test');
assert.ok(cfg.enabled === true && cfg.maxMsgs === 5 && cfg.windowSec === 5, 'default anti-spam settings benar');
// 6 pesan beda dalam 5 detik → spam (max 5)
for (let i = 0; i < 6; i++) {
  var r = moderation.trackMessage('u1', 'pesan ' + i, 0, cfg);
}
assert.ok(r.isSpam === true, 'harusnya spam');
// 4 pesan sama persis → spam konten
for (let i = 0; i < 4; i++) {
  var r2 = moderation.trackMessage('u2', 'SPAM SAMA', 0, cfg);
}
assert.ok(r2.isSpam === true, 'duplikat konten harus spam');
// mention massal
var r3 = moderation.trackMessage('u3', 'hei', 8);
assert.ok(r3.mentionSpam === true);
// 3 pesan normal → bukan spam
moderation.trackMessage('u4', 'a', 0, cfg);
moderation.trackMessage('u4', 'b', 0, cfg);
var r4 = moderation.trackMessage('u4', 'c', 0, cfg);
assert.ok(r4.isSpam === false);
console.log('✓ moderation: anti-spam tracker benar');

// ── 4. Duration parser ──────────────────────────────────────
const { parseDuration, fmtDuration } = require('../src/util');
assert.strictEqual(parseDuration('10m'), 600000);
assert.strictEqual(parseDuration('1h30m'), 5400000);
assert.strictEqual(parseDuration('2d'), 172800000);
assert.strictEqual(parseDuration('45'), 0);        // angka polos = invalid
assert.strictEqual(parseDuration('abc'), 0);
assert.strictEqual(parseDuration('30s'), 30000);
assert.ok(parseDuration('1h 30m') === 0);          // tanpa spasi support
assert.strictEqual(fmtDuration(5400000), '1h 30m');
assert.strictEqual(fmtDuration(60000), '1m');
console.log('✓ util: parseDuration & fmtDuration benar');

// ── 5. Welcome template ────────────────────────────────────
const welcome = require('../src/welcome');
const fakeMember = {
  id: '123', user: { username: 'Budi', createdTimestamp: Date.now() },
  guild: { name: 'Server Santuy', memberCount: 42 }
};
const out = welcome.fillTemplate('Hai {user} selamat datang di {server}, kamu member ke-{memberCount}!', fakeMember);
assert.ok(out.includes('<@123>'));
assert.ok(out.includes('Server Santuy'));
assert.ok(out.includes('42'));
console.log('✓ welcome: template placeholder benar');

// ── 6. Split text ──────────────────────────────────────────
const { splitText } = require('../src/embeds');
const long = Array(500).fill('kata').join(' '); // 2000 chars
const chunks = splitText(long, 1900);
assert.ok(chunks.length >= 2);
assert.ok(chunks.every((c) => c.length <= 1900));
const joined = chunks.join(' ').replace(/\s+/g, ' ');
assert.ok(joined.split(' ').filter(w => w === 'kata').length >= 499); // minim hilang kata
console.log('✓ embeds: splitText benar');

// ── 7. Sanitizer output AI (no emoji, no em-dash) ────────────
const { sanitizeAIOutput } = require('../src/util');
const dirty = 'Halo bestie 🔥 — gue baru aja ngerjain task — santuy aja 💜 ygy ✨';
const clean = sanitizeAIOutput(dirty);
assert.ok(!/[\u{1F000}-\u{1FAFF}]/u.test(clean), 'emoji harus kebuang: ' + clean);
assert.ok(!clean.includes('\u2014'), 'em-dash harus kebuang');
assert.ok(clean.includes('santuy aja ygy'), 'teks inti tetep ada: ' + clean);
// em-dash jadi koma, bukan spasi dobel
assert.ok(!/\s,/.test(clean) || clean.match(/[^ ]\s?,/), 'koma nempel bener');
// code block nggak boleh disentuh
const withCode = sanitizeAIOutput('cek ini ya 🔥\n```js\nconst x = a — b; // emoji 💀 di code tetep ada\n```');
assert.ok(withCode.includes('a — b'), 'isi code block harus utuh');
assert.ok(!/🔥|💀/u.test(withCode.split('```')[0]), 'emoji di luar code block kebuang');
const noEmoji = sanitizeAIOutput('teks bersih biasa tanpa apa apa');
assert.strictEqual(noEmoji, 'teks bersih biasa tanpa apa apa');
console.log('✓ util: sanitizeAIOutput buang emoji & em-dash bener');

// ── 8. Auto-reply hardcode (non-AI) ─────────────────────────
const autoreply = require('../src/autoreply');
// contoh user: "dimana mana hatiku senang" → balas senang-senang
const rA = autoreply.tryReply('userA', 'dimana mana hatiku senang', 'g1');
assert.ok(rA && /senang/i.test(rA), 'harus bales senang-senang: ' + rA);
// "lagi apa" → lagi sayang sayangnya
const rB = autoreply.tryReply('userB', 'lagi apa', 'g1');
assert.ok(rB, '"lagi apa" harus dibales: ' + rB);
// "kenapa?" → gapapa kokkk syngg
const rC = autoreply.tryReply('userC', 'kenapa?', 'g1');
assert.ok(rC && /gapapa|nggak ada apa|aman/i.test(rC), 'harus bales gapapa: ' + rC);
// pesan biasa → null (nggak nyampur chat biasa)
assert.strictEqual(autoreply.tryReply('userD', 'tolong bantu bikin fungsi fibonacci', 'g1'), null);
assert.strictEqual(autoreply.tryReply('userE', 'guys gimana cara install arch linux', 'g1'), null);
// cooldown: user nanya lagi dalam <4 detik → null
const again = autoreply.tryReply('userA', 'lagi apa', 'g1');
assert.strictEqual(again, null, 'cooldown harus aktif (userA barusan dibales)');
// disable per-guild → null
autoreply.setEnabled('g2', false);
assert.strictEqual(autoreply.tryReply('userF', 'halo', 'g2'), null, 'guild disabled → nggak bales');
assert.ok(autoreply.tryReply('userG', 'halo', 'g2') === null);
console.log('✓ autoreply: pola, cooldown, dan toggle per-guild bener');

// ── 9. Tanya jam/hari/bulan (non-AI, dinamis) ───────────────
// waktu harusnya real dari Intl zona config — cek format & angka valid
const rJam = autoreply.tryReply('userH', 'jam berapa sekarang', 'g1');
assert.ok(rJam && /\d{1,2}:\d{2}/.test(rJam), 'jam harus format HH:MM: ' + rJam);
const rHari = autoreply.tryReply('userI', 'hari apa', 'g1');
assert.ok(rHari && /Senin|Selasa|Rabu|Kamis|Jumat|Sabtu|Minggu/.test(rHari), 'hari harus nama hari ID: ' + rHari);
const rBulan = autoreply.tryReply('userJ', 'bulan apa', 'g1');
assert.ok(rBulan && /Januari|Februari|Maret|April|Mei|Juni|Juli|Agustus|September|Oktober|November|Desember/.test(rBulan), 'bulan harus nama bulan ID: ' + rBulan);
const rTgl = autoreply.tryReply('userK', 'tanggal berapa', 'g1');
assert.ok(rTgl && /\d{1,2} \w+ \d{4}/.test(rTgl), 'tanggal harus "d bulan yyyy": ' + rTgl);
// kombinasi dua pertanyaan dalam satu pesan
const rKomb = autoreply.tryReply('userL', 'jam berapa sekarang dan hari apa', 'g1');
assert.ok(rKomb && /\d{1,2}:\d{2}/.test(rKomb) && /Senin|Selasa|Rabu|Kamis|Jumat|Sabtu|Minggu/.test(rKomb), 'kombinasi harus berisi jam DAN hari: ' + rKomb);
// bukan pertanyaan waktu → null
assert.strictEqual(autoreply.tryReply('userM', 'jam tangan gue rusak', 'g1'), null, 'bukan tanya jam → diam');
assert.strictEqual(autoreply.tryReply('userN', 'guys hari libur mau ke mana', 'g1'), null, 'bukan tanya hari → diam');
console.log('✓ autoreply: tanya jam/hari/bulan/tanggal dinamis bener');

// ── 10. Variasi reply baru (pola tambahan) ──────────────────
const rGapapa = autoreply.tryReply('userO', 'gapapa', 'g1');
assert.ok(rGapapa && rGapapa.length > 3, '"gapapa" harus dibales: ' + rGapapa);
const rGalau = autoreply.tryReply('userP', 'gue galau banget', 'g1');
assert.ok(rGalau && /cerita|temenin|sabar|dengerin|baca|nulis/i.test(rGalau), 'galau harus dibales empati: ' + rGalau);
const rMakan = autoreply.tryReply('userQ', 'udah makan belum', 'g1');
assert.ok(rMakan && /makan|teratur|udah|belum/i.test(rMakan), '"udah makan" harus dibales: ' + rMakan);
const rSiapa = autoreply.tryReply('userR', 'lo siapa?', 'g1');
assert.ok(rSiapa && /jeeval/i.test(rSiapa), '"lo siapa" harus intro diri: ' + rSiapa);
const rBego = autoreply.tryReply('userS', 'lo bego', 'g1');
assert.ok(rBego && /kasar|santuy|sombong|ikhlas|bego/i.test(rBego), 'kata kasar harus dibales santuy: ' + rBego);
const rBye = autoreply.tryReply('userT', 'bye all', 'g1');
assert.ok(rBye && /bye|take care|jangan|kapan|cabut|mampir/i.test(rBye), 'bye harus dibales: ' + rBye);
const rSad = autoreply.tryReply('userU', 'gue sad banget', 'g1');
assert.ok(rSad && /peluk|cerita|temenin|sedih|manfaat/i.test(rSad), 'sad harus dibales empati: ' + rSad);
// intent baru: math, sapaan, uptime, mager/laper/jomblo/sepi
const rMath = autoreply.tryReply('userV', '12 * 8 = ?', 'g1');
assert.ok(rMath && rMath.includes('96'), 'hitungan harus kejawab: ' + rMath);
const rMathNeg = autoreply.tryReply('userW', 'process.exit(1) = ?', 'g1');
assert.strictEqual(rMathNeg, null, 'injeksi kode via math harus ditolak');
const rGreet = autoreply.tryReply('userX', 'halo', 'g1');
assert.ok(rGreet && /bestie|cuy/i.test(rGreet), 'sapaan harus dibales ramah: ' + rGreet);
const rUptime = autoreply.tryReply('userY', 'umur lo berapa', 'g1');
assert.ok(rUptime && /menit|jam|hari/i.test(rUptime), 'uptime harus kejawab: ' + rUptime);
const rMager = autoreply.tryReply('userZ1', 'mager banget', 'g1');
assert.ok(rMager, '"mager" harus dibales: ' + rMager);
const rLaper = autoreply.tryReply('userZ2', 'laper', 'g1');
assert.ok(rLaper && /makan/i.test(rLaper), '"laper" harus dibales makan: ' + rLaper);
const rJomblo = autoreply.tryReply('userZ3', 'punya pacar gak', 'g1');
assert.ok(rJomblo, '"punya pacar" harus dibales: ' + rJomblo);
const rSepi = autoreply.tryReply('userZ4', 'server ini sepi', 'g1');
assert.ok(rSepi, '"server sepi" harus dibales: ' + rSepi);
const rGN = autoreply.tryReply('userZ5', 'good night', 'g1');
assert.ok(rGN && /tidur|mimpi|begadang|besok|istirahat/i.test(rGN), 'good night harus dibales: ' + rGN);
// total pola harus >= 40 (5 waktu + statis + intent)
assert.ok(autoreply.listPatterns().length >= 40, 'total pola minimal 40: ' + autoreply.listPatterns().length);
console.log('✓ autoreply: variasi baru + intent (math, sapaan jam, uptime, dll) bener');

// ── 11. Spotify resolver (link parse, tanpa network) ────────
const spotify = require('../src/music/spotify');
assert.ok(spotify.parseLink('https://open.spotify.com/track/0VjIjW4GlUZAMYd2vXMi3b'), 'link track harus keparsing');
assert.ok(spotify.parseLink('https://open.spotify.com/playlist/37i9dQZEVXbObFQZ3JLcXt'), 'link playlist harus keparsing');
assert.ok(spotify.parseLink('spotify:album:3sL9Myf7JF1k9TbrXE46ou'), 'URI album harus keparsing');
assert.strictEqual(spotify.parseLink('https://youtube.com/watch?v=abc123'), null, 'link YouTube bukan Spotify');
assert.strictEqual(spotify.parseLink('cari lagu monokrom'), null, 'keyword bukan Spotify');
assert.strictEqual(spotify.parseLink(''), null, 'string kosong bukan Spotify');
console.log('✓ spotify: parsing link track/album/playlist bener');

// ── 12. Embed premium (progress bar, NP embed, durasi) ──────
const { progressBar, parseDurationToSec, nowPlayingEmbed, addedToQueueEmbed } = require('../src/embeds');
assert.ok(progressBar(0).startsWith('‐'), '0% harus kosong: ' + progressBar(0));
assert.ok(progressBar(1).startsWith('▬'), '100% harus penuh: ' + progressBar(1));
assert.strictEqual(parseDurationToSec('3:34'), 214, '3:34 = 214 detik');
assert.strictEqual(parseDurationToSec('1:02:03'), 3723, '1:02:03 = 3723 detik');
assert.strictEqual(parseDurationToSec('live'), null, '"live" bukan durasi');
const npEmbed = nowPlayingEmbed({ title: 'LATHI', author: 'Rodd', duration: '3:15', requestedBy: 'budi', videoId: 'nzudlkXb9P4' }, 60);
const npData = npEmbed.toJSON();
assert.ok(npData.description.includes('LATHI'), 'NP embed harus ada judulnya');
assert.ok(npData.description.includes('1:00 / 3:15'), 'NP embed harus ada progress waktu: ' + npData.description);
assert.ok(npData.thumbnail, 'NP embed harus ada thumbnail');
const addEmbed = addedToQueueEmbed({ title: 'LATHI', duration: '3:15', author: 'Rodd' }, 3, 5, false);
assert.ok(addEmbed.toJSON().author.name.includes('#3'), 'embed queue harus nunjukin posisi');
console.log('✓ embeds: progress bar & NP embed premium bener');

// ── 13. Music resolver — pure function (tanpa network) ───────
// fmtSpotifyDuration & parse link spotify dipakai resolveQuery via spotify module
// cek module music export fungsi baru (moveSong) tanpa jalanin network
const music = require('../src/music');
assert.strictEqual(typeof music.moveSong, 'function', 'music.moveSong harus ada');
assert.strictEqual(typeof music.removeAt, 'function', 'music.removeAt harus ada');
console.log('✓ music: API v2 (moveSong) lengkap');

// ── 14. INTENT DATASET v3 (frasa eksplisit → label intent) ────
// persis konsep "Halo → Greeting": tiap varian sapaan harus kejawab
let uq = 0;
const q = (s) => autoreply.tryReply('u' + (uq++), s, 'g1');
const greetings = ['halo', 'Hello', 'helo', 'Hai', 'haii', 'Aloo', 'alow', 'Pagi', 'Selamat pagi', 'slamat malam', 'assalamualaikum', 'woy', 'yosh', 'good morning', 'sup', 'p'];
for (const g of greetings) {
  const reply = q(g);
  assert.ok(reply, `sapaan "${g}" harus dibales: ` + reply);
}
// frasa varian lain per intent
assert.ok(q('how are you'), 'kabar EN harus dibales');
assert.ok(q('capek banget'), 'capek harus dibales');
assert.ok(q('ngantuk nih'), 'ngantuk harus dibales');
assert.ok(q('pusing'), 'pusing harus dibales');
assert.ok(q('mumet'), 'pusing (sinonim) harus dibales');
assert.ok(q('males banget'), 'mager/males harus dibales');
assert.ok(q('lpr'), 'laper (singkatan) harus dibales');
assert.ok(q('thank you'), 'makasih EN harus dibales');
assert.ok(q('see you'), 'farewell harus dibales');
assert.ok(q('goodnight'), 'goodnight nempel harus dibales');
assert.ok(q('luv u'), 'sayang harus dibales');
assert.ok(q('masih single'), 'pacar/jomblo harus dibales');
assert.ok(q('letsgo'), 'gas harus dibales');
assert.ok(q('hahahaha'), 'tawa harus dibales');
assert.ok(q('wlah'), 'tawa (varian) harus dibales');
// longest-match: "selamat malam" harus menang atas "malam" (sama intent greeting — ok), 
// tapi "udah makan belum" harus menang atas "makan"-umum → tetep intent udah-makan
const rMkn = q('udah makan belum');
assert.ok(rMkn && /udah|belom|belum|makan bareng|teratur/i.test(rMkn), 'udah makan harus dibales seputar makan: ' + rMkn);
// contains-mode: "bego" di tengah kalimat tetep kejawab (insult)
const rIns = q('dasar lo bego banget sih');
assert.ok(rIns && /kasar|santuy|sombong|ikhlas|bego|cuma santuy/i.test(rIns), 'insult contains harus kejawab: ' + rIns);
// prefix-mode nggak nyampur: "halogen lampu gue rusak" jangan dibales greeting
assert.strictEqual(q('halogen lampu gue rusak'), null, 'prefix boundary: halogen ≠ halo');
assert.strictEqual(q('sorenya capek banget di jalan'), null, 'prefix boundary: sorenya ≠ sore');
// pesan serius → null
assert.strictEqual(q('cara install arch linux di virtualbox'), null, 'pesan serius harus diem');
// stats dataset
const stats = autoreply.intentStats();
assert.ok(stats.totalPhrases >= 300, 'dataset minimal 300 frasa: ' + stats.totalPhrases);
assert.ok(stats.totalIntents >= 35, 'dataset minimal 35 intent: ' + stats.totalIntents);
console.log(`✓ autoreply: INTENT DATASET (${stats.totalPhrases} frasa, ${stats.totalIntents} intent) bener`);

// ── 15. GAME ENGINE — 3 game duel berdua ─────────────────────
const games = require('../src/games');

// TicTacToe: menang baris, kolom, diagonal, seri, dan null kalau belum ada
assert.strictEqual(games.tttCheck(['X','X','X',null,null,null,null,null,null]).winner, 'X', 'TTT baris X harus menang');
assert.deepStrictEqual(games.tttCheck(['X','X','X',null,null,null,null,null,null]).line, [0,1,2]);
assert.strictEqual(games.tttCheck(['O',null,'X','O',null,'X','O',null,null]).winner, 'O', 'TTT kolom O harus menang');
assert.strictEqual(games.tttCheck(['X',null,'O','X',null,'O','X',null,null]).winner, 'X', 'TTT diagonal harus menang');
assert.strictEqual(games.tttCheck(['X','X','O','O','X','X','X','O','O']).draw, true, 'TTT papan penuh tanpa garis = seri');
assert.strictEqual(games.tttCheck(Array(9).fill(null)), null, 'TTT papan kosong → null');
assert.strictEqual(games.tttCheck(['X','X',null,'O','O',null,null,null,null]), null, 'TTT 2-in-a-row bukan menang');

// Connect4: drop jatuh ke bawah, kolom penuh ditolak
const grid = games.c4NewGrid();
assert.strictEqual(grid.length, games.c4Cols, 'C4 grid 7 kolom');
const d1 = games.c4Drop(grid, 3, 'R');
assert.ok(d1.ok && d1.row === 0, 'chip pertama jatuh ke row 0');
games.c4Drop(grid, 3, 'Y');
const d3 = games.c4Drop(grid, 3, 'R');
assert.ok(d3.ok && d3.row === 2, 'chip ketiga menumpuk di row 2');
const fullCol = Array.from({ length: 7 }, () => Array(6).fill('R'));
assert.ok(!games.c4Drop(fullCol, 0, 'Y').ok, 'kolom penuh ditolak');

// Connect4: deteksi 4 sejajar — horizontal, vertikal, diagonal, dan anti-false-positive
const gH = games.c4NewGrid();
for (let c = 0; c < 4; c++) games.c4Drop(gH, c, 'R');
assert.strictEqual(games.c4Check(gH, 3, 0).winner, 'R', 'C4 horizontal 4 = menang');
const gV = games.c4NewGrid();
for (let i = 0; i < 4; i++) games.c4Drop(gV, 2, 'Y');
assert.strictEqual(games.c4Check(gV, 2, 3).winner, 'Y', 'C4 vertikal 4 = menang');
// diagonal: perlu tumpukan kolom bertingkat — kolom 0 setinggi 4, kolom 1 setinggi 3, kolom 2 setinggi 2, kolom 3 setinggi 1
// chip 'R' di puncak tiap kolom membentuk diagonal (0,3),(1,2),(2,1),(3,0)
const gD = games.c4NewGrid();
const heights = [4, 3, 2, 1];
for (let col = 0; col < 4; col++) {
  for (let h = 0; h < heights[col]; h++) {
    games.c4Drop(gD, col, h === heights[col] - 1 ? 'R' : 'Y'); // puncak R, sisanya penyangga Y
  }
}
assert.strictEqual(games.c4Check(gD, 0, 3).winner, 'R', 'C4 diagonal turun 4 = menang');
// 3 chip horizontal = belum menang
const g3 = games.c4NewGrid();
for (let c = 0; c < 3; c++) games.c4Drop(g3, c, 'R');
assert.strictEqual(games.c4Check(g3, 2, 0), null, 'C4 3 chip = belum menang');
assert.strictEqual(games.c4Check(games.c4NewGrid(), 0, 0), null, 'C4 grid kosong → null');

// Tebak Kata: hit, salah, nyawa, solved, tampilan
// Word bank v2: 300+ kata, semua lowercase a-z+spasi, unik, ada hint
assert.ok(games.WORD_BANK.length >= 300, 'word bank minimal 300 kata: ' + games.WORD_BANK.length);
{
  const seen = new Set();
  for (const w of games.WORD_BANK) {
    assert.ok(w.word && w.hint, 'word & hint wajib: ' + w.word);
    assert.ok(/^[a-z ]+$/.test(w.word.toLowerCase()), 'hanya a-z + spasi: ' + w.word);
    const key = w.word.toLowerCase();
    assert.ok(!seen.has(key), 'kata duplikat: ' + w.word);
    seen.add(key);
    assert.ok(w.word.replace(/ /g, '').length >= 3, 'kata minimal 3 huruf: ' + w.word);
    assert.ok(w.word.replace(/ /g, '').length <= 13, 'kata maksimal 13 huruf (biar layar muat): ' + w.word);
  }
}
const st = { word: 'kopi', hint: 'x', revealed: [], misses: [], lives: { u1: 3, u2: 3 } };
const rK = games.tebakGuess(st, 'u1', 'k');
assert.ok(rK.hit && !rK.solved, 'huruf k hit tapi belum solved');
assert.ok(/K/.test(rK.display), 'display harus nunjukin K kebuka');
assert.ok(/○/.test(rK.display), 'huruf lain masih tertutup');
assert.ok(games.tebakGuess(st, 'u1', 'o').hit, 'huruf o hit');
const rX = games.tebakGuess(st, 'u2', 'z');
assert.ok(!rX.hit && st.lives.u2 === 2, 'salah tebak = nyawa berkurang jadi 2');
assert.ok(games.tebakGuess(st, 'u1', 'z').repeated, 'huruf SALAH gak bisa ditebak ulang (anti nyawa kebakar)');
assert.ok(st.misses.includes('z') && st.misses.length === 1, 'misses tercatat sekali');
assert.ok(games.tebakGuess(st, 'u2', 'k').repeated, 'huruf yang udah kebuka ditolak');
assert.ok(games.tebakGuess(st, 'u2', '5').invalid, 'tebakan angka = invalid');
assert.ok(games.tebakGuess(st, 'u2', 'p').hit, 'p hit, belum solved');
const rI = games.tebakGuess(st, 'u1', 'i');
assert.ok(rI.hit && rI.solved, 'huruf terakhir = solved!');
// display kata dengan spasi: huruf 'susu' masih tertutup
const st2 = { word: 'kopi susu', hint: 'x', revealed: ['k','o','p','i'], misses: [], lives: {} };
assert.ok(/○/.test(games.tebakDisplay(st2)), 'huruf susu belum kebuka = ada ○');
// word bank & tebakNew valid
assert.ok(games.WORD_BANK.length >= 25, 'bank kata minimal 25: ' + games.WORD_BANK.length);
for (const e of games.WORD_BANK) assert.ok(/^[a-z ]{3,}$/.test(e.word), 'kata harus lowercase huruf+spasi: ' + e.word);
const nb = games.tebakNew();
assert.ok(nb.word && nb.hint && Array.isArray(nb.revealed) && nb.revealed.length === 0, 'tebakNew state valid (array, persist-safe)');
assert.ok(Array.isArray(nb.misses) && nb.misses.length === 0, 'tebakNew misses array valid');

// State manager: newGame, getGame, nextTurn, clearGame, expired
const g1 = games.newGame('ch1', 'ttt', 'pA', 'pB');
assert.ok(g1.gameId && g1.players[0] === 'pA' && g1.state.board.every((c) => c === null), 'newGame ttt valid');
assert.ok(g1.turn === 0 || g1.turn === 1, 'giliran random valid');
assert.strictEqual(games.getGame('ch1').gameId, g1.gameId, 'getGame balikin game yang sama');
const turnBefore = games.getGame('ch1').turn; // simpen dulu — nextTurn mutasi in-place
games.nextTurn(g1);
assert.strictEqual(games.getGame('ch1').turn, (turnBefore + 1) % 2, 'nextTurn ganti giliran (persisted)');
assert.ok(!games.isExpired(games.getGame('ch1')), 'game baru belum expired');
const aged = { ...games.getGame('ch1'), updatedAt: Date.now() - 16 * 60 * 1000 };
assert.ok(games.isExpired(aged), 'game 16 menit idle = expired');
games.clearGame('ch1');
assert.strictEqual(games.getGame('ch1'), null, 'clearGame bersihin channel');

// ttt play-through penuh: pA menang diagonal (paksa pA mulai — giliran asli random)
const g2 = games.newGame('ch2', 'ttt', 'pA', 'pB');
g2.turn = 0;
// jalanin 5 langkah: pA(0) pB(1) pA(4) pB(2) pA(8) → diagonal 0,4,8
let winner = null;
const moves = [0, 1, 4, 2, 8];
for (const cellIdx of moves) {
  const isP1 = g2.turn === 0;
  g2.state.board[cellIdx] = isP1 ? 'X' : 'O';
  const res = games.tttCheck(g2.state.board);
  if (res?.winner) { winner = isP1 ? 'pA' : 'pB'; break; }
  games.nextTurn(g2);
}
assert.strictEqual(winner, 'pA', 'play-through: pA harus menang diagonal');
console.log('✓ games: engine TicTacToe + Connect4 + Tebak Kata bener');

// ── 16. DUEL QUIZ — bank soal + engine ──────────────────────
const quiz = require('../src/games/quiz');
const { QUIZ_BANK } = require('../src/games/quiz-bank');

// bank: 236+ soal, kategori seimbang (≥76 tiap kategori), opsi unik, matematika eval-verified
assert.ok(QUIZ_BANK.length >= 230, 'bank quiz minimal 230 soal: ' + QUIZ_BANK.length);
for (const cat of ['umum', 'matematika', 'english']) {
  assert.ok(QUIZ_BANK.filter((q) => q.cat === cat).length >= 75, cat + ' minimal 75 soal');
}
const quizIds = new Set(QUIZ_BANK.map((q) => q.id));
assert.strictEqual(quizIds.size, QUIZ_BANK.length, 'id soal unik semua');
for (const q of QUIZ_BANK) {
  assert.ok(q.wrong.length === 3 && !q.wrong.includes(q.a), 'pengecoh valid: ' + q.id);
  assert.strictEqual(new Set([q.a, ...q.wrong]).size, 4, 'opsi unik: ' + q.id);
}
for (const q of QUIZ_BANK.filter((x) => x.check)) {
  assert.strictEqual(q.a, String(eval(q.check)), 'matematika benar: ' + q.q);
}
// draw: correctIdx konsisten di 4 kategori
for (const cat of ['umum', 'matematika', 'english', 'campur']) {
  for (const q of quiz.quizDraw(cat, 10)) {
    assert.ok(q.options.length === 4 && q.options[q.correctIdx] === q.a, 'draw konsisten: ' + q.id);
  }
}
// giliran alternating + pemenang regular
const qst = quiz.quizNew(['pA', 'pB'], 'campur', 0);
assert.strictEqual(quiz.quizPlayerAt(qst, 9), 'pB', 'soal 10 buat pB');
for (let i = 0; i < 10; i++) {
  const q = quiz.quizCurrent(qst);
  quiz.quizAnswer(qst, quiz.quizPlayerAt(qst, i) === 'pA' ? q.correctIdx : (q.correctIdx + 1) % 4);
}
assert.ok(qst.over && quiz.quizWinner(qst) === 'pA' && qst.scores.pB === 0, 'pA menang 5-0');
// seri → sudden death → maks 3 pasang extra, abis itu berhenti seri (winner null)
const qsd = quiz.quizNew(['pA', 'pB'], 'campur', 0);
let guardSd = 0;
while (!qsd.over && guardSd++ < 40) {
  const q = quiz.quizCurrent(qsd);
  if (!q) break;
  quiz.quizAnswer(qsd, q.correctIdx); // dua-duanya bener → sudden death jalan sampai cap
}
assert.ok(qsd.over, 'quiz pasti berhenti (cap 3 pasang sudden death)');
assert.ok(qsd.suddenDeath, 'sudden death sempat nyala');
assert.strictEqual(quiz.quizWinner(qsd), null, 'dua-duanya bener terus → seri');
assert.strictEqual(qsd.questions.length, 16, '10 regular + 6 sudden death = 16');
console.log(`✓ games: Duel Quiz (bank ${QUIZ_BANK.length} + sudden death cap) bener`);

console.log('\n🎉 SEMUA TEST LULUS — logika bot solid bestie!');
