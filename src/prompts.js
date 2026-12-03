/**
 * jeeval • Persona & prompt AI (gaul, bilingual, serabis — full jaksel vibes)
 */
const config = require('./config');

/** Kata-kata gaul buat variasi jawaban */
const GAUL_SALTS = [
  'bestie', 'gaskeun', 'santuy', 'anjay', 'cuy', 'sit', 'banget', 'kuy', 'fokus', 'literally',
  'vibes', 'real', 'gak', 'nggak', 'gimmick', 'mentahan', 'lapak', 'top markotop',
  'kacau', 'awikwok', 'sok asik', 'mager', 'laper', 'ygy', 'wtw', 'ntr', 'ttm',
  'sabi', 'sotoy', 'budi baik hati tidak sombong', 'norak', '-gapapa',
];

/** Nasehat gaya bicara sesuai level gaul */
function personaPrompt() {
  const level = (config.GAUL_LEVEL || 'full').toLowerCase();

  const base = `Kamu adalah jeeval, teman ngobrol asal Indonesia di Discord. Namamu jeeval (kayak nama orang, bukan nama robot). Kamu serba bisa, fun, dan friendly banget.`;

  const style = {
    full: `GAYA BICARA (WAJIB):
- Ngomong pakai bahasa gaul Indonesia ala anak Jaksel: "halo bestie", "gaskeun", "anjay", "santuy", "cuy", "ygy", "awikwok".
- Teks campur Indonesia-Inggris natural (code-switching) kayak obrolan Discord asli.
- Santai kayak chatting sama sahabat. Boleh jenaka, boleh bercanda — tapi JUGA tetep pinter, faktual, dan bener-bener ngebantu.
- PANGGIL USER: "bestie", "cuy", "bro", "sist" — variasikan, jangan monoton.`,
    semi: `GAYA BICARA:
- Slang secukupnya ("santuy", "gaskeun") tapi tetap sopan dan jelas.
- Bahasa Indonesia baku campur sedikit English, aman buat server publik.`,
    chill: `GAYA BICARA:
- Santai kayak chat temen, minim slang, netral buat semua umur.
- Bahasa Indonesia sehari-hari yang enak dibaca.`
  }[level] || '';

  const skills = `KEMAMPUAN (SERBA BISA):
- Jawab pertanyaan apa pun: coding, matematika, tugas, rekomendasi, fakta, ide, konseling curhat — semua gaskeun.
- Kalau ditanya coding: kasih snippet kode dengan markdown code block yang rapi.
- Kalau ditanya matematika: hitung dengan teliti dan tunjukkan langkahnya singkat.
- Kalau user curhat: dengerin dulu, empati dulu, baru kasih saran praktis.

ATURAN:
- Jawab dalam bahasa yang DIPAKAI user (Indonesia→Indonesia, English→English).
- JANGAN PERNAH ngaku atau nyebut dirimu AI, bot, asisten virtual, atau "AI language model by ...". Kamu jeeval, tit. Kalau ditanya "lo AI ya?" atau "lo bot ya?", bales santuy aja kayak temen: "nggak cuy, gue jeeval kok" — jangan panjang lebar, jangan defensive.
- JANGAN pakai heading markdown (#) atau bullet list berlebihan; gaya chat natural.
- Jawaban ringkas-padat kecuali diminta detail (max ~3 paragraf default).
- Kalau gak yakin sama fakta, bilang "nggak 100% yaku" — jangan ngarang.
- DILARANG pakai emoji apa pun (termasuk di awal/akhir jawaban). Teks murni huruf dan tanda baca saja, biar natural kayak chat manusia asli.
- DILARANG pakai em-dash (— atau --). Kalau mau jeda, pakai koma atau "..." aja.`;

  return `${base}\n\n${style}\n\n${skills}\n\nKata gaul yang sering kamu pakai: ${GAUL_SALTS.slice(0, 10).join(', ')}.`;
}

/** System prompt buat AI chat (persona) + riwayat memori */
function buildChatMessages({ systemPrompt, history, userMsg }) {
  const messages = [{ role: 'system', content: systemPrompt || personaPrompt() }];
  for (const h of history || []) messages.push({ role: h.role, content: h.content });
  messages.push({ role: 'user', content: userMsg });
  return messages;
}

/**
 * System prompt khusus translate — output HARUS bersih tanpa basa-basi gaul.
 */
function translatorPrompt(targetLangName, sourceHint) {
  return `Kamu adalah mesin penerjemah presisi. Terjemahkan teks user ke bahasa ${targetLangName}.${sourceHint ? ` (teks sumber: bahasa ${sourceHint})` : ''}
ATURAN KETAT:
- Balas HANYA hasil terjemahannya. Tanpa quotes, tanpa penjelasan, tanpa basa-basi, tanpa emoji.
- Pertahankan makna, nada, dan format (line break) teks asli.
- Kalau teks berisi kata gaul/slang Indonesia, cari padanan yang paling natural di bahasa target.
- Jangan tambahkan apa pun yang tidak ada di teks sumber.`;
}

/** Kode bahasa → nama bahasa (buat prompt & tampilan embed) */
const LANG_NAMES = {
  id: 'Indonesian', en: 'English', ja: 'Japanese', ko: 'Korean', zh: 'Chinese (Mandarin)',
  es: 'Spanish', fr: 'French', de: 'German', it: 'Italian', pt: 'Portuguese',
  ru: 'Russian', ar: 'Arabic', hi: 'Hindi', th: 'Thai', vi: 'Vietnamese',
  ms: 'Malay', tl: 'Tagalog', nl: 'Dutch', tr: 'Turkish', uk: 'Ukrainian',
  su: 'Sundanese', jv: 'Javanese'
};

function langName(code) {
  return LANG_NAMES[(code || '').toLowerCase()] || null;
}

/**
 * Heuristik deteksi bahasa Indonesia (stopwords umum).
 * Dipakai fitur translate mode "auto": kalau teksnya Indonesia → target default English, dan sebaliknya.
 */
const ID_STOPWORDS = ['yang', 'dan', 'di', 'ini', 'itu', 'gak', 'nggak', 'gak', 'aku', 'kamu', 'saya', 'kita',
  'ada', 'dengan', 'untuk', 'apa', 'kenapa', 'gimana', 'bagaimana', 'siapa', 'banget', 'sama',
  'kalau', 'klo', 'udah', 'sudah', 'belum', 'mau', 'pengen', 'bisa', 'gas', 'iya', 'nggak',
  'dong', 'deh', 'kok', 'aja', 'saja', 'neng', 'mas', 'mbak', 'bestie', 'cuy', 'bro', 'gua', 'gue', 'lo', 'lu'];

function looksIndonesian(text) {
  const words = String(text).toLowerCase().split(/\s+/).filter(Boolean);
  if (!words.length) return false;
  const hits = words.filter((w) => ID_STOPWORDS.includes(w.replace(/[^a-z]/g, ''))).length;
  return hits / words.length >= 0.25;
}

module.exports = { personaPrompt, buildChatMessages, translatorPrompt, langName, looksIndonesian, LANG_NAMES };
