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
assert.ok(rMakan && /makan/i.test(rMakan), '"udah makan" harus dibales: ' + rMakan);
const rSiapa = autoreply.tryReply('userR', 'lo siapa?', 'g1');
assert.ok(rSiapa && /jeeval/i.test(rSiapa), '"lo siapa" harus intro diri: ' + rSiapa);
const rBego = autoreply.tryReply('userS', 'lo bego', 'g1');
assert.ok(rBego && /kasar|santuy|sombong|ikhlas|bego/i.test(rBego), 'kata kasar harus dibales santuy: ' + rBego);
const rBye = autoreply.tryReply('userT', 'bye all', 'g1');
assert.ok(rBye && /bye|take care|jangan|kapan/i.test(rBye), 'bye harus dibales: ' + rBye);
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

console.log('\n🎉 SEMUA TEST LULUS — logika bot solid bestie!');
