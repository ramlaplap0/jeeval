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
