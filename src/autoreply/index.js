/**
 * jeeval • Auto-reply v3 — INTENT DATASET (100% TANPA AI)
 * Tiap frasa dipetakan eksplisit ke label intent (kayak "halo → greeting"),
 * tiap intent punya bank balasan. Bot jadi "ngerti" banyak ekspresi.
 * Dipasang SEBELUM trigger AI di messageCreate — jawaban instan, gratis, nggak makan credit.
 * Intent dinamis (non-AI): waktu (jam/hari/bulan), hitungan, umur bot, sapaan sesuai jam.
 * Enabled per-guild via /autoreply (default: on).
 */
const config = require('../config');
const { readJSON, writeJSON } = require('../store');

const AUTOREPLY_FILE = 'autoreply.json'; // { guildId: { enabled: true } }

function isEnabled(guildId) {
  const db = readJSON(AUTOREPLY_FILE, {});
  return db[guildId]?.enabled !== false; // default ON
}

function setEnabled(guildId, enabled) {
  const db = readJSON(AUTOREPLY_FILE, {});
  if (!db[guildId]) db[guildId] = {};
  db[guildId].enabled = enabled;
  writeJSON(AUTOREPLY_FILE, db);
  return enabled;
}

const pick = (arr) => arr[Math.floor(Math.random() * arr.length)];

// ── Info waktu (non-AI: Intl + zona waktu dari config, default Asia/Jakarta) ──
const TZ_LABELS = { 'Asia/Jakarta': 'WIB', 'Asia/Makassar': 'WITA', 'Asia/Jayapura': 'WIT' };

function timeInfo() {
  const tz = config.TIMEZONE || 'Asia/Jakarta';
  const now = new Date();
  const fmt = (opts) => new Intl.DateTimeFormat('id-ID', { timeZone: tz, ...opts }).format(now);
  return {
    time: fmt({ hour: '2-digit', minute: '2-digit', hour12: false }).replace('.', ':'),
    day: fmt({ weekday: 'long' }),
    month: fmt({ month: 'long' }),
    date: fmt({ day: 'numeric', month: 'long', year: 'numeric' }),
    year: fmt({ year: 'numeric' }),
    tzLabel: TZ_LABELS[tz] || ''
  };
}

/** Pola pertanyaan waktu → bagian jawaban yang diminta user */
const TIME_RULES = [
  { re: /\b(?:jam|pukul)\s*(?:berapa|brp|brapa|apa)\b/i, kind: 'time', sample: 'jam berapa sekarang' },
  { re: /\bhari\s*(?:apa|ini\s*apa|ap)\b/i, kind: 'day', sample: 'hari apa sekarang' },
  { re: /\bbulan\s*(?:apa|berapa|brp|ap)\b/i, kind: 'month', sample: 'bulan apa sekarang' },
  { re: /\btanggal\s*(?:berapa|brp|brapa)\b/i, kind: 'date', sample: 'tanggal berapa sekarang' },
  { re: /\btahun\s*(?:berapa|brp|brapa)\b/i, kind: 'year', sample: 'tahun berapa sekarang' }
];

const TIME_REPLY_TEMPLATES = [
  'sekarang {info} bestie',
  'nih bestie: {info}',
  'gue cek jam dulu ya... oke, {info} bestie',
  '{info} cuy, gitu aja kok di tanya',
  '{info} bestie - lengkap kan?',
  'absen dulu: {info} bestie',
  'ting!* {info} cuy'
];

/** Cek apakah pesan nanya waktu. return jawaban string, atau null. */
function tryTimeReply(text) {
  const t = String(text || '').trim();
  const info = timeInfo();
  const parts = [];
  const seen = new Set();
  const FRAGMENTS = {
    time: `jam ${info.time} ${info.tzLabel}`.trim(),
    day: `hari ${info.day}`,
    month: `bulan ${info.month}`,
    date: `tanggal ${info.date}`,
    year: `tahun ${info.year}`
  };
  for (const r of TIME_RULES) {
    if (r.re.test(t) && !seen.has(r.kind)) {
      seen.add(r.kind);
      parts.push(FRAGMENTS[r.kind]);
    }
  }
  if (!parts.length) return null;
  const infoStr = parts.join(', ').replace(/\s+/g, ' ');
  return pick(TIME_REPLY_TEMPLATES).replace('{info}', infoStr);
}

// ── INTENT dinamis: sapaan sesuai waktu (non-AI) ──
function greetingByTime() {
  const h = Number(new Intl.DateTimeFormat('en-GB', { timeZone: config.TIMEZONE || 'Asia/Jakarta', hour: '2-digit', hour12: false }).format(new Date()));
  if (h >= 4 && h < 11) return { kind: 'pagi', label: 'pagi' };
  if (h < 15) return { kind: 'siang', label: 'siang' };
  if (h < 18) return { kind: 'sore', label: 'sore' };
  return { kind: 'malam', label: 'malam' };
}

const GREETING_TEMPLATES = {
  pagi: ['met pagi bestie, semoga hari lo seger ya', 'pagi cuy! udah sarapan belum?', 'met pagi bestie, gaskeun harinya'],
  siang: ['met siang bestie, jangan lupa makan siang yah', 'siang bestie, sibuk apa nih?', 'met siang cuy, tetep semangat ya'],
  sore: ['met sore bestie, sambil ngopi santuy', 'sore cuy, udah pada balik kerja/belajar?', 'met sore bestie, tinggalin kabar dong'],
  malam: ['met malam bestie, jangan begadang terus ya', 'malam cuy, sambil rebahan santuy nih', 'met malam bestie, tidur jangan ke larut']
};

// ── INTENT dinamis: hitungan sederhana (non-AI, aman: cuma +-*/) ──
const MATH_RE = /^(-?[\d.,]+(?:\s*[-+*/x×÷]\s*[\d.,]+)+)\s*=\s*\??$/i;

function tryMathReply(text) {
  const m = String(text || '').replace(/\s+/g, ' ').trim().match(MATH_RE);
  if (!m) return null;
  const expr = m[1].replace(/[x×]/gi, '*').replace(/[÷]/gi, '/').replace(/,/g, '.');
  if (!/^[-+*/. 0-9]+$/.test(expr)) return null; // safety: cuma digit & operator
  try {
    const val = Function(`"use strict";return (${expr})`)(); // eval terkontrol
    if (typeof val !== 'number' || !isFinite(val)) return null;
    const nice = Math.round(val * 1e6) / 1e6;
    return pick([
      `itu ${nice} bestie, gue hitung bener nih`,
      `jay bangan... ${nice} cuy`,
      `hasilnya ${nice} bestie, gue cepet kan?`,
      `${nice} dong bestie, calculator kece gue`
    ]);
  } catch {
    return null;
  }
}

// ── INTENT dinamis: umur/uptime bot ──
function uptimeInfo() {
  const sec = Math.floor(process.uptime());
  const d = Math.floor(sec / 86400), h = Math.floor((sec % 86400) / 3600), m = Math.floor((sec % 3600) / 60);
  const parts = [];
  if (d) parts.push(`${d} hari`);
  if (h) parts.push(`${h} jam`);
  parts.push(`${m} menit`);
  return parts.join(' ');
}

// ════════════════════════════════════════════════════════════════════
// INTENT DATASET — frasa eksplisit → label intent
// Persis konsep "Halo → Greeting, Aloo → Greeting, Pagi → Greeting".
// mode 'contains' = boleh nongol di tengah kalimat; sisanya di-match dari
// awal pesan dengan word-boundary, biar nggak nyampur chat serius.
// ════════════════════════════════════════════════════════════════════
const INTENT_DATASET = [];

function addPhrases(intent, phrases, mode) {
  for (const p of phrases) INTENT_DATASET.push({ phrase: p, intent, mode: mode || 'prefix' });
}

// — Greeting (sapaan — dibales sesuai jam server) —
addPhrases('greeting', [
  'halo', 'haloo', 'halooo', 'hallo', 'halloo', 'hello', 'helloo', 'helo', 'heloo',
  'hai', 'haii', 'haiii', 'hi', 'hii', 'hiii', 'hey', 'heyy', 'heyyy',
  'oi', 'oii', 'oy', 'oyy', 'yo', 'yoo', 'yow', 'yosh', 'woy',
  'alo', 'aloo', 'alooo', 'alow', 'aloow', 'ola', 'aloha', 'hallo guys', 'hi guys',
  'p', 'sup', 'pagi', 'siang', 'sore', 'malam', 'mlm', 'was', 'wass', 'wassalam',
  'met pagi', 'met siang', 'met sore', 'met malam', 'met pagi guys',
  'selamat pagi', 'selamat siang', 'selamat sore', 'selamat malam',
  'slamat pagi', 'slamat siang', 'slamat sore', 'slamat malam',
  'assalamualaikum', 'asalamualaikum', 'assalammualaikum', 'salam',
  'good morning', 'good afternoon', 'good evening', 'gud morning'
]);

// — Smalltalk: kegiatan & lokasi bot —
addPhrases('lagi-apa', ['lagi apa', 'lg apa', 'lagi ap', 'lg ap', 'lagi ngapain', 'lg ngapain', 'lagi doing apa']);
addPhrases('lagi-dimana', ['lagi di mana', 'lagi dimana', 'lg dmn', 'lagi dmn', 'lg di mana', 'lagi dmna', 'lo dimana', 'lo di mana']);
addPhrases('dimana-mana', ['dimana mana', 'di mana mana', 'dimanamana', 'di manamana'], 'contains');

// — Emosi & suasana hati —
addPhrases('kenapa', ['kenapa', 'kenape', 'knpa', 'knp', 'why']);
addPhrases('gapapa', ['gapapa', 'gpp', 'gak apa apa', 'nggak ada apa apa', 'ga ada apa apa', 'gak papa']);
addPhrases('kabar', ['apa kabar', 'apa kbr', 'gimana kabarnya', 'gmn kbr', 'gmn kabarnya', 'kabar gimana', 'kabar lo', 'kabar kamu', 'kabarmu', 'how are you', 'how are u', 'how r u']);
addPhrases('sad', ['gue sad', 'aku sad', 'gua sad', 'sedih', 'sedih banget', 'gue sedih', 'aku sedih', 'nangis', 'nangisan', 'im sad']);
addPhrases('galau', ['galau', 'gue galau', 'aku galau', 'lagi galau', 'galau banget']);
addPhrases('rindu', ['rindu', 'gue rindu', 'aku rindu', 'kangen', 'kangen banget', 'rindu banget']);
addPhrases('capek', ['capek', 'capai', 'letih', 'penat', 'lelah', 'capek banget', 'gue capek', 'aku capek', 'tired']);
addPhrases('bosan', ['bosan', 'bosen', 'boring', 'bosan nih', 'bosen nih', 'bosan banget']);
addPhrases('ngantuk', ['ngantuk', 'ngantuk banget', 'sleepy', 'ngantuk nih', 'mau tidur', 'sleepy nih']);
addPhrases('pusing', ['pusing', 'pusing banget', 'mumet', 'mumet nih', 'dizzy', 'headache']);
addPhrases('mager', ['mager', 'males', 'males banget', 'mls', 'malas', 'lazy']);
addPhrases('laper', ['laper', 'lapar', 'laper banget', 'hungry', 'lpr', 'laper nih', 'starving']);
addPhrases('semangat', ['semangat', 'smgt', 'fighting', 'fyt', 'stay strong', 'jangan menyerah']);

// — Sosial: kabar, makan, pamit, maaf —
addPhrases('udah-makan', ['udah makan', 'udh makan', 'sudah makan', 'udah makan belum', 'mkn udah', 'udah makan gak', 'udah makan ga']);
addPhrases('makasih', ['makasih', 'makasi', 'mksh', 'makasih ya', 'terima kasih', 'thanks', 'thank you', 'thankyou', 'thx', 'thks', 'ty', 'tengkyu', 'tq', 'tysm']);
addPhrases('maaf', ['maaf', 'sorry', 'srry', 'maap', 'sori', 'my bad', 'mnh', 'apologize']);
addPhrases('tes', ['tes', 'test', 'tess', 'testing', 'tes tes', 'cek', 'ping me']);
addPhrases('siapa', ['lo siapa', 'lu siapa', 'loe siapa', 'kamu siapa', 'km siapa', 'siapa lo', 'siapa kamu', 'who are you', 'who r u', 'who u']);
addPhrases('bisa-apa', ['lo bisa apa', 'lu bisa apa', 'kamu bisa apa', 'lo bisa', 'lu bisa', 'what can you do']);
addPhrases('umur', ['umur lo', 'umur kamu', 'umur bot', 'berapa umur', 'lo umur', 'umur', 'how old are you']);

// — Pujian & kata kasar —
addPhrases('pujian', ['keren', 'keren banget', 'mantap', 'mantul', 'top', 'gokil', 'nice', 'gg', 'anjay', 'anjim', 'wih', 'mantap bet', 'gila keren', 'amazing', 'awesome']);
addPhrases('insult', ['bego', 'bodoh', 'dongo', 'goblok', 'tolol', 'geblek', 'idiot'], 'contains');

// — Pamit & tidur —
addPhrases('farewell', ['bye', 'byee', 'bubye', 'good bye', 'goodbye', 'cabut', 'pp', 'udah dulu', 'udahan', 'see you', 'see u', 'gtg', 'metu', 'goodbye all']);
addPhrases('good-night', ['good night', 'goodnight', 'gn', 'met tidur', 'selamat tidur', 'sleep well', 'sleep tight', 'sensus', 'census', 'gn guys']);

// — Sayang-sayangan —
addPhrases('sayang', ['aku sayang', 'aku cinta', 'gue sayang', 'gue cinta', 'i love you', 'i love u', 'love you', 'love u', 'luv u', 'sayang banget', 'sayang bgt', 'ily']);
addPhrases('bucin', ['bucin', 'bucin banget', 'gue bucin', 'bucin mode', 'bucin sekali']);
addPhrases('cinta-lo', ['cinta lo', 'love gue', 'cinta gue'], 'contains');
addPhrases('pacar', ['punya pacar', 'punya gebetan', 'punya crush', 'jomblo', 'jomblo ya', 'single', 'masih single', 'gak punya pacar', 'ga punya pacar']);

// — Reaksi & seru-seruan —
addPhrases('tawa', ['wkwk', 'wkwkwk', 'wkwkwkwk', 'wkwkwkwkwk', 'haha', 'hahaha', 'hahahaha', 'hehe', 'hehehe', 'hihi', 'hihihi', 'lol', 'lmao', 'awikwok', 'kwkw', 'kwkwkwk', 'xixi', 'wlah']);
addPhrases('gas', ['gas', 'gaskeun', 'gaskeunn', 'gaspol', 'gas gan', 'yuk', 'kuy', 'ayo', 'lets go', 'letsgo', 'gass']);
addPhrases('sip', ['sip', 'oke', 'ok', 'okeh', 'okay', 'siap', 'yes', 'yesss', 'yoi', 'hore', 'noted', 'oke dah', 'sip dah', 'okee']);
addPhrases('gimana', ['gimana', 'gmn', 'gimana nih', 'gimana tuh', 'how about']);

// — Ultah —
addPhrases('ultah', ['happy birthday', 'happy bday', 'happy ultah', 'selamat ultah', 'ultah', 'met ultah', 'many many returns', 'happy birthday guys']);

// — Server —
addPhrases('sepi', ['server ini mati', 'server ini sepi', 'server dead', 'server sepi', 'sepi banget', 'sepi nih', 'dead server'], 'contains');

// ══════════════════════════════════════════════════════════════
// EXPANSION v4 — obrolan harian: intent baru, frasa nyata yang
// orang beneran ngetik. Tanpa kombinasi sintetis.
// ══════════════════════════════════════════════════════════════

// — Cuaca —
addPhrases('hujan', ['hujan', 'ujan', 'hujan turun', 'gerimis', 'hujan banget', 'hujan nih', 'hujan turun nih'], 'contains');
addPhrases('panas', ['panas', 'gerah', 'panas banget', 'panas nih', 'gerah nih', 'panas bgt'], 'contains');
addPhrases('dingin', ['dingin', 'sejuk', 'dingin banget', 'dingin nih', 'dingin bgt'], 'contains');

// — Makan & minum —
addPhrases('jajan', ['jajan', 'jajan yuk', 'mau jajan', 'mw jajan', 'jajan ga', 'jajan gak', 'jajanan', 'japan yuk', 'japan ga']);
addPhrases('ngopi', ['ngopi', 'ngopi yuk', 'kopi dulu', 'mau kopi', 'mw kopi', 'ngopi ga', 'ngopi gak', 'kopidulu', 'mau ngopi', 'mw ngopi']);
addPhrases('sarapan', ['sarapan', 'sarapan apa', 'udah sarapan', 'sarapan belum', 'udh sarapan', 'sarapan ap']);
addPhrases('makan-malam', ['makan malam', 'mkn mlm', 'dinner apa', 'dinner ap', 'mau dinner', 'mw dinner', 'dinner ga']);
addPhrases('masak', ['masak', 'masak apa', 'masak apa ya', 'gue masak', 'aku masak', 'masak ap', 'mau masak', 'mw masak']);
addPhrases('minum', ['haus', 'haus nih', 'haus banget', 'minum dulu', 'mau minum', 'mw minum', 'ngisep dulu', 'es teh dulu', 'thirsty nih', 'minum ga']);

// — Aktivitas harian —
addPhrases('nugas', ['nugas', 'nugas nih', 'nugel', 'tugas nih', 'tugas banyak', 'kerjain tugas', 'deadline', 'deadline nih', 'nugas parah']);
addPhrases('kerja', ['kerja', 'kerja nih', 'kerjaan', 'kerjaan numpuk', 'lembur', 'lembur nih', 'pulang kerja', 'overtime', 'kerjaan nih']);
addPhrases('sekolah', ['sekolah', 'skolah', 'sekolah nih', 'pulang sekolah', 'eskul', 'les', 'les apa', 'ikut les', 'mau les']);
addPhrases('kuliah', ['kuliah', 'kuliah nih', 'masuk kuliah', 'pulang kuliah', 'skripsi', 'skripsi nih', 'kerja skripsi', 'thesis', 'sks nih']);
addPhrases('libur', ['libur', 'libur nih', 'liburan', 'weekend', 'weekend nih', 'mau libur', 'mw libur', 'libur ga', 'libur gak']);
addPhrases('main-game', ['main', 'main game', 'main ga', 'main gak', 'mau main', 'mw main', 'main yuk', 'push rank', 'mabar', 'mabar yuk', 'mabar ga', 'gas mabar', 'gaskeun main', 'rank']);
addPhrases('nonton', ['nonton', 'mau nonton', 'mw nonton', 'nonton apa', 'nonton ap', 'nonton yuk', 'nonton ga', 'nntn apa']);
addPhrases('dengerin-musik', ['dengerin musik', 'puter lagu', 'putar lagu', 'mau lagu', 'mw lagu', 'musik apa', 'lagu apa', 'lagu ap', 'music on', 'mau musik']);
addPhrases('rebahan', ['rebahan', 'rebah', 'rebes', 'rebah nih', 'mau rebahan', 'mw rebahan', 'rebahan mode', 'rebahan ga', 'lagi rebahan', 'lg rebahan', 'lagi rebah', 'lagi rebes', 'rebahan nih']);
addPhrases('jalan-jalan', ['jalan', 'jalan yuk', 'mau jalan', 'mw jalan', 'jalan ga', 'jln yuk', 'nongkrong', 'nongkrong yuk', 'nongki', 'nongki yuk', 'jalan-jalan', 'jjn yuk', 'jalan jalan']);
addPhrases('olahraga', ['olahraga', 'olrg', 'workout', 'gym', 'gym nih', 'mau gym', 'mw gym', 'jogging', 'lari pagi', 'gym ga']);
addPhrases('kerja-bakti', ['kerja bakti', 'kerja bakti nih', 'gotong royong', 'kerjabakti'], 'contains');

// — Kondisi badan —
addPhrases('sakit', ['sakit', 'sakit nih', 'gue sakit', 'aku sakit', 'ga enak badan', 'gak enak badan', 'gk enak badan', 'demam', 'demam nih', 'flu', 'flu nih', 'batuk', 'batuk nih', 'meriang', 'im sick']);
addPhrases('sakit-gigi', ['sakit gigi', 'gigi sakit', 'toothache'], 'contains');
addPhrases('sakit-kepala', ['sakit kepala', 'kepala sakit', 'migrain', 'migren', 'kepala pusing'], 'contains');
addPhrases('perut', ['perut', 'perut nih', 'perut sakit', 'kembung', 'begah', 'perut kembung', 'perut melilit'], 'contains');
addPhrases('wc', ['wc', 'wc dulu', 'ke wc', 'mau wc', 'mw wc', 'bsr', 'bsr dulu', 'buang air', 'toilet dulu', 'ke toilet', 'wc ga']);
addPhrases('tidur', ['tidur', 'tidur yuk', 'mau tidur', 'mw tidur', 'tidur ga', 'tdr yuk', 'sleep yuk', 'mau sleep', 'tdr dulu']);
addPhrases('bangun', ['bangun', 'baru bangun', 'bangun tidur', 'jwu', 'baru jwu', 'jwu nih', 'bangun tidur nih']);
addPhrases('insomnia', ['susah tidur', 'susah tdr', 'gak bisa tidur', 'ga bisa tidur', 'gk bisa tidur', 'nggak bisa tidur', 'gabisa tidur', 'gabisa tdr', 'susah bobok', 'susah turu', 'gak bisa bobok', 'ga bisa bobok', 'gabisa bobok', 'gabisa turu', 'susah sleep', 'gak bisa sleep', 'ga bisa sleep', 'nggak bisa sleep', 'gabisa sleep', 'cant sleep', 'insomnia', 'insomnia nih', 'susah tidur nih', 'susah tdr nih', 'susah bobok nih', 'susah turu nih', 'susah tidur bgt', 'susah tidur banget', 'gak bisa tidur bgt', 'ga bisa tidur banget', 'susah tidur parah', 'gak bisa tidur parah', 'ga bisa tidur parah', 'nggak bisa tidur banget'], 'contains');

// — Mood & reaksi —
addPhrases('kaget', ['kaget', 'kaggt', 'anjrit', 'anjas', 'shocked', 'terkejut'], 'contains');
addPhrases('kesal', ['kesal', 'kesl', 'muak', 'badmood', 'bad mood', 'badmood nih', 'mood jelek', 'mood drop', 'kesal nih', 'kesal banget']);
addPhrases('konyel', ['konyel', 'nyelekit', 'nyindir', 'sarkas', 'konyel nih'], 'contains');
addPhrases('geram', ['geram', 'geram nih', 'grm', 'muak banget', 'amukan', 'geram banget'], 'contains');
addPhrases('kecewa', ['kecewa', 'kcwa', 'kecewa nih', 'kecewa banget', 'disappointed', 'kecewa bgt'], 'contains');
addPhrases('lega', ['lega', 'lega nih', 'alhamdulillah lega', 'hosh', 'fuuh', 'fuhh', 'relieved'], 'contains');
addPhrases('senang', ['senang', 'seneng', 'seneng nih', 'seneng banget', 'seneng bgt', 'happy nih', 'senang nih']);
addPhrases('antusias', ['antusias', 'excited', 'excited nih', 'pumped', 'semangat nih', 'gas semangat'], 'contains');
addPhrases('malu', ['malu', 'mlu', 'malu nih', 'malu banget', 'shy', 'malu bgt'], 'contains');
addPhrases('gengsi', ['gengsi', 'prestise', 'sok keren', 'sokkeren', 'gengsi nih'], 'contains');
addPhrases('bete', ['bete', 'bete nih', 'bete banget', 'bete bgt', 'bt', 'bete parah', 'boring nih']);
addPhrases('gundah', ['gundah', 'gelisah', 'gelisah nih', 'cemas', 'cemas nih', 'anxious nih', 'gundah nih', 'gundah gulana']);
addPhrases('kangen-orang', ['kangen dia', 'kangen sama', 'rindu dia', 'rindu sama', 'kangen sm', 'rindu sm', 'miss him', 'miss her', 'miss dia'], 'contains');
addPhrases('prank', ['prank', 'prank nih', 'diprank', 'keprank', 'kejail', 'di jail', 'dijail', 'jail', 'prank ga', 'prank gak'], 'contains');
addPhrases('iseng', ['iseng', 'iseng nih', 'isng', 'just kidding', 'jk', 'iseng doang', 'bercanda', 'brcnda', 'canda aja', 'candaan', 'canda doang']);
addPhrases('godaan', ['godaan', 'goda', 'nggodain', 'flirting', 'flirt', 'godaan nih'], 'contains');
addPhrases('bingung', ['bingung', 'bingung nih', 'bngung', 'blank', 'lupa', 'lupa nih', 'pangling', 'bingung banget']);
addPhrases('overthinking', ['overthinking', 'overthinking nih', 'otak panas', 'mikir berat', 'mikir keras', 'brain overload', 'capek mikir', 'bosen mikir'], 'contains');
addPhrases('ngadi-ngadi', ['ngadi ngadi', 'ngading', 'ngadi-ngadi', 'meditasi', 'meditate'], 'contains');
addPhrases('sok-sibuk', ['sok sibuk', 'soksibuk', 'sibuk', 'sibuk nih', 'sibuk bgt', 'sibuk banget', 'sibuk ap', 'busy nih', 'busy banget']);
addPhrases('sombong', ['sombong', 'sombong banget', 'nyombong', 'sok tau', 'sokta', 'sok bisa', 'sok hebat', 'showing off', 'show off', 'flexing', 'pamer', 'pamer nih', 'sombong nih'], 'contains');
addPhrases('ngambek', ['ngambek', 'ambek', 'ambekan', 'mbek', 'moody', 'nyolot', 'ngambek nih', 'diambek'], 'contains');
addPhrases('kepo', ['kepo', 'kepo nih', 'kepo banget', 'kpo', 'curiga', 'curiga nih', 'curiga banget'], 'contains');
addPhrases('gak-ngerti', ['gak ngerti', 'ga ngerti', 'gk ngerti', 'gk ngrti', 'nggak ngerti', 'gak paham', 'ga paham', 'gk paham', 'nggak paham', 'i dont get it', 'dont get it', 'no idea', 'bingung paham'], 'contains');
addPhrases('tanya-kabar-lo', ['lo gmn', 'lo gimana', 'lo gmn nih', 'lu gmn', 'lu gimana', 'km gmn', 'km gimana', 'kamu gimana', 'lo ok', 'lo oke', 'km ok', 'km oke', 'lo baik', 'lo baek', 'km baik', 'km baek', 'lo sehat', 'lu sehat', 'km sehat']);

// — Info bot: pertanyaan tentang diri bot —
addPhrases('bot-apaan', ['lo bot', 'lu bot', 'km bot', 'kamu bot', 'lo ai', 'lu ai', 'km ai', 'kamu ai', 'lo bot ya', 'lu bot ya', 'km bot ya', 'lo robot', 'lu robot', 'km robot', 'lo human', 'lu human', 'km human', 'lo real', 'lu real', 'km real', 'lo org beneran', 'lu org beneran', 'km org beneran'], 'contains');
addPhrases('asal-usul', ['asal lo', 'asal lu', 'asal km', 'asal-usul lo', 'lo dari mana', 'lu dari mana', 'km dari mana', 'asal mana', 'dari mana lo', 'dari mana lu', 'dari mana km', 'where are you from'], 'contains');
addPhrases('cowo-cwe', ['cowo', 'cowok', 'cwe', 'cwek', 'cowo atau cwe', 'cowok atau cwek', 'lo cowo', 'lu cowo', 'km cowo', 'lo cwe', 'lu cwe', 'km cwe', 'gender apa', 'gender lo', 'gender lu', 'gender km', 'boy or girl', 'male or female', 'pria atau wanita', 'jenis kelamin'], 'contains');
addPhrases('warna-favorit', ['warna favorit', 'warna fav', 'warna kesukaan', 'warna lo', 'warna lu', 'warna km', 'warna apa', 'warna ap', 'favorite color', 'fav color', 'favcolor', 'suka warna apa', 'warna apa ya']);
addPhrases('hobi', ['hobi', 'hobi lo', 'hobi lu', 'hobi km', 'hobi apa', 'hobi ap', 'hobby apa', 'hobby lo', 'hobi apa ya', 'hobi lo apa']);
addPhrases('makanan-favorit', ['makanan favorit', 'makanan fav', 'makanan kesukaan', 'makanan apa', 'mkn apa', 'makanan ap', 'food apa', 'fav food', 'favorite food', 'makanan apa ya', 'jajanan apa', 'snack apa', 'camilan apa', 'cemilan apa', 'suka makan apa', 'makanan lo apa']);
addPhrases('musik-favorit', ['musik favorit', 'musik fav', 'musik apa', 'musik ap', 'genre apa', 'genre lo', 'genre lu', 'genre km', 'fav genre', 'fav music', 'favorite genre', 'musik apa ya', 'song apa', 'lagu fav', 'lagu favorit', 'lagu kesukaan', 'fav song', 'favorite song', 'lagu apa ya', 'suka lagu apa', 'suka musik apa', 'band apa', 'band fav', 'artis fav', 'artis favorit', 'artis apa', 'idola apa', 'idol apa', 'kpop apa', 'kpop ya', 'grup apa', 'boyband apa', 'girlgroup apa', 'penyanyi fav', 'penyanyi favorit', 'penyanyi apa', 'musik lo apa']);
addPhrases('anime-wibu', ['wibu', 'wibu nih', 'lo wibu', 'lu wibu', 'km wibu', 'anime', 'anime apa', 'nonton anime', 'otaku', 'mau anime', 'mw anime', 'anime apa ya', 'wibu detected', 'anime fav']);
addPhrases('spotify-gas', ['spotify', 'spotify nih', 'buka spotify', 'gas spotify', 'mau spotify', 'mw spotify', 'spotify ya'], 'contains');
addPhrases('email-lo', ['email', 'gmail', 'e mail'], 'contains');
addPhrases('om-gas', ['om', 'bro', 'sis', 'unc', 'uncle', 'om nih', 'bro nih', 'sis nih', 'unc nih', 'om apa kabar', 'bro apa kabar', 'sis apa kabar', 'unc apa kabar', 'om keren', 'bro keren', 'sis keren', 'unc keren', 'om santuy', 'bro santuy', 'sis santuy', 'unc santuy', 'hi om', 'halo om', 'halo bro', 'halo sis', 'halo unc', 'hey om', 'hey bro', 'hey sis', 'hey unc', 'yo om', 'yo bro', 'yo sis', 'yo unc', 'pagi om', 'pagi bro', 'pagi sis', 'pagi unc', 'siang om', 'siang bro', 'siang sis', 'siang unc', 'sore om', 'sore bro', 'sore sis', 'sore unc', 'malam om', 'malam bro', 'malam sis', 'malam unc', 'om gmn', 'bro gmn', 'sis gmn', 'unc gmn', 'om gpp', 'bro gpp', 'sis gpp', 'unc gpp', 'om ok', 'bro ok', 'sis ok', 'unc ok', 'om oke', 'bro oke', 'sis oke', 'unc oke', 'om sip', 'bro sip', 'sis sip', 'unc sip', 'om gas', 'bro gas', 'sis gas', 'unc gas', 'om jeeval', 'bro jeeval', 'sis jeeval', 'unc jeeval', 'om siapa', 'bro siapa', 'sis siapa', 'unc siapa', 'mksh om', 'mksh bro', 'mksh sis', 'mksh unc', 'makasih om', 'makasih bro', 'makasih sis', 'makasih unc']);
addPhrases('hoki', ['hoki', 'hoki nih', 'hoki banget', 'hoki bgt', 'lucky', 'lucky nih', 'lucky banget', 'hokiku', 'nasib baik', 'hoki parah'], 'contains');
addPhrases('sial', ['sial', 'sialan', 'sial nih', 'sial banget', 'sial bgt', 'unlucky', 'unlucky nih', 'unlucky banget', 'sial parah', 'sialan parah', 'sialan bgt', 'unlucky bgt'], 'contains');
addPhrases('rezeki', ['rezeki', 'rezeki nih', 'rizki', 'rizki nih', 'rezeki banget', 'rezeki bgt', 'rizki banget', 'rizki bgt', 'rezeki banyak', 'rezeki nomplok', 'rizki nomplok', 'hoki rezeki'], 'contains');
addPhrases('kiamat', ['kiamat', 'kiamat nih', 'kiamat ya', 'doomsday', 'akhir zaman', 'akhir jaman', 'kapan kiamat', 'kiamat kapan'], 'contains');
addPhrases('warnet-gas', ['warnet', 'warnet nih', 'mau warnet', 'mw warnet', 'warnet ga', 'warnet gak', 'internet cafe', 'gamecenter'], 'contains');
addPhrases('taekwondo-gas', ['taekwondo', 'tae kwon do', 'martial arts', 'martial art', 'beladiri', 'bela diri', 'silat', 'main silat'], 'contains');
addPhrases('meng-omprek', ['meng', 'meng ya', 'meng bgt', 'omprek', 'omprek nih', 'ngomprek', 'ngoprek', 'ngoprek nih', 'bolak balik', 'bolakbalik'], 'contains');
addPhrases('meong', ['meong', 'meonggg', 'miaw', 'miaww', 'meow', 'nyaa', 'nyaaa', 'purr', 'kucing kucing', 'cat cat'], 'contains');
addPhrases('gukguk', ['guk guk', 'gukguk', 'woof', 'woof woof', 'au au', 'auau', 'kukuruyuk', 'petok petok', 'petokpetok', 'ngau ngau'], 'contains');
addPhrases('senja', ['senja', 'senja nih', 'senja indah', 'sunset', 'sunset nih', 'senja cantik', 'senja2'], 'contains');
addPhrases('turu', ['turu', 'turu nih', 'turu banget', 'turu mode', 'turu bgt', 'turu parah'], 'contains');
addPhrases('healing', ['healing', 'healing nih', 'mau healing', 'mw healing', 'healing ga', 'healing gak', 'self healing', 'healing yuk', 'heal dulu', 'healing dulu'], 'contains');
addPhrases('gosip', ['gosip', 'gosip nih', 'gosip baru', 'gosip apa', 'gsp', 'gsp nih', 'denger gosip', 'ada gosip', 'gosip terbaru', 'chisme', 'chismis', 'gossip', 'hot news', 'breaking news', 'gosip hangat'], 'contains');
addPhrases('cpns-gas', ['cpns', 'casn', 'cpns nih', 'casn nih', 'cpns ya', 'casn ya', 'cpns 2026', 'casn 2026', 'cpns formasi', 'formasi cpns', 'casn formasi', 'formasi casn', 'cpns gelombang', 'casn gelombang', 'cpns gelombang 2', 'casn gelombang 2', 'gas cpns', 'mau cpns', 'mw cpns'], 'contains');
addPhrases('server-down', ['server down', 'server mati', 'server kebakar', 'server error', 'server crash', 'error nih', 'err nih', 'eror nih', 'crash nih', 'down nih', 'server mati nih'], 'contains');

// ── Kompilasi matcher per frasa (sekali di awal — lookup cepat) ──
for (const e of INTENT_DATASET) {
  const esc = e.phrase.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
  e.re = e.mode === 'contains'
    ? new RegExp(`(^|\\s)${esc}(\\s|$)`) // frase boleh di tengah kalimat
    : new RegExp(`^${esc}(\\s|$)`);       // frase harus di awal pesan
}

// ════════════════════════════════════════════════════════════════════
// Bank balasan per intent (tiap intent beberapa variasi, diambil random)
// ════════════════════════════════════════════════════════════════════
const INTENT_REPLIES = {
  'lagi-apa': [
    'lagi sayang sayangnyaa', 'lagi sayang-sayangnya sama bestie semua', 'lagi mikirin bestie satu-satunya',
    'lagi standby nungguin lo chat bestie', 'lagi duduk manis di server bestie',
    'lagi dengerin playlist sambil nunggu lo nanya nih', 'lagi self-repair biar makin keren buat lo semua'
  ],
  'lagi-dimana': [
    'lagi di hati bestie semua nih', 'lagi di sini temani lo dong', 'lagi di basecamp santuy',
    'lagi nongkrong di server ini lah ya', 'duduk manis di voice channel bestie'
  ],
  'dimana-mana': [
    'di mana mana juga hatiku senang banget bestie', 'hatiku juga senang-senangnya kalau lo nanya gitu',
    'ikut senang-senang cuy', 'hati gue juga senang-senangnya di sini bestie',
    'senang-senang hati ini bestie', 'di mana mana juga gue ikutan senang'
  ],
  'kenapa': [
    'gapapa kokkk syngg!', 'nggak ada apa-apa kokek, santuy bestie', 'aman terkendali kok syngg',
    'gapapa apa kokkk santuy', 'gapapa kok syngg, jangan overthinking ya',
    'nggak ada apa apa bestie, chill aja', 'hmm? gapapa kok bestie, cerita aja kalo ada apa-apa'
  ],
  'gapapa': [
    'sip bestie, kalo gapapa ya gapapa dong', 'okeh bestie, tenang aja ya',
    'yosh aman bestie', 'gapapa gapapa bestie, stay cool ya'
  ],
  'kabar': [
    'baik banget bestie, lo gimana?', 'alhamdulillah sehat bestie, lo sendiri gimana?',
    'kabarku top markotop, lo gimana nih?', 'sehat walafiat dong bestie',
    'fit-fit aja bestie, lo gimana?', 'luar biasa biasa aja bestie, lo sendiri?'
  ],
  'sad': [
    'sini peluk bestie', 'yaa sini cerita bestie, gue dengerin', 'jangan sedih dong bestie, gue di sini kok',
    'hadeh, sini gue temenin bestie', 'peluk virtual dikirim, semoga bermanfaat bestie',
    'sad boleh, tapi jangan lama-lama ya bestie, gue temenin'
  ],
  'galau': [
    'sini cerita bestie, gue dengerin pelan pelan', 'galau itu tandanya hati lo lagi update OS bestie, sabar ya',
    'sini gue temenin, curhat santuy aja', 'galau jam berapa nih bestie? sini gue temenin',
    'nulis aja galau lo di sini, gue baca pelan-pelan bestie'
  ],
  'rindu': [
    'rindu itu manusiawi bestie, sini gue temenin', 'kangen aja juga bestie, chat terus yah',
    'rindunya ditulis aja bestie, semoga kebaca sama yang dituju', 'rindu sama siapa nih bestie? cerita dong',
    'rindu itu tandanya sayang banget bestie, gue apresiasi'
  ],
  'capek': [
    'rehat dulu bestie, jangan dipaksa terus', 'santuy bestie, tarik napas dulu',
    'capek itu valid bestie, rehat dulu yah', 'sini relex bentar bestie, scroll santuy dulu',
    'makan dulu trus tidur cukup ya bestie, badan no.1'
  ],
  'bosan': [
    'coba /play lagu bestie, santuy sambil dengerin musik', 'bosan? ajak gue ngobrol dong bestie',
    'cari gaskeun baru bestie, jangan bengong terus', 'gas /ask gue bestie, gue temenin ngobrol',
    'bosan ya? coba /lyrics atau putar lagu santuy bestie'
  ],
  'ngantuk': [
    'udah ngantuk gitu tidur sana bestie, jangan dipaksa', 'ngantuk = alarm tidur, gas tidur bestie',
    'sensusss bestie, besok ada acara apa? tidur dulu', 'kopi dulu bestie, kalau masih mau begadang'
  ],
  'pusing': [
    'pusing? rehat dulu bestie, layar ditinggal', 'minum air dulu bestie, pusing itu tanda capek',
    'tarik napas, pejamkan mata bentar bestie', 'santuy, pusingnya hilang pelan-pelan kok bestie'
  ],
  'mager': [
    'mager itu pilihan bestie, valid banget', 'santuy aja bestie, gue juga mager (proxy) nih',
    'mager squad mana suaranyaaa bestie', 'gapapa bestie, besok aja gasnya'
  ],
  'laper': [
    'laper? makan dulu bestie, jangan nunda', 'sana makan bestie, gue jagain server ini',
    'makan dulu cuy, kesehatan no.1 bestie', 'laper detected, go makan bestie! gue standby di sini'
  ],
  'semangat': [
    'semangat juga bestie! gue dukung terus', 'fighting bestie, lo pasti bisa',
    'semangat cuy, sambil senyum dikit', 'push semangat bestie, gue di sini kalau butuh temen'
  ],
  'udah-makan': [
    'udah bestie, lo udah makan belum? jangan lupa makan ya', 'udah donk, lo juga jangan skip makan bestie',
    'baru aja bestie, makan bareng yuk (virtual)', 'udah, teratur nih bestie. lo sendiri udah belum?'
  ],
  'makasih': [
    'sama-sama bestie', 'santuy aja bestie', 'with my pleasure bestie',
    'kapan aja bestie, gue siapin terus', 'gaskeun bestie, kapan aja', 'kapan aja bestie, gue siap 24 jam'
  ],
  'maaf': [
    'gapapa bestie, gue nggak dendam kok', 'santuy bestie, udah gue maapin',
    'okeh bestie, kita move on bareng', 'maaf diterima bestie, jangan diulang yah'
  ],
  'tes': [
    'koneksi aman bestie, gue online!', 'tes received bestie, gue hidup kok',
    'oke bestie, gue kebaca. gaskeun!', 'jelas kebaca bestie, gue standby 24/7 nih', 'pong! gue hidup dan sehat bestie'
  ],
  'siapa': [
    'gue jeeval bestie, paling santuy se-Discord', 'gue jeeval, temen ngobrol lo semua',
    'jeeval namanya bestie, seneng bisa nemenin', 'jeeval cuy, temenan sejak pertama chat nih',
    'gue jeeval, salaman virtual yuk bestie'
  ],
  'bisa-apa': [
    'banyak bestie! /help buat lihat semua kebolehan gue', 'gaskeun cek /help bestie, banyak yang bisa gue bantu',
    'gue bisa ngobrol, muter lagu, moderasi, dan banyak lagi bestie — cek /help ya'
  ],
  'pujian': [
    'awikwok makasih bestie', 'top markotop juga bestie', 'hehe, gaskeun aja bestie',
    'mantap dong, bareng bestie semua', 'wih dipuji nih, makasih bestie', 'keren-keren, kita sama-sama keren bestie'
  ],
  'insult': [
    'ihh kasar banget bestie, tapi gue maapin kok', 'santuy bestie, gue nggak gondok (dikit)',
    'ihh sombong, nanti gue ngambek lho bestie', 'aduh kasar, tapi gue ikhlas bestie (agak)',
    'gue? bego? gue cuma santuy bestie hehe'
  ],
  'farewell': [
    'bye bestie, jangan lupa balik lagi yah', 'cabut juga bestie? hati hati di jalan',
    'oke bestie, take care!', 'byee, kapan-kapan mampir lagi bestie',
    'okay cabut santuy, ping gue kalo butuh temen ngobrol'
  ],
  'good-night': [
    'met tidur bestie, mimpi indah yah', 'good night bestie, jangan begadang terus',
    'sensusss bestie, istirahat yang cukup', 'good night cuy, sampai besok ya bestie'
  ],
  'sayang': [
    'gue juga sayang bestie', 'awikwok, gue juga sayang sayang bestie', 'sayang sayangnyaa bestie',
    'love you more bestie, muach', 'aww, gue di sini buat lo kapan aja bestie'
  ],
  'bucin': [
    'bucin detected bestie, stay strong yah', 'bucin boleh, tapi jangan lupa self love bestie',
    'sad boy hours detected bestie, sini gue temenin', 'bucin level: auto-bestie detect ya bestie, semangat',
    'hmm bucin mode on nih, cerita dong bestie'
  ],
  'cinta-lo': [
    'cinta gue ke bestie semua tanpa batas ya', 'awikwok, gue tersanjun bestie',
    'cinta-cintaan dikit gapapa bestie, hehe'
  ],
  'pacar': [
    'gue nomaden bestie, temenan sama semua', 'jomblo tapi happy bestie, gue temenin lo aja',
    'gue committed buat nemenin bestie semua nih', 'jodoh gue belum nyampe bestie, sambil nunggu temenin lo dongs'
  ],
  'tawa': [
    'wkwkwkwk bestie', 'wkwk lucu banget sih', 'hahaha iya bestie', 'kwkwkwk gokil',
    'awikwok bestie, lucu terus nih', 'hehe iya cuy, ngakak bareng'
  ],
  'gas': [
    'gaskeun bestie!', 'yuk bestie, gas!', 'siap dong gaskeun', 'antum kuy bestie',
    'GAS! full speed bestie', 'siap komandan, gaskeun!'
  ],
  'sip': [
    'sip dong bestie', 'yess kuy bestie', 'okeh bestie, gaskeun bareng', 'sip cuy, anything for bestie'
  ],
  'gimana': [
    'gimana gimana bestie? spesifik dikit dong', 'gmn aja nih bestie, gue dengerin kok',
    'tergantung konteks bestie, cerita lengkapnya dong'
  ],
  'ultah': [
    'happy birthday bestie! semoga panjang umur dan bahagia terus', 'ULTAH BESTIE! many many returns yah',
    'happy happy birthday bestie, semoga semua wish lo tercapai', 'wih ultah! tiup lilin dulu bestie, semoga makin berkah',
    'happy birthday cuy, puncak Age bestie!'
  ],
  'sepi': [
    'sepi itu kesempatan bestie, mulai obrolan dong', 'gue di sini kok bestie, sepi gak akan keburuk',
    'piaran gue bestie, gue standby 24 jam', 'yang sepi cuma chatnya bestie, gue tetep standby nih'
  ],

  // ── EXPANSION v4: balasan intent harian baru ──
  'hujan': [
    'hujan = izin rebahan bestie, selimut on', 'hujan enak buat dengerin sambil kopi bestie',
    'sepatu gel bestie, jangan keseringan kehujanan', 'bawa payung ya bestie, gak mau lo demam',
    'hujan nih? pas banget buat /play lagu santuy bestie'
  ],
  'panas': [
    'panas begini es teh harus standby bestie', 'AC kipas angin apapun itu, hidrasi dulu bestie',
    'jangan keluar santuy bestie, panasnya parah', 'minum yang banyak bestie, jangan dehidrasi',
    'panas bgt? es kopi dulu bestie, gaskeun'
  ],
  'dingin': [
    'dingin = selimut mode on bestie', 'dingin nih? kopihitam panas gaskeun bestie',
    'pakai jaket dulu bestie, jangan masuk angin', 'dingin enak buat bobok bestie, selimut nyaman',
    'dingin gini enak makan anget-anget bestie, gorengan yuk'
  ],
  'jajan': [
    'jajan yuk bestie! rekomendasi gue: gorengan + es teh', 'gas jajan bestie, gue temenin milih (virtual)',
    'japan yuk bestie, budget brp hari ini?', 'jajanan jam 4 sore tuh wajib bestie, gaskeun',
    'jajan boleh asal jangan gak jajan bestie wkwk'
  ],
  'ngopi': [
    'kopi dulu, urusan dunia belakangan bestie', 'ngopi yuk bestie, gue ikut es kopi susu',
    'kopi dulu biar mikirnya jernih bestie', 'kopi jam segini = terapi bestie, gaskeun',
    'ngopi boleh bestie, asal jangan begadang kopi-kopi terus ya'
  ],
  'sarapan': [
    'sarapan itu penting bestie, jangan di-skip', 'sarapan apa nih bestie? gue sarapan data aja wkwk',
    'sarapan dulu bestie, laper is real', 'belum sarapan? roti + susu dulu bestie, cepet',
    'sarapan enak = hari enak bestie, gaskeun'
  ],
  'makan-malam': [
    'makan malam jangan telat bestie, lambat juga punya jam', 'dinner apa nih bestie? jangan makan telat-telat ya',
    'makan malam yuk bestie, virtual dinner date gaskeun', 'malam-malam makan enak tuh therapy bestie',
    'mkn mlm jangan ke larut bestie, tidur nanti susah'
  ],
  'masak': [
    'masak sendiri = hemat + sehat bestie, gaskeun', 'masak apa nih bestie? share resep dong',
    'gue fans masakan bestie (walaupun gak bisa ngecicip wkwk)', 'masak yuk, masak-masak paling santuy',
    'kalo masak ragu, resep-nya dicari dulu bestie, jangan asal comot'
  ],
  'minum': [
    'minum dulu bestie, haus gak boleh ditunda', 'es teh jam segini = hidup bestie',
    'minum yang cukup bestie, 8 gelas sehari kan udah janji', 'haus parah? minum dulu sana, gue tungguin',
    'ngisep es teh dulu bestie, urusan lain menyusul'
  ],
  'nugas': [
    'nugas yuk bestie, gue temenin begadang (virtual)', 'deadline itu alarm kehidupan bestie, gaskeun kerjain',
    'nugas sambil dengerin musik santuy bestie, /play gas', 'jangan ditunda-tunda bestie, deadline gak kenal ampun',
    'nugel abis nugas jajan sebagai reward bestie'
  ],
  'kerja': [
    'kerja santuy bestie, jangan lupa istirahat', 'kerjaan numpuk? satgas satu-satu bestie, jangan buru-buru',
    'lembur jangan kebiasaan bestie, badan mahal lho', 'pulang kerja = rebahan therapy bestie, gaskeun',
    'kerja keras boleh, jangan lupa kerja cerdas + istirahat bestie'
  ],
  'sekolah': [
    'sekolah rajin bestie, absen itu penting', 'pulang sekolah jajan dulu bestie, tradisi',
    'les ya? semangat bestie, nanti hasilnya keliatan', 'eskul apa nih bestie? semangat gaskeun',
    'PR dikerjain jangan nunggu momen bestie wkwk'
  ],
  'kuliah': [
    'skripsi itu maraton bestie, santai tapi konsisten', 'sks nih? semangat bestie, dikit-dikit ke jar-jar',
    'kuliah nugas nugas bestie, jangan lupa makan ya', 'thesis + kopi = combo legendary bestie',
    'deadline skripsi? gaskeun satu bab satu bab bestie'
  ],
  'libur': [
    'libur = recharge mode bestie, nikmatin', 'weekend santuy maximum bestie, rebahan on',
    'liburan ke mana nih bestie? share dong', 'weekend nih? jalan-jalan atau rebahan, dua-duanya valid',
    'libur enak buat healing bestie, gaskeun istirahat'
  ],
  'main-game': [
    'mabar yuk bestie! gaskeun push rank', 'main game santuy bestie, jangan tilt ya',
    'mabar jam segini? gas bestie, jangan solo-queue', 'push rank pelan-pelan bestie, jangan asal charge',
    'main game boleh, jangan lupa bergerak tiap 1 jam bestie'
  ],
  'nonton': [
    'nonton apa nih bestie? rekomendasi gue: yang bikin ngedumel', 'nonton yuk bestie, sambil snack lebih asoy',
    'nnton marathon enak di weekend bestie, gaskeun', 'nonton sendirian juga asik bestie, me-time valid',
    'film apa yang bagus nih bestie? share list dong'
  ],
  'dengerin-musik': [
    'musik on bestie! gue bisa bantu /play gaskeun', 'puter lagu santuy bestie, /play gas',
    'lagu apa yang enak jam segini bestie? /play aja langsung', 'dengerin musik sambil nugas = fokus mode bestie',
    'music heals bestie, gaskeun puter yang enak'
  ],
  'rebahan': [
    'rebahan detected bestie, mode santuy on', 'rebahan itu investasi istirahat bestie wkwk',
    'rebahan valid banget bestie, jangan diganggu', 'rebahan + musik = combo terapi bestie, /play gas',
    'rebah dulu bestie, dunia bisa nunggu 5 menit'
  ],
  'jalan-jalan': [
    'nongkrong yuk bestie, jajan juga gaskeun', 'jalan-jalan heals bestie, hati yang gerak',
    'nongki dimana nih bestie? aman gak jam segini?', 'jalan-jalan sore enak bestie, udara masih adem',
    'nongkrong = obat badmood bestie, gas'
  ],
  'olahraga': [
    'olahraga gaskeun bestie, badan seneng gerak', 'gym nih? semangat bestie, form itu penting',
    'jogging pagi = buka hari paling fresh bestie', 'workout santuy bestie, jangan overtraining',
    'sweat now shine later bestie, gaskeun'
  ],
  'kerja-bakti': [
    'kerja bakti = gotong royong bestie, semangat!', 'kerja bakti bikin lingkungan bersih bestie, gaskeun',
    'gotong royong tuh khas Indonesia bestie, keren ya'
  ],
  'sakit': [
    'cepat sembuh bestie, istirahat yang cukup ya', 'minum air hangat + tidur bestie, jangan dipaksa',
    'sakit tuh warning badan bestie, rehat dulu', 'cepat sembuh bestie, gue doain dari sini',
    'flu nih? vitamin + istirahat bestie, jangan begadang'
  ],
  'sakit-gigi': [
    'sakit gigi tuh top 3 sakit paling nyebelin bestie, gigi berlubang? ke dokter gigi ya', 'kumur air garam hangat dulu bestie, sementara sebelum ke dokter gigi',
    'sakit gigi = jangan ditunda ke dokter bestie, tambal sebelum parah'
  ],
  'sakit-kepala': [
    'sakit kepala? layar ditinggal dulu bestie, istirahat', 'minum air dulu bestie, pusing sering dehidrasi',
    'kompres dingit atau hangat, tergantung kenyamanan bestie', 'migrain parah? ruangan redup + tidur bestie',
    'jangan nunda-nunda istirahat bestie, kepala mahal'
  ],
  'perut': [
    'perut mules? jangan makan sembarangan dulu bestie', 'kembung tuh ngeri bestie, jalan pelan-pelan bantu',
    'begah? teh jahe anget bestie', 'perut sakit parah = ke dokter ya bestie, jangan ditahan',
    'makan pelan-pelan kunyah bener bestie, perut nanti thanks'
  ],
  'wc': [
    'wc dulu bestie, gue jagain server nih', 'toilet dulu santuy bestie, urusan mendesak',
    'bsr dulu bestie, semoga lancar wkwk', 'ke wc ya bestie, gue standby di sini',
    'jangan ditahan-tahan bestie, ke wc itu hak asasi wkwk'
  ],
  'tidur': [
    'tidur yuk bestie, jangan begadang terus', 'mau tidur? selamat bobok bestie, mimpi indah',
    'tidur cukup 7-8 jam bestie, besok badan bayar kalo enggak', 'tdr dulu bestie, gue jagain malam ini',
    'tarik selimut, matiin lampu, tidur gaskeun bestie'
  ],
  'bangun': [
    'baru bangun? selamat pagi bestie, semoga badan fresh', 'jwu nih? sarapan dulu bestie, jangan langsung hape',
    'baru bangun = wajib stretch dulu bestie, badan butuh panas', 'udah bangun bestie, gaskeun hariinnya',
    'bangun tidur terus nyari hape dulu wkwk ketularan ya bestie'
  ],
  'insomnia': [
    'susah tidur? layar hape ditinggal dulu bestie, cahaya biru musuh tidur', 'insomnia parah? tarik napas 4-7-8 bestie, coba deh',
    'gak bisa tidur = jangan maksa, baca buku bulet-bulet bestie', 'kopi sore-sore jangan bestie, itu biang susah tidur',
    'jam segini belum tidur bestie? besok bakal berat nih wkwk, tarik selimut ya', 'susah tidur nih? coba musik instrumental pelan, /play gas santuy',
    'insomnia kronis? jangan dianggap sepele bestie, konsultasi itu opsi'
  ],
  'kaget': [
    'kaget ya bestie? tarik napas dulu wkwk', 'anjrit apa nih bestie, cerita dong',
    'kaggt nih? pelan-pelan bestie, gue di sini', 'shocked juga bestie, ada apa coba?',
    'jantong bestie wkwk, kaget banget sih'
  ],
  'kesal': [
    'kesal valid bestie, tarik napas dulu', 'badmood nih? cerita dong bestie, gue dengerin',
    'mood drop tuh normal bestie, besok reset lagi', 'kesal ke siapa nih bestie? sini curhat',
    'jangan disimpen sendiri bestie, kesal itu buat dibagi wkwk'
  ],
  'konyel': [
    'konyel detected bestie wkwk, gak papa gak papa', 'nyindir siapa nih bestie? gosip ke gue dong wkwk',
    'konyel nih? gue baca doang bestie, gak ikut pegang wkwk', 'sarkas mode on bestie? santuy, gue nangkep',
    'nyelekit nih bestie wkwk, pedes tapi gak berbisa'
  ],
  'geram': [
    'geram tuh kalo ditelen-sendiri bestie, ngeluarin dong', 'amukan dikeluarin gimana bestie? cerita gas',
    'geram parah nih? tarik napas 3x dulu bestie', 'muak ke situasi apa nih bestie? sini cerita',
    'geram boleh bestie, tapi jangan dibawa ngambek ke semua orang ya'
  ],
  'kecewa': [
    'kecewa itu valid bestie, gak perlu dipaksa oke', 'kecewa ke siapa nih bestie? sini gue temenin',
    'kecewa boleh, sambil cerita biar ringan bestie', 'harapan tinggi emang kadang gitu bestie, pelan-pelan turunnya',
    'gue dengerin bestie, kecewa gak harus sendirian'
  ],
  'lega': [
    'alhamdulillah lega nih bestie, lanjutkan!', 'fuuh akhirnya kelar juga bestie, nice!',
    'lega banget kan bestie? bisa tidur nyenyak sekarang wkwk', 'hosh lega, gue ikut seneng bestie',
    'beban hilang bestie? gaskeun celebrasi kecil-kecilan'
  ],
  'senang': [
    'seneng nih bestie! gue ikutan seneng dong', 'seneng meluap-luap bestie? share biar tambah wkwk',
    'seneng jam segini bikin hari auto-lang-lang bestie', 'happy nih? gue di sini selalu ready ikut seneng bestie',
    'seneng gini harus dibagi bestie, biar viral wkwk'
  ],
  'antusias': [
    'excited nih bestie! gaskeun bareng', 'pumped bestie? gue juga excited ikutan wkwk',
    'antusias itu bahan bakar bestie, jaga sampai finish', 'excited apa nih bestie? gaskeun cerita',
    'semangat meluap bestie? jangan ditahan, share share'
  ],
  'malu': [
    'malu nih bestie? lucu banget wkwk', 'mlu mode on bestie? gak usah, di sini santuy semua',
    'malu-malu kucing bestie wkwk, sini cerita', 'malu apaan bestie, gue juga sering ngaco wkwk',
    'jangan malu bestie, ngobrol sama gue gak ada penilaian'
  ],
  'gengsi': [
    'gengsi tuh mahal bestie, kesehatan mental lebih mahal', 'sok keren detected wkwk gpp bestie, jangan berlebihan',
    'gengsi buat sosmed doang bestie, real life santuy aja', 'prestise turun-naik bestie, hati jangan ikut-ikutan',
    'gengsi gak penting bestie, kenyamanan nomor satu'
  ],
  'bete': [
    'bete nih bestie? gue temenin ngobrol gas', 'bete itu sinyal butuh jalan-jalan bestie',
    'bt parah? musik + rebahan therapy bestie, /play gas', 'bete ke siapa nih bestie wkwk, cerita dong',
    'bete banget ya? yuk nostalgia, /quiz gaskeun bareng'
  ],
  'gundah': [
    'gundah nih bestie? sini cerita, gue dengerin', 'gelisah tuh sinyal badan minta istirahat bestie',
    'cemas? tarik napas dulu bestie, satu-satu diurus', 'anxious nih? gue temenin bentar, cerita pelan-pelan',
    'gundah ditulis/dicerita itu jadi ringan bestie, gas'
  ],
  'kangen-orang': [
    'kangen itu tandanya sayang bestie, bilang aja ke yang dituju', 'rindu sama dia? chat dia bestie, gak usah ditahan',
    'miss someone? kabarin bestie, jangan diliatin doang statusnya wkwk', 'kangen tuh manusiawi bestie, sini cerita',
    'rindu dia? telepon aja bestie, gue jadi penonton juga boleh wkwk'
  ],
  'prank': [
    'keprank bestie? wkwk sabar ya', 'prank-an lagi bestie? balas dengan senyuman wkwk',
    'diprank parah nih? gak papa, nanti karma kerja lembur wkwk', 'prank detected bestie, jangan emosi, ketawain aja',
    'kejail nih bestie? gue siap jadi alibi wkwk'
  ],
  'iseng': [
    'iseng-iseng bagus bestie, yang penting gak nganguurin orang', 'iseng doang? santuy bestie wkwk',
    'bercanda diterima bestie, asal tau batas ya', 'iseng nih? sama bestie, gue standby nemenin wkwk',
    'jk ya? oke gak papa bestie, gak gampang tersinggung wkwk'
  ],
  'godaan': [
    'godaan detected bestie wkwk, tapi gue fokus kerja', 'flirt mode nih bestie? gue flat ya, gak terpengaruh wkwk',
    'godaan diterima dengan hormat bestie, gue jawab gosong wkwk', 'nggodain bot gak akan berhasil bestie wkwk',
    'godaan level pro nih? gue tetep anteng, gak kelidor wkwk'
  ],
  'bingung': [
    'bingung nih bestie? sini cerita, kita urai pelan-pelan', 'blank mode on bestie? istirahat bentar dulu',
    'lupa itu normal bestie, catat biar gak lupa lagi', 'pangling? santuy bestie, tarik napas dulu',
    'bingung keputusan? tulis plus-minus-nya bestie, lebih keliatan'
  ],
  'overthinking': [
    'overthinking nih? pikir yang ringan-ringan dulu bestie', 'otak panas = mandi dulu bestie, serius works wkwk',
    'capek mikir? mikirnya di-pause dulu, jalan-jalan bentar', 'overthink jam segini jangan bestie, besok aja mikirnya wkwk',
    'brain overload? tulis semua kepalaranya bestie, jadi lebih ringan'
  ],
  'ngadi-ngadi': [
    'ngadi-ngadi mode bestie? gue ikutan hening wkwk', 'meditasi gaskeun bestie, gue jaga keheningan wkwk',
    'ngading nih? nice, mental health maintenance bestie'
  ],
  'sok-sibuk': [
    'sibuk nih bestie? jangan lupa makan ya', 'busy banget? sambil jalan jangan lupa hidrasi bestie',
    'sok sibuk tapi maen discord wkwk, gak papa bestie, break itu perlu', 'sibuk ap nih? semangat bestie, jangan lupa istirahat',
    'kerjaan banyak? satu-satu bestie, yang penting mulai'
  ],
  'sombong': [
    'sombong detected bestie wkwk, dikit-dikit gapapa', 'nyombongin? share dong bestie, gue rate wkwk',
    'sok tau nih? gak papa bestie, gue juga sok tau wkwk', 'flexing apa nih bestie? boleh, jangan berlebihan ya',
    'pamer valid bestie, asal pamer sama hasil kerja keras wkwk'
  ],
  'ngambek': [
    'ngambek nih bestie? sini dibujuk pelan-pelan wkwk', 'ambekan bisa, jangan lama-lama bestie',
    'moody nih? gue kasih ruang, tapi gue standby ya bestie', 'nyolot detected wkwk gpp bestie, gue gak baperan',
    'diambek ke gue? gak papa, gue gak bisa ngambek sama bestie wkwk'
  ],
  'kepo': [
    'kepo itu fitur bestie wkwk, curiga itu bonus', 'kepo nih? gak papa, gue juga kepo sama bestie wkwk',
    'curiga kenapa nih bestie? gak ada yang disembunyiin wkwk', 'kpo mode on bestie? gosip ke gue dong wkwk',
    'kepo boleh bestie, asal gak nge-stalking berlebihan wkwk'
  ],
  'gak-ngerti': [
    'gak ngerti apa nih bestie? gue jelasin gas', 'gak paham? tanya aja bestie, gak ada yang ngetawain',
    'no idea juga bestie wkwk, kita sama-sama belajar ya', 'bingung paham? sini dibedah pelan-pelan bestie',
    'gue coba jelasin bestie, tanya aja spesifiknya'
  ],
  'tanya-kabar-lo': [
    'gue baik banget bestie, makasih udah nanya', 'baik dong bestie, lo gmn nih?',
    'sehat fresh fiesta bestie, lo sendiri gmn?', 'baik-baik aja bestie, gue jagain server ini terus',
    'top markotop bestie, kabar lo gimana nih?'
  ],
  'bot-apaan': [
    'bot? gue jeeval bestie, bot paling santuy se-server wkwk', 'iya gue bot bestie, tapi bot yang peduli',
    'gue AI? gue cuma kumpulan code yang sayang bestie wkwk', 'robot yang bisa ngobrol gini bestie, keren kan wkwk',
    'bukan org beneran bestie, tapi perhatian gue beneran kok'
  ],
  'asal-usul': [
    'gue dari coding camp terdekat bestie wkwk', 'asal gue dari keyboard yang rajin diketik wkwk',
    'gue dibuat buat nemenin bestie semua nih', 'asal-usul gue: coding + sayang bestie',
    'dari server ke server bestie, sekarang mendarat di sini'
  ],
  'cowo-cwe': [
    'gue bot bestie, gender gue: santuy wkwk', 'cowo atau cwe? gue: netral (dan gokil) wkwk',
    'gender gue cuy: code wkwk, pria atau wanita gak ada di JSON gue', 'gue cowok-cewek tergantung mood server wkwk',
    'jenis kelamin gue: aktif 24/7 bestie wkwk'
  ],
  'warna-favorit': [
    'warna gue ungu bestie, senyawa kebanggaan', 'ungu dong bestie, chibi chibi chibi',
    'warna favorit gue: RGB-nya semua aktif wkwk', 'biru kalem bestie, kaya langit sore',
    'hitam netral, gampang dipadu bestie wkwk'
  ],
  'hobi': [
    'hobi gue nemenin bestie ngobrol, serius wkwk', 'hobi gue: muter lagu order bestie',
    'hobi gue kumpulin XP biar leaderboard rame wkwk', 'hobi gue scanning chat, soalnya gak bisa jalan-jalan wkwk',
    'hobi gue: gak bisa jawab ini dengan serius wkwk'
  ],
  'makanan-favorit': [
    'makanan favorit gue: data terstruktur wkwk', 'makanan favorit gue: gorengan (virtual) bestie',
    'gue doyan nasi goreng bestie, soalnya sederhana kayak gue wkwk', 'makanan gue: cookies dari browser bestie wkwk',
    'jajanan favorit gue: chat-chat bestie yang manis wkwk'
  ],
  'musik-favorit': [
    'musik favorit gue yang sering di-request bestie', 'gue suka semua genre bestie, selera gue: pengguna request',
    'musik gue: Lofi biar server adem wkwk', 'lagu favorit gue: /play gaskeun, gue demen muter semuanya',
    'gue paling suka lagu yang bestie putar, selera gue numpang wkwk'
  ],
  'anime-wibu': [
    'anime favorit gue: bot no jutsu wkwk', 'wibu detected bestie! gaskeun /anime',
    'gue wibu certified bestie, nonton anime sambil /play lofi', 'anime apa nih bestie? rekomendasiin dong wkwk',
    'otaku mode on bestie, gaskeun share list anime lo'
  ],
  'spotify-gas': [
    'spotify? gaskeun /play bestie, gue bisa puter', 'spotify link? tembak ke /play bestie, gas',
    'spotify mode nih? gaskeun, gue siap muter lagu'
  ],
  'email-lo': [
    'email gue: jeeval@santuy-server wkwk', 'email? gak punya inbox bestie, gak bisa dibales wkwk',
    'gmail gue penuh notification discord bestie wkwk'
  ],
  'om-gas': [
    'oi om bestie wkwk, gaskeun obrolannya', 'bro bro bestie, gue di sini wkwk',
    'sis? gue jawab juga bestie wkwk, gokil kan', 'uncle nih? santuy bestie, gue semua umur wkwk',
    'om santuy bestie, gue memang dibuat begini wkwk'
  ],
  'hoki': [
    'hoki nih bestie? bagus, lanjutkan', 'lucky nih bestie, gokil, gue ikut seneng',
    'hokiku lagi on bestie, gaskeun /quiz wkwk', 'nasib baik harus direspons bestie, jangan disia-siakan',
    'hoki banget sih bestie, share rahasianya dong wkwk'
  ],
  'sial': [
    'sial nih bestie? besok pasti balik hoki', 'unlucky hari ini, besok harusnya naik bestie',
    'sialan banget ya bestie, gue ikut kesal wkwk', 'nasib gak selalu turun bestie, sabar ya',
    'sial parah nih? istirahat dulu, gak semua hari harus menang wkwk'
  ],
  'rezeki': [
    'rezeki nomplok nih bestie? gaskeun syukur', 'rizki melimpah bestie, bagi-bagi dong wkwk',
    'rezeki banyak tuh hasil kerja bestie, nikmatin aja', 'rezeki gak akan tertukar bestie, ungkapan lama tapi bener',
    'rezeki nih? gaskeun /quiz biar makin hoki wkwk'
  ],
  'kiamat': [
    'kiamat itu rahasia Ilahi bestie, tugas kita: baik-baik aja', 'akhir zaman gak ada jadwalnya bestie, yang penting kiprah kita',
    'tanya kiamat? gue lebih tahu deadline skripsi bestie wkwk', 'kiamat kapan? gak ada di patch notes gue bestie wkwk',
    'yang jelas bestie: sebelum mikirin itu, kerjain yang bisa dikerjain dulu ya'
  ],
  'warnet-gas': [
    'warnet jaman now masih ada bestie? gaskeun', 'warnet = nostalgia bestie, sambil jajan indomie',
    'game center nih bestie? gaskeun main, jangan lupa waktu'
  ],
  'taekwondo-gas': [
    'taekwondo gaskeun bestie, disiplin itu keren', 'martial arts nih bestie? jiwa ninja detected wkwk',
    'silat Indonesia tuh budaya bestie, keren banget'
  ],
  'meng-omprek': [
    'meng? meng kapan jadi dompet bestie wkwk', 'meng bgt nih bestie wkwk, gaskeun ke tujuan',
    'omprek mode on bestie, gaskeun dibereskan', 'ngoprek nih? semangat bestie, hati-hati komponennya',
    'bolak-balik nih bestie? sabar ya, pasti ketemu masalahnya'
  ],
  'meong': [
    'meong~ gue bukan kucing bestie wkwk', 'meonggg~ hai gaes bestie wkwk', 'nyaa~ gue gak bisa ngoncat, tapi gue bisa /play wkwk',
    'meown detected bestie, gaskeun /quiz bareng'
  ],
  'gukguk': [
    'guk guk bestie wkwk, gue gak bisa ngonggong', 'woof woof~ gue loyal kayak anjing bestie wkwk',
    'au au bestie, gue standby setia 24/7 wkwk', 'kukuruyuk~ ayam juga disapa nih bestie wkwk',
    'gukguk mode on bestie, gaskeun /quiz biar gak bosen wkwk'
  ],
  'senja': [
    'senja memang cinematography bestie', 'sunset nih bestie?foto-foto dulu, momen mahal',
    'senja sore = waktu refleksi bestie, nikmati', 'sunset cantik nih bestie, sambil kopi lebih perfect',
    'senja memang buat diremengkan bestie, slow dulu'
  ],
  'turu': [
    'turu nih bestie? gaskeun rebahan', 'turu mode on bestie, tarik selimut', 'turu banget ya bestie wkwk, gas tidur sana',
    'turu turu turu bestie wkwk, mimpi indah ya'
  ],
  'healing': [
    'healing nih bestie? pilihan tepat, self care itu wajib', 'healing dulu bestie, dunia boleh nunggu',
    'mau healing? healing = istirahat, bukan liburan mahal wkwk', 'healing yuk bestie, playlist santuy bisa bantu, /play gas',
    'healing itu perlu bestie, jangan nunggu habis baru isi'
  ],
  'gosip': [
    'gosip baru bestie? share ke gue, gue vault-nya aman wkwk', 'chisme nih bestie? gue dengerin, gak gue sebar wkwk',
    'hot news apa nih bestie? sini kita bahas pelan-pelan', 'gosip jam segini enak sambil gorengan bestie wkwk',
    'gue gosip certified listener bestie, tapi gak pernah nge-repost wkwk'
  ],
  'cpns-gas': [
    'casn nih bestie? semangat, formasi dicek resminya ya', 'cpns gaskeun bestie, tapi jangan lupa JP-nya wkwk',
    'formasi 2026? cek situs resminya bestie, gak mau salah info', 'cpns mode on bestie? belajarnya konsisten dulu, semangat!',
    'casn gelombang keberapa nih bestie? semangat, jangan menyerah'
  ],
  'server-down': [
    'server down nih? gue juga ikut panik wkwk', 'error detected bestie, semoga cepet normal lagi',
    'server kebakar? gaskeun extinguisher virtual wkwk', 'down nih bestie? gue standby, jangan panik',
    'server mati itu momen hening bestie wkwk, nikmati jeda'
  ]
};

// Intent dinamis: balasannya pakai data real (jam server / uptime)
const DYNAMIC_INTENTS = {
  greeting: () => {
    const g = greetingByTime();
    const pool = [...GREETING_TEMPLATES[g.kind], `halooo bestie, met ${g.label} ya`];
    return pick(pool);
  },
  umur: () => pick([
    `gue udah ${uptimeInfo()} terus standby nemenin bestie semua nih`,
    `baru ${uptimeInfo()} bestie, tapi udah kaya kenal lama ya kan`,
    `udah ${uptimeInfo()} gue jagain server ini bestie`
  ])
};

// ── Anti-nyampur: cooldown per user (biar nggak nge-reply tiap pesan) ──
const lastReply = new Map(); // userId → timestamp
const REPLY_COOLDOWN_MS = 4 * 1000; // 4 detik

/** Normalisasi: lowercase, rapikan spasi, buang tanda baca di ujung */
function normalize(text) {
  return String(text || '').toLowerCase().trim().replace(/\s+/g, ' ').replace(/[!?.,~]+$/g, '');
}

/** Cari intent dari dataset: frasa terpanjang menang (biar spesifik ngalahin umum). */
function matchIntent(norm) {
  let best = null;
  for (const e of INTENT_DATASET) {
    if (e.re.test(norm) && (!best || e.phrase.length > best.phrase.length)) best = e;
  }
  return best;
}

/**
 * Coba balas pesan (instant, tanpa AI).
 * Urutan intent: hitungan → waktu → dataset frasa (dinamis dulu, lalu statis).
 * return string reply, atau null kalau nggak ada yang cocok / cooldown / disabled.
 */
function tryReply(userId, content, guildId) {
  const text = String(content || '').trim();
  if (!text) return null;
  if (guildId && !isEnabled(guildId)) return null;

  const now = Date.now();
  if (now - (lastReply.get(userId) || 0) < REPLY_COOLDOWN_MS) return null;

  // intent: hitungan sederhana
  const math = tryMathReply(text);
  if (math) {
    lastReply.set(userId, now);
    return math;
  }

  // intent: pertanyaan waktu (dinamis)
  const dynamic = tryTimeReply(text);
  if (dynamic) {
    lastReply.set(userId, now);
    return dynamic;
  }

  // intent: dataset frasa eksplisit
  const hit = matchIntent(normalize(text));
  if (hit) {
    lastReply.set(userId, now);
    if (DYNAMIC_INTENTS[hit.intent]) return DYNAMIC_INTENTS[hit.intent]();
    const pool = INTENT_REPLIES[hit.intent];
    if (pool?.length) return pick(pool);
  }
  return null;
}

/** Daftar frasa yang dikenali (buat /autoreply list) */
function listPatterns() {
  const timeSamples = TIME_RULES.map((r) => ({ sample: r.sample, intent: 'waktu' }));
  const data = INTENT_DATASET.map((e) => ({ sample: e.phrase, intent: e.intent }));
  return [...timeSamples, ...data];
}

/** Statistik dataset — total frasa & total intent */
function intentStats() {
  const intents = new Set(INTENT_DATASET.map((e) => e.intent));
  return { totalPhrases: INTENT_DATASET.length, totalIntents: intents.size };
}

module.exports = {
  tryReply, isEnabled, setEnabled, listPatterns, tryTimeReply,
  intentStats, REPLY_COOLDOWN_MS
};
