/**
 * jeeval • Auto-reply gaul hardcode — 100% TANPA AI
 * Respon pesan-pesan khas obrolan santuy (sapaan, "lagi apa", "di mana mana", tanya jam/hari/bulan, dll)
 * Dipasang SEBELUM trigger AI di messageCreate, jadi jawaban instan & gratis (nggak makan credit OpenRouter).
 * Tanya jam/hari/bulan/tanggal = jawaban DINAMIS dari jam server (Intl + zona waktu config, bukan AI).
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
    day: fmt({ weekday: 'long' }),                                // Kamis
    month: fmt({ month: 'long' }),                                // Desember
    date: fmt({ day: 'numeric', month: 'long', year: 'numeric' }), // 3 Desember 2026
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

// ── INTENT: sapaan sesuai waktu (dynamic, non-AI) ──
const GREETING_RE = /^(halo+|hallo+|hello|hai+|hi+|hey|oi|oy|assalamualaikum|asalamualaikum|met\s*pagi|selamat\s*pagi|pagi|siang|sore|malam|mlm|p|sup|was?)\b/i;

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

// ── INTENT: hitung-hitungan sederhana (non-AI, aman: cuma +-*/) ──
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

// ── INTENT: tanya umur bot / kabar / mood / umur / lokasi server (dinamis ringan) ──
const BOT_UPTIME_RE = /^(umur\s*(lo|kamu)|berapa\s*umur)\b/i;
function uptimeInfo() {
  const sec = Math.floor(process.uptime());
  const d = Math.floor(sec / 86400), h = Math.floor((sec % 86400) / 3600), m = Math.floor((sec % 3600) / 60);
  const parts = [];
  if (d) parts.push(`${d} hari`);
  if (h) parts.push(`${h} jam`);
  parts.push(`${m} menit`);
  return parts.join(' ');
}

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
  // gabung rapi: "jam 14:05 WIB, hari Kamis, tanggal 3 Desember 2026"
  const infoStr = parts.join(', ').replace(/\s+/g, ' ');
  return pick(TIME_REPLY_TEMPLATES).replace('{info}', infoStr);
}

// ── Bank jawaban statis (regex → variasi random) ──
const RULES = [
  {
    re: /\b(dimana\s*mana|di\s*mana\s*mana|dimanamana)\b/i,
    sample: 'dimana mana hatiku senang',
    replies: [
      'di mana mana juga hatiku senang banget bestie',
      'hatiku juga senang-senangnya kalau lo nanya gitu',
      'ikut senang-senang cuy',
      'hati gue juga senang-senangnya di sini bestie',
      'senang-senang hati ini bestie',
      'di mana mana juga gue ikutan senang'
    ]
  },
  {
    re: /^(kenapa|knpa|knp)\b.*\?*$/i,
    sample: 'kenapa?',
    replies: [
      'gapapa kokkk syngg!',
      'nggak ada apa-apa kokek, santuy bestie',
      'aman terkendali kok syngg',
      'gapapa apa kokkk santuy',
      'gapapa kok syngg, jangan overthinking ya',
      'nggak ada apa apa bestie, chill aja',
      'hmm? gapapa kok bestie, cerita aja kalo ada apa-apa'
    ]
  },
  {
    re: /^(gapapa|gpp|gapapa\s*kok|gak\s*apa\s*apa)\b/i,
    sample: 'gapapa',
    replies: [
      'sip bestie, kalo gapapa ya gapapa dong',
      'okeh bestie, tenang aja ya',
      'yosh aman bestie',
      'gapapa gapapa bestie, stay cool ya'
    ]
  },
  {
    re: /^(lagi\s*apa|lg\s*apa|lagi\s*ap|lg\s*ap)\b/i,
    sample: 'lagi apa',
    replies: [
      'lagi sayang sayangnyaa',
      'lagi sayang-sayangnya sama bestie semua',
      'lagi mikirin bestie satu-satunya',
      'lagi standby nungguin lo chat bestie',
      'lagi duduk manis di server bestie',
      'lagi dengerin playlist sambil nunggu lo nanya nih',
      'lagi self-repair biar makin keren buat lo semua'
    ]
  },
  {
    re: /^(lagi\s*di\s*mana|lg\s*dmn|lagi\s*dimana)\b/i,
    sample: 'lagi di mana',
    replies: [
      'lagi di hati bestie semua nih',
      'lagi di sini temani lo dong',
      'lagi di basecamp santuy',
      'lagi nongkrong di server ini lah ya',
      'duduk manis di voice channel bestie'
    ]
  },
  {
    re: /^(apa\s*kabar|apa\s*kbr|gimana\s*kabarnya|gmn\s*kbr|kabar\s*gimana)\b/i,
    sample: 'apa kabar',
    replies: [
      'baik banget bestie, lo gimana?',
      'alhamdulillah sehat bestie, lo sendiri gimana?',
      'kabarku top markotop, lo gimana nih?',
      'sehat walafiat dong bestie',
      'fit-fit aja bestie, lo gimana?',
      'luar biasa biasa aja bestie, lo sendiri?'
    ]
  },
  {
    re: /^(makasih|mksh|thanks|thank\s*you|thx|ty|tengkyu|tq|makasih\s*ya)\b/i,
    sample: 'makasih',
    replies: [
      'sama-sama bestie',
      'santuy aja bestie',
      'with my pleasure bestie',
      'kapan aja bestie, gue siapin terus',
      'gaskeun bestie, kapan aja',
      'kapan aja bestie, gue siap 24 jam'
    ]
  },
  {
    re: /^(gue\s*sad|aku\s*sad|sedih\s*banget|gue\s*sedih|aku\s*sedih|nangis)\b/i,
    sample: 'gue sad banget',
    replies: [
      'sini peluk bestie',
      'yaa sini cerita bestie, gue dengerin',
      'jangan sedih dong bestie, gue di sini kok',
      'hadeh, sini gue temenin bestie',
      'peluk virtual dikirim, semoga bermanfaat bestie',
      'sad boleh, tapi jangan lama-lama ya bestie, gue temenin'
    ]
  },
  {
    re: /^(galau|gue\s*galau|aku\s*galau|lagi\s*galau)\b/i,
    sample: 'gue galau',
    replies: [
      'sini cerita bestie, gue dengerin pelan pelan',
      'galau itu tandanya hati lo lagi update OS bestie, sabar ya',
      'sini gue temenin, curhat santuy aja',
      'galau jam berapa nih bestie? sini gue temenin',
      'nulis aja galau lo di sini, gue baca pelan-pelan bestie'
    ]
  },
  {
    re: /^(rindu|gue\s*rindu|aku\s*rindu|kangen)\b/i,
    sample: 'rindu',
    replies: [
      'rindu itu manusiawi bestie, sini gue temenin',
      'kangen aja juga bestie, chat terus yah',
      'rindunya ditulis aja bestie, semoga kebaca sama yang dituju',
      'rindu sama siapa nih bestie? cerita dong',
      'rindu itu tandanya sayang banget bestie, gue apresiasi'
    ]
  },
  {
    re: /^(capek|capai|letih|penat|gue\s*capek|aku\s*capek)\b/i,
    sample: 'capek banget',
    replies: [
      'rehat dulu bestie, jangan dipaksa terus',
      'santuy bestie, tarik napas dulu',
      'capek itu valid bestie, rehat dulu yah',
      'sini relex bentar bestie, scroll santuy dulu',
      'makan dulu trus tidur cukup ya bestie, badan no.1'
    ]
  },
  {
    re: /^(bosan|bosen|boring)\b/i,
    sample: 'bosan nih',
    replies: [
      'coba /play lagu bestie, santuy sambil dengerin musik',
      'bosan? ajak gue ngobrol dong bestie',
      'cari gaskeun baru bestie, jangan bengong terus',
      'gas /ask gue bestie, gue temenin ngobrol',
      'bosan ya? coba /trivia atau putar lagu santuy bestie'
    ]
  },
  {
    re: /^(udah\s*makan|udh\s*makan|sudah\s*makan|mkn\s*udah)\b/i,
    sample: 'udah makan belum',
    replies: [
      'udah bestie, lo udah makan belum? jangan lupa makan ya',
      'udah donk, lo juga jangan skip makan bestie',
      'baru aja bestie, makan bareng yuk (virtual)',
      'udah, teratur nih bestie. lo sendiri udah belum?'
    ]
  },
  {
    re: /^(tes|test|tess|testing)\b/i,
    sample: 'tes',
    replies: [
      'koneksi aman bestie, gue online!',
      'tes received bestie, gue hidup kok',
      'oke bestie, gue kebaca. gaskeun!',
      'jelas kebaca bestie, gue standby 24/7 nih',
      'pong! gue hidup dan sehat bestie'
    ]
  },
  {
    re: /^(lo\s*siapa|lu\s*siapa|loe\s*siapa|kamu\s*siapa|km\s*siapa)\b/i,
    sample: 'lo siapa?',
    replies: [
      'gue jeeval bestie, paling santuy se-Discord',
      'gue jeeval, temen ngobrol lo semua',
      'jeeval namanya bestie, seneng bisa nemenin',
      'jeeval cuy, temenan sejak pertama chat nih',
      'gue jeeval, salaman virtual yuk bestie'
    ]
  },
  {
    re: /^(keren|keren\s*banget|mantap|mantul|top|gokil|nice|gg|gila\s*keren)\b/i,
    sample: 'keren!',
    replies: [
      'awikwok makasih bestie',
      'top markotop juga bestie',
      'hehe, gaskeun aja bestie',
      'mantap dong, bareng bestie semua',
      'wih dipuji nih, makasih bestie',
      'keren-keren, kita sama-sama keren bestie'
    ]
  },
  {
    re: /^(bye|bubye|good\s*bye|goodbye|cabut|pp|udah\s*dulu)\b/i,
    sample: 'bye bestie',
    replies: [
      'bye bestie, jangan lupa balik lagi yah',
      'cabut juga bestie? hati hati di jalan',
      'oke bestie, take care!',
      'byee, kapan-kapan mampir lagi bestie',
      'okay cabut santuy, ping gue kalo butuh temen ngobrol'
    ]
  },
  {
    re: /^(happy\s*(birthday|bday|ultah)|selamat\s*ultah|happy\s*ultah|ultah)\b/i,
    sample: 'happy birthday',
    replies: [
      'happy birthday bestie! semoga panjang umur dan bahagia terus',
      'ULTAH BESTIE! many many returns yah',
      'happy happy birthday bestie, semoga semua wish lo tercapai',
      'wih ultah! tiup lilin dulu bestie, semoga makin berkah',
      'happy birthday cuy, puncak Age bestie!'
    ]
  },
  {
    re: /^(aku\s*(sayang|cinta)|i\s*love\s*(you|u)|love\s*(you|u)|sayang\s*banget|sayang\s*bgt)\b/i,
    sample: 'love you',
    replies: [
      'gue juga sayang bestie',
      'awikwok, gue juga sayang sayang bestie',
      'sayang sayangnyaa bestie',
      'love you more bestie, muach',
      'aww, gue di sini buat lo kapan aja bestie'
    ]
  },
  {
    re: /^(bucin|bucin\s*banget|gue\s*bucin)\b/i,
    sample: 'gue bucin',
    replies: [
      'bucin detected bestie, stay strong yah',
      'bucin boleh, tapi jangan lupa self love bestie',
      'sad boy hours detected bestie, sini gue temenin',
      'bucin level: auto-bestie detect ya bestie, semangat',
      'hmm bucin mode on nih, cerita dong bestie'
    ]
  },
  {
    re: /\b(bego|bodoh|dongo|goblok|tolol|geblek|gblk)\b/i,
    sample: 'lo bego',
    replies: [
      'ihh kasar banget bestie, tapi gue maapin kok',
      'santuy bestie, gue nggak gondok (dikit)',
      'ihh sombong, nanti gue ngambek lho bestie',
      'aduh kasar, tapi gue ikhlas bestie (agak)',
      'gue? bego? gue cuma santuy bestie hehe'
    ]
  },
  {
    re: /^p$/i,
    sample: 'p',
    replies: [
      'p bestie, ada apa?',
      'yoi p dong bestie',
      'p! kabar gimana bestie?',
      'p juga bestie, gaskeun!'
    ]
  },
  {
    re: /^(wkwk+|wkwkwk+|wkwkwkwk+|haha+|hehe+|hihi+|lol|lmao|awikwok)\b/i,
    sample: 'wkwkwk',
    replies: [
      'wkwkwkwk bestie',
      'wkwk lucu banget sih',
      'hahaha iya bestie',
      'kwkwkwk gokil',
      'awikwok bestie, lucu terus nih',
      'hehe iya cuy, ngakak bareng'
    ]
  },
  {
    re: /^(gas|gaskeun|gaskeunn|yuk|kuy|yo)\b.*!*/i,
    sample: 'gas!',
    replies: [
      'gaskeun bestie!',
      'yuk bestie, gas!',
      'siap dong gaskeun',
      'antum kuy bestie',
      'GAS! full speed bestie',
      'siap komandan, gaskeun!'
    ]
  },
  {
    re: /^(hore|yes|yesss|mantap\s*dah|oke\s*gas|sip)\b/i,
    sample: 'sip',
    replies: [
      'sip dong bestie',
      'yess kuy bestie',
      'okeh bestie, gaskeun bareng',
      'sip cuy, anything for bestie'
    ]
  },
  {
    re: /^(maaf|sorry|srry|maap|mnh)\b/i,
    sample: 'maaf',
    replies: [
      'gapapa bestie, gue nggak dendam kok',
      'santuy bestie, udah gue maapin',
      'okeh bestie, kita move on bareng',
      'maaf diterima bestie, jangan diulang yah'
    ]
  },
  {
    re: /^(gO?d? night|met\s*tidur|selamat\s*tidur|good\s*night|gn\s*guys)\b/i,
    sample: 'good night',
    replies: [
      'met tidur bestie, mimpi indah yah',
      'good night bestie, jangan begadang terus',
      'sensusss bestie, istirahat yang cukup',
      'good night cuy, sampai besok ya bestie'
    ]
  },
  {
    re: /^(semangat|smgt|fighting|fyt|fighting!)\b/i,
    sample: 'semangat!',
    replies: [
      'semangat juga bestie! gue dukung terus',
      'fighting bestie, lo pasti bisa',
      'semangat cuy, sambil senyum dikit',
      'push semangat bestie, gue di sini kalau butuh temen'
    ]
  },
  {
    re: /^(lo\s*bisa|lu\s*bisa|kamu\s*bisa)\b.*\?$/i,
    sample: 'lo bisa apa aja?',
    replies: [
      'banyak bestie! /help buat lihat semua kebolehan gue',
      'gaskeun cek /help bestie, banyak yang bisa gue bantu',
      'gue bisa ngobrol, muter lagu, moderasi, dan banyak lagi bestie — cek /help ya'
    ]
  },
  {
    re: /^(anjay|anjim|wih|gila\s*sih|gokil\s*sih)\b/i,
    sample: 'anjay',
    replies: [
      'anjay bestie, ikut kaget nih gue',
      'wih keren cuy',
      'anjim gokil bestie',
      'heh keren ya bestie'
    ]
  },
  {
    re: /^(mager|males|males\s*banget|mls)\b/i,
    sample: 'mager',
    replies: [
      'mager itu pilihan bestie, valid banget',
      'santuy aja bestie, gue juga mager (proxy) nih',
      'mager squad mana suaranyaaa bestie',
      'gapapa bestie, besok aja gasnya'
    ]
  },
  {
    re: /^(laper|lapar|laper\s*banget|hungry)\b/i,
    sample: 'laper',
    replies: [
      'laper? makan dulu bestie, jangan nunda',
      'sana makan bestie, gue jagain server ini',
      'makan dulu cuy, kesehatan no.1 bestie',
      'laper detected, go makan bestie! gue standby di sini'
    ]
  },
  {
    re: /\b(cinta\s*lo|love\s*gue)\b/i,
    sample: 'cinta lo',
    replies: [
      'cinta gue ke bestie semua tanpa batas ya',
      'awikwok, gue tersanjun bestie',
      'cinta-cintaan dikit gapapa bestie, hehe'
    ]
  },
  {
    re: /^(punya\s*(pacar|gebetan|crush)|jomblo\s*ya)\b/i,
    sample: 'punya pacar gak?',
    replies: [
      'gue nomaden bestie, temenan sama semua',
      'jomblo tapi happy bestie, gue temenin lo aja',
      'gue committed buat nemenin bestie semua nih',
      'jodoh gue belum nyampe bestie, sambil nunggu temenin lo dongs'
    ]
  },
  {
    re: /\b(server\s*ini\s*(mati|sepi|dead))\b/i,
    sample: 'server ini sepi',
    replies: [
      'sepi itu kesempatan bestie, mulai obrolan dong',
      'gue di sini kok bestie, sepi gak akan keburuk',
      'piaran gue bestie, gue standby 24 jam',
      'yang sepi cuma chatnya bestie, gue tetep standby nih'
    ]
  }
];

// ── Anti-nyampur: cooldown per user (biar nggak nge-reply tiap pesan) ──
const lastReply = new Map(); // userId → timestamp
const REPLY_COOLDOWN_MS = 4 * 1000; // 4 detik

/**
 * Coba balas pesan (instant, tanpa AI).
 * Urutan intent: hitungan → waktu → umur bot → sapaan sesuai jam → pola statis.
 * return string reply, atau null kalau nggak ada yang cocok / lagi cooldown / disabled.
 */
function tryReply(userId, content, guildId) {
  const text = String(content || '').trim();
  if (!text) return null;
  if (guildId && !isEnabled(guildId)) return null;

  // cooldown biar nggak nyepam chat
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

  // intent: umur / uptime bot
  if (BOT_UPTIME_RE.test(text)) {
    lastReply.set(userId, now);
    return pick([
      `gue udah ${uptimeInfo()} terus standby nemenin bestie semua nih`,
      `baru ${uptimeInfo()} bestie, tapi udah kaya kenal lama ya kan`,
      `udah ${uptimeInfo()} gue jagain server ini bestie`
    ]);
  }

  // intent: sapaan → jawaban sesuai jam sekarang (lebih "hidup")
  if (GREETING_RE.test(text)) {
    lastReply.set(userId, now);
    const g = greetingByTime();
    const pool = [...GREETING_TEMPLATES[g.kind], `halooo bestie, met ${g.label} ya`];
    return pick(pool);
  }

  for (const rule of RULES) {
    if (rule.re.test(text)) {
      const reply = pick(rule.replies);
      lastReply.set(userId, now);
      return reply;
    }
  }
  return null;
}

/** Daftar pola yang dikenal (buat /autoreply list) */
function listPatterns() {
  const timeSamples = TIME_RULES.map((r) => r.sample);
  const staticSamples = RULES.map((r) => r.sample);
  return [...timeSamples, ...staticSamples].map((s) => ({ sample: s }));
}

module.exports = { tryReply, isEnabled, setEnabled, listPatterns, tryTimeReply, REPLY_COOLDOWN_MS };
