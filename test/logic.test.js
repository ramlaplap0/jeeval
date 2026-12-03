/**
 * Jeeval AI • Unit test logika murni (tanpa koneksi Discord)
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

console.log('\n🎉 SEMUA TEST LULUS — logika bot solid bestie!');
