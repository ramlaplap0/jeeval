/**
 * jeeval • Bank soal Duel Quiz — 260+ soal, 3 kategori:
 *  - umum      : pengetahuan umum (Indonesia + dunia) — 76
 *  - matematika: matematika dasar — 16 manual + ~68 generated (field `check` di-verify di test)
 *  - english   : vocabulary Inggris level A1 & A2 (CEFR) — 76
 * Format: { id, cat, q, a, wrong: [3 pengecoh] }
 */
const { EXTRA_UMUM, EXTRA_ENGLISH } = require('./quiz-bank-extra');
const { genMath } = require('./quiz-gen');

const QUIZ_BANK_BASE = [
  // ── 🌍 Pengetahuan Umum (16) ──────────────────────────────
  { id: 'u01', cat: 'umum', q: 'Apa ibu kota Indonesia?', a: 'Jakarta', wrong: ['Bandung', 'Surabaya', 'Medan'] },
  { id: 'u02', cat: 'umum', q: 'Siapa presiden pertama Indonesia?', a: 'Soekarno', wrong: ['Suharto', 'Habibie', 'Megawati'] },
  { id: 'u03', cat: 'umum', q: 'Planet terbesar di tata surya?', a: 'Jupiter', wrong: ['Saturnus', 'Neptunus', 'Bumi'] },
  { id: 'u04', cat: 'umum', q: 'Planet terdekat dari Matahari?', a: 'Merkurius', wrong: ['Venus', 'Bumi', 'Mars'] },
  { id: 'u05', cat: 'umum', q: 'Gas yang paling dibutuhkan manusia untuk bernapas?', a: 'Oksigen', wrong: ['Nitrogen', 'Helium', 'Karbon dioksida'] },
  { id: 'u06', cat: 'umum', q: 'Hewan tercepat di darat?', a: 'Cheetah', wrong: ['Kuda', 'Singa', 'Jerapah'] },
  { id: 'u07', cat: 'umum', q: 'Hewan terbesar di dunia?', a: 'Paus biru', wrong: ['Gajah afrika', 'Jerapah', 'Hiu paus'] },
  { id: 'u08', cat: 'umum', q: 'Lambang negara Indonesia?', a: 'Garuda Pancasila', wrong: ['Komodo', 'Harimau', 'Elang Jawa'] },
  { id: 'u09', cat: 'umum', q: 'Ada berapa hari dalam seminggu?', a: '7', wrong: ['5', '6', '10'] },
  { id: 'u10', cat: 'umum', q: 'Ada berapa warna pelangi?', a: '7', wrong: ['5', '6', '8'] },
  { id: 'u11', cat: 'umum', q: 'Tari Kecak berasal dari daerah?', a: 'Bali', wrong: ['Jawa Tengah', 'Padang', 'Papua'] },
  { id: 'u12', cat: 'umum', q: 'Sungai terpanjang di Indonesia?', a: 'Kapuas', wrong: ['Mahakam', 'Musi', 'Bengawan Solo'] },
  { id: 'u13', cat: 'umum', q: 'Puncak gunung tertinggi di Indonesia?', a: 'Puncak Jaya', wrong: ['Semeru', 'Rinjani', 'Kerinci'] },
  { id: 'u14', cat: 'umum', q: 'Apa ibu kota Jepang?', a: 'Tokyo', wrong: ['Osaka', 'Kyoto', 'Seoul'] },
  { id: 'u15', cat: 'umum', q: 'Apa mata uang Jepang?', a: 'Yen', wrong: ['Won', 'Yuan', 'Ringgit'] },
  { id: 'u16', cat: 'umum', q: 'Hewan berkantung yang terkenal dari Australia?', a: 'Kangguru', wrong: ['Gajah', 'Jerapah', 'Zebra'] },

  // ── ➗ Matematika Dasar (16) — semua terverifikasi via field `check` ──
  { id: 'm01', cat: 'matematika', q: '12 + 15 = ?', a: '27', wrong: ['26', '28', '37'], check: '12+15' },
  { id: 'm02', cat: 'matematika', q: '8 × 7 = ?', a: '56', wrong: ['48', '54', '64'], check: '8*7' },
  { id: 'm03', cat: 'matematika', q: '100 − 45 = ?', a: '55', wrong: ['54', '65', '45'], check: '100-45' },
  { id: 'm04', cat: 'matematika', q: '45 ÷ 9 = ?', a: '5', wrong: ['9', '6', '4'], check: '45/9' },
  { id: 'm05', cat: 'matematika', q: '7 × 6 = ?', a: '42', wrong: ['36', '48', '40'], check: '7*6' },
  { id: 'm06', cat: 'matematika', q: '3 × 3 × 3 = ?', a: '27', wrong: ['9', '12', '30'], check: '3*3*3' },
  { id: 'm07', cat: 'matematika', q: '15% dari 200 = ?', a: '30', wrong: ['20', '25', '35'], check: '0.15*200' },
  { id: 'm08', cat: 'matematika', q: '12 × 12 = ?', a: '144', wrong: ['124', '132', '148'], check: '12*12' },
  { id: 'm09', cat: 'matematika', q: '9 × 9 = ?', a: '81', wrong: ['72', '99', '89'], check: '9*9' },
  { id: 'm10', cat: 'matematika', q: '144 ÷ 12 = ?', a: '12', wrong: ['11', '14', '24'], check: '144/12' },
  { id: 'm11', cat: 'matematika', q: '2 + 2 × 3 = ?', a: '8', wrong: ['12', '10', '7'], check: '2+2*3' },
  { id: 'm12', cat: 'matematika', q: '2 jam = berapa menit?', a: '120', wrong: ['60', '100', '240'], check: '2*60' },
  { id: 'm13', cat: 'matematika', q: 'Keliling persegi dengan sisi 5 cm?', a: '20', wrong: ['25', '15', '10'], check: '4*5' },
  { id: 'm14', cat: 'matematika', q: '17 − 8 = ?', a: '9', wrong: ['8', '10', '7'], check: '17-8' },
  { id: 'm15', cat: 'matematika', q: '25 × 4 = ?', a: '100', wrong: ['80', '90', '125'], check: '25*4' },
  { id: 'm16', cat: 'matematika', q: '6 × 11 = ?', a: '66', wrong: ['60', '68', '72'], check: '6*11' },

  // ── 🔤 English Vocabulary A1/A2 (16) ──────────────────────
  { id: 'e01', cat: 'english', q: "Bahasa Inggrisnya 'buku'?", a: 'book', wrong: ['brick', 'boot', 'brook'] },
  { id: 'e02', cat: 'english', q: "Bahasa Inggrisnya 'sekolah'?", a: 'school', wrong: ['scholar', 'schedule', 'sky'] },
  { id: 'e03', cat: 'english', q: "Bahasa Inggrisnya 'teman'?", a: 'friend', wrong: ['friendly', 'family', 'finder'] },
  { id: 'e04', cat: 'english', q: "Bahasa Inggrisnya 'lapar'?", a: 'hungry', wrong: ['angry', 'thirsty', 'sleepy'] },
  { id: 'e05', cat: 'english', q: "Apa arti kata 'cheap'?", a: 'Murah', wrong: ['Mahal', 'Cepat', 'Berat'] },
  { id: 'e06', cat: 'english', q: "Apa arti kata 'borrow'?", a: 'Meminjam', wrong: ['Membeli', 'Menyimpan', 'Menjual'] },
  { id: 'e07', cat: 'english', q: "Bahasa Inggrisnya 'selamat pagi'?", a: 'good morning', wrong: ['good night', 'good evening', 'good afternoon'] },
  { id: 'e08', cat: 'english', q: "Bahasa Inggrisnya 'kunci'?", a: 'key', wrong: ['kite', 'king', 'kitchen'] },
  { id: 'e09', cat: 'english', q: "Apa arti kata 'always'?", a: 'Selalu', wrong: ['Sering', 'Kadang-kadang', 'Tidak pernah'] },
  { id: 'e10', cat: 'english', q: "Apa arti kata 'kitchen'?", a: 'Dapur', wrong: ['Kamar', 'Kamar mandi', 'Ruang tamu'] },
  { id: 'e11', cat: 'english', q: "Bahasa Inggrisnya 'hari Minggu'?", a: 'Sunday', wrong: ['Monday', 'Saturday', 'Sunny'] },
  { id: 'e12', cat: 'english', q: "Apa arti kata 'weather'?", a: 'Cuaca', wrong: ['Musim', 'Hujan', 'Angin'] },
  { id: 'e13', cat: 'english', q: "Bahasa Inggrisnya 'mata'?", a: 'eye', wrong: ['ear', 'arm', 'egg'] },
  { id: 'e14', cat: 'english', q: "Apa arti kata 'beach'?", a: 'Pantai', wrong: ['Gunung', 'Danau', 'Hutan'] },
  { id: 'e15', cat: 'english', q: "Apa arti kata 'nephew'?", a: 'Keponakan laki-laki', wrong: ['Paman', 'Sepupu', 'Cucu'] },
  { id: 'e16', cat: 'english', q: "Bahasa Inggrisnya angka 'dua'?", a: 'two', wrong: ['too', 'to', 'ten'] }
];

// — merge: 48 base (dengan cat) + 60 umum extra + 60 english extra + ~68 matematika generated —
const BASE = QUIZ_BANK_BASE.map((q) => ({ ...q, cat: q.cat || 'umum' }));
const MATH_GEN = genMath(68);
const QUIZ_BANK = [
  ...BASE,
  ...EXTRA_UMUM.map((q) => ({ ...q, cat: 'umum' })),
  ...EXTRA_ENGLISH.map((q) => ({ ...q, cat: 'english' })),
  ...MATH_GEN
];

const CAT_LABEL = {
  umum: '🌍 Pengetahuan Umum',
  matematika: '➗ Matematika Dasar',
  english: '🔤 English A1/A2'
};

module.exports = { QUIZ_BANK, CAT_LABEL };
