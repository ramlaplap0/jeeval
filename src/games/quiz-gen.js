/**
 * Generator soal matematika buat quiz-bank — semua angka dihitung real,
 * format: pertanyaan Indonesia, jawaban string, 3 pengecoh unik ±kecil.
 * Output: array { id, cat, q, a, wrong, check } — di-merge ke QUIZ_BANK.
 */
function rnd(min, max) { return Math.floor(Math.random() * (max - min + 1)) + min; }

/** Pengecoh unik sekitar jawaban (untuk jawaban numerik) */
function numWrong(ans) {
  const set = new Set();
  const deltas = [1, -1, 2, -2, 3, -3, 10, -10];
  let i = 0;
  while (set.size < 3 && i < deltas.length * 3) {
    const d = deltas[i % deltas.length] * (1 + Math.floor(i / deltas.length));
    const v = ans + d;
    if (v !== ans && v > 0) set.add(v);
    i++;
  }
  // fallback biar pasti 3
  let extra = 1;
  while (set.size < 3) { if (ans + extra !== ans) set.add(ans + extra); extra++; }
  return [...set];
}

const TEMPLATES = [
  { // penjumlahan
    gen: () => { const x = rnd(12, 89), y = rnd(12, 89); return { q: `${x} + ${y} = ?`, a: x + y, check: `${x}+${y}` }; }
  },
  { // pengurangan
    gen: () => { const x = rnd(40, 99), y = rnd(10, 39); return { q: `${x} − ${y} = ?`, a: x - y, check: `${x}-${y}` }; }
  },
  { // perkalian
    gen: () => { const x = rnd(3, 12), y = rnd(3, 12); return { q: `${x} × ${y} = ?`, a: x * y, check: `${x}*${y}` }; }
  },
  { // pembagian pasti
    gen: () => { const y = rnd(3, 12), a = rnd(3, 12); return { q: `${y * a} ÷ ${y} = ?`, a, check: `${y * a}/${y}` }; }
  },
  { // campuran
    gen: () => { const x = rnd(2, 9), y = rnd(2, 9), z = rnd(1, 9); return { q: `${x} + ${y} × ${z} = ?`, a: x + y * z, check: `${x}+${y}*${z}` }; }
  },
  { // persen
    gen: () => { const p = [10, 15, 20, 25, 50, 75][rnd(0, 5)], n = [100, 200, 300, 400, 500, 600][rnd(0, 5)]; return { q: `${p}% dari ${n} = ?`, a: p * n / 100, check: `${p}/100*${n}` }; }
  },
  { // jam→menit
    gen: () => { const h = rnd(2, 9); return { q: `${h} jam = berapa menit?`, a: h * 60, check: `${h}*60` }; }
  },
  { // hari→jam
    gen: () => { const d = rnd(2, 7); return { q: `${d} hari = berapa jam?`, a: d * 24, check: `${d}*24` }; }
  },
  { // keliling persegi
    gen: () => { const s = rnd(3, 15); return { q: `Keliling persegi dengan sisi ${s} cm?`, a: 4 * s, check: `4*${s}` }; }
  },
  { // luas persegi panjang
    gen: () => { const p = rnd(4, 12), l = rnd(3, 9); return { q: `Luas persegi panjang ${p} cm × ${l} cm?`, a: p * l, check: `${p}*${l}` }; }
  },
  { // kuadrat
    gen: () => { const n = rnd(4, 15); return { q: `${n}² = ?`, a: n * n, check: `${n}*${n}` }; }
  },
  { // akar sempurna
    gen: () => { const n = rnd(4, 15); return { q: `√${n * n} = ?`, a: n, check: `Math.sqrt(${n * n})` }; }
  },
  { // deret +5
    gen: () => { const s = rnd(2, 20); return { q: `Lanjutkan deret: ${s}, ${s + 5}, ${s + 10}, ... angka berikutnya?`, a: s + 15, check: `${s}+15` }; }
  },
  { // setengah
    gen: () => { const n = rnd(2, 20) * 2; return { q: `Setengah dari ${n} = ?`, a: n / 2, check: `${n}/2` }; }
  },
  { // double
    gen: () => { const n = rnd(12, 60); return { q: `Dua kali ${n} = ?`, a: n * 2, check: `${n}*2` }; }
  },
  { // sisa bagi
    gen: () => { const y = rnd(3, 9), q1 = rnd(2, 12), r = rnd(1, y - 1); return { q: `Sisa dari ${y * q1 + r} ÷ ${y}?`, a: r, check: `${y * q1 + r}%${y}` }; }
  },
  { // uang
    gen: () => { const n = rnd(3, 10), h = 5000; return { q: `Harga 1 pensil Rp${h.toLocaleString('id-ID')}. ${n} pensil berapa rupiah?`, a: n * h, check: `${n}*${h}` }; }
  },
  { // berat
    gen: () => { const k = rnd(2, 12); return { q: `${k} kg = berapa gram?`, a: k * 1000, check: `${k}*1000` }; }
  },
  { // kecepatan sederhana (km/jam × jam = km)
    gen: () => { const v = rnd(30, 90), t = rnd(2, 5); return { q: `Motor jalan ${v} km/jam selama ${t} jam. Total km?`, a: v * t, check: `${v}*${t}` }; }
  },
  { // rata-rata
    gen: () => { const a1 = rnd(2, 12), a2 = a1 + rnd(1, 6), a3 = a2 + rnd(1, 6); return { q: `Rata-rata dari ${a1}, ${a2}, ${a3}?`, a: (a1 + a2 + a3) / 3, check: `(${a1}+${a2}+${a3})/3` }; }
  }
];

/** Generate `count` soal matematika dengan id prefix 'mG' */
function genMath(count) {
  const out = [];
  const seenQ = new Set();
  let i = 0;
  while (out.length < count && i < count * 30) {
    const t = TEMPLATES[i % TEMPLATES.length];
    const { q, a, check } = t.gen();
    const key = q.replace(/\s+/g, '');
    if (!seenQ.has(key) && Number.isFinite(a)) {
      seenQ.add(key);
      const aStr = String(a);
      out.push({ id: `mG${out.length + 1}`, cat: 'matematika', q, a: aStr, wrong: numWrong(a).map(String), check });
    }
    i++;
  }
  return out;
}

module.exports = { genMath };
