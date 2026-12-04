# 🚀 jeeval — Bot Discord Premium, Gaul & Serbabisa

> Bot Discord dengan AI OpenRouter yang ngomong **full gaul ala Jaksel** 🗿, bilingual (Indonesia ⇄ Inggris), serba bisa: AI chat, translate, moderasi lengkap, music YouTube, leveling XP — dan **jalan mulus di Termux (HP Android)** lo!

```
╔══════════════════════════════════════════╗
║  🤖 AI Chat gaul + inget konteks per user  ║
║  🌍 Translate 24+ bahasa, auto-detect      ║
║  🔨 Moderasi + anti-spam otomatis          ║
║  🎵 Music YouTube + SPOTIFY (queue, volume) ║
║  ⚡ Leveling XP + rank card + leaderboard   ║
║  👋 Welcome member baru + auto-role         ║
║  🎈 Auto-reply gaul instan (non-AI)         ║
║  🎮 4 game duel berdua + XP reward          ║
║  📱 100% jalan di Termux — tanpa ffmpeg!   ║
╚══════════════════════════════════════════╝
```

---

## 📑 Daftar Isi
1. [Persiapan (5 menit)](#1-persiapan)
2. [Install di Termux](#2-install-di-termux)
3. [Setting bot di Discord Developer Portal](#3-setting-bot-di-discord)
4. [Nyalain bot-nya](#4-nyalain-bot-nya)
5. [Cara pakai semua fitur](#5-cara-pakai)
6. [Biarkan bot jalan 24/7 di Termux](#6-biarkan-bot-jalan-247)
7. [Konfigurasi lanjutan](#7-konfigurasi-lanjutan)
8. [Troubleshooting](#8-troubleshooting)

---

## 1. 🧰 Persiapan

Yang lo butuhin cuma 2 hal:

| Yang dibutuhin | Ambil di mana | Gratis? |
|---|---|---|
| **Token bot Discord** | [discord.com/developers/applications](https://discord.com/developers/applications) | ✅ Gratis |
| **API key OpenRouter** | [openrouter.ai/keys](https://openrouter.ai/keys) | ✅ Daftar gratis, bayar per pakai |

> 💡 **Soal biaya OpenRouter:** model default bot ini (`z-ai/glm-5.3-flash`) itu **super murah** — sekitar **$0.0000005/karakter**-ish. Chat santai sebulan bisa cuma **$1–2**. Mau gratis total? Set `AI_MODEL=google/gemma-4-31b-it:free` di `.env` (model free kadang lebih sibuk/lemot).

> 💡 **HP & internet:** Termux + bot AI nggak butuh HP kenceng — yang penting stabil internetnya. RAM 2GB udah cukup.

---

## 2. 📱 Install di Termux

### Langkah 1 — Install Termux
Download Termux dari **F-Droid** (yang di Play Store udah lama nggak di-update):
- F-Droid: `https://f-droid.org/packages/com.termux/` — cari "Termux", install.

### Langkah 2 — Install Node.js
Buka Termux, ketik:
```bash
pkg update -y && pkg install -y nodejs-lts git
```
Cek berhasil:
```bash
node -v    # harus muncul v18 atau lebih baru
```

### Langkah 3 — Masukin file bot
Extract file bot (zip `jeeval-bot.zip`) ke HP, misal ke folder `~/jeeval`. Cara gampang lewat Termux:
```bash
# kalau zip-nya ada di folder Download HP
cd ~
unzip /sdcard/Download/jeeval-bot.zip -d jeeval
cd jeeval
```
> Kalau belum ada `unzip`: `pkg install -y unzip`

### Langkah 4 — Install dependencies bot
```bash
bash install-termux.sh
```
Script ini otomatis: cek Node.js → `npm install` → bikin file `.env` → cek token. ±2–4 menit, sabar ya bestie ☕.

---

## 3. 🤖 Setting Bot di Discord Developer Portal

### 3a — Bikin aplikasi & ambil token
1. Buka [discord.com/developers/applications](https://discord.com/developers/applications) → **New Application** → kasih nama (misal `jeeval`) → **Create**.
2. Tab **Bot** → scroll ke bawah → klik **Reset Token** → copy token. ⚠️ **Token = kunci rumah lo. Jangan pernah dibagi-bagi.**
3. Di tab **Bot** juga, aktifin **PRIILEGED GATEWAY INTENTS**:
   - ✅ **SERVER MEMBERS INTENT** (buat fitur welcome)
   - ✅ **MESSAGE CONTENT INTENT** (buat chat AI via `ai!`/mention/DM)
   - Klik **Save Changes**.

### 3b — Invite bot ke server lo
Tab **OAuth2 → URL Generator**:
- Scopes: centang ✅ `bot`
- Bot Permissions: centang yang dibutuhin:
  ✅ Send Messages, ✅ Read Message History, ✅ Embed Links, ✅ Add Reactions,
  ✅ Kick Members, ✅ Ban Members, ✅ Moderate Members, ✅ Manage Messages,
  ✅ Manage Roles, ✅ Connect, ✅ Speak, ✅ Mute Members
- Copy URL yang muncul di bawah → buka di browser → pilih server lo → authorize.

> Atau invite cepat (ganti `APP_ID_LO` dengan Application ID dari tab "General Information"):
> `https://discord.com/oauth2/authorize?client_id=APP_ID_LO&scope=bot&permissions=1099780064`

### 3c — Ambil API key OpenRouter
1. Buka [openrouter.ai](https://openrouter.ai) → daftar/login.
2. Klik **Keys** → **Create Key** → kasih nama bebas → copy key (`sk-or-...`).

### 3d — Isi konfigurasi
Di Termux (masih di folder bot):
```bash
nano .env
```
Isi dua baris ini:
```env
DISCORD_TOKEN=token_bot_yang_tadi_dicopy
OPENROUTER_API_KEY=sk-or-v1-xxxxxxxxxxxxxxxx
```
Save: tekan `Ctrl+O` → Enter → `Ctrl+X`.

---

## 4. ▶️ Nyalain bot-nya

```bash
bash start.sh
```

Kalau berhasil, muncul:
```
🚀 jeeval online sebagai jeeval#1234 — 1 server
✅ 29 slash commands terdaftar ke Discord
```

Tes di Discord: ketik `ai! halo bestie, apa kabar?` — bot bakal bales gaya gaul! 🗿
> ⏳ Slash command (`/ask`, dll) butuh waktu ±1 menit–1 jam buat muncul di client Discord (global registration). Nggak muncul-muncul? Restart app Discord lo.

---

## 5. 🎮 Cara pakai semua fitur

### 🤖 AI — 4 cara manggil (semua bisa!)
| Cara | Contoh |
|---|---|
| **Slash command** | `/ask` + prompt: `bikinin resep indomie pake AI` |
| **Prefix chat** | `ai! gimana cara bikin bot discord?` |
| **Mention** | `@jeeval rekomendasiin lagu buat males kerja` |
| **DM (private)** | DM langsung ke bot: `bestie, gue lagi galau banget 😭` |

**Fitur AI:**
- `/translate text: ... target: Japanese` — terjemahin ke 24+ bahasa, auto-detect
- `/resetmemory` — hapus ingatan obrolan (bot inget konteks ±10 pasangan chat per user!)
- Jawaban AI ada tombol **🔄 Regenerate** kalau jawabannya kurang nendang
- Output AI **natural tanpa emoji & tanpa em-dash** — gaya chat manusia asli, bukan gaya bot AI

### 🎈 Auto-reply gaul (instan, non-AI)
Bot juga bales pesan-pesan khas obrolan santuy **tanpa lewat AI** (instan & gratis):

| Lo bilang | Bot bales (contoh) |
|---|---|
| `dimana mana hatiku senang` | `di mana mana juga hatiku senang banget bestie` |
| `lagi apa` | `lagi sayang sayangnyaa` |
| `kenapa` | `gapapa kokkk syngg!` |
| `jam berapa` / `hari apa` / `bulan apa` / `tanggal berapa` | jawaban **real dari jam server** (zona WIB): `sekarang jam 14:05 WIB, hari Kamis` — non-AI |
| `gue galau` / `rindu` / `capek` / `bosan` / `udah makan?` / `lo siapa?` / `bye` / `happy birthday` / `love you` | variasi jawaban gaul random |
| `halo` / `p` / `wkwkwk` / `gue sad` / `gas!` | dibales variasi jawaban gaul random |

- **Intent dataset eksplisit**: 1255+ frasa dipetakan ke **118 intent** (`halo → greeting`, `hujan → cuaca`, `nugas → deadline`, `gosip → chisme`, `susah tidur → insomnia`, dst — persis kayak dataset NLU kecil-kecilan) — diambil random biar nggak monoton
- **Intent recognition baru**: sapaan dibales sesuai jam sekarang (pagi/siang/sore/malam), hitungan sederhana dijawab langsung (`12*8=` → `96 bestie`), `umur lo` → uptime bot real, plus pola baru: mager, laper, punya pacar?, server sepi, semangat, maaf, good night, anjay, dan lainnya
- Tanya jam/hari/bulan/tanggal = jawaban dinamis beneran dari jam server (bukan teks mati), zona bisa diatur via env `TIMEZONE` (default `Asia/Jakarta`)
- Cooldown 4 detik per user + **nggak nge-hijack** pertanyaan serius (kalau lo nanya hal beneran, bot nggak nge-reply norak)
- Kelola via `/autoreply action: on / off / list` (butuh izin Manage Server)

### 🔨 Moderasi
| Command | Fungsi |
|---|---|
| `/kick user: @orang reason: spam` | Kick member |
| `/ban user: @orang reason: toxic` | Ban (permanen/temprorer) |
| `/unban user_id: 1234567890` | Unban by ID |
| `/timeout user: @orang duration: 30m` | Mute sementara (30s–28d) |
| `/warn user: @orang reason: flood` | Peringatan — **3 warn = auto-timeout 1 jam, 5 = 10 jam, 7 = auto-ban** |
| `/warnings user: @orang` | Lihat riwayat warn |
| `/clearwarns user: @orang` | Hapus semua warn |
| `/purge count: 50 [user: @orang]` | Hapus pesan massal |
| `/modlog channel: #log-mod` | Set channel log semua aksi moderasi |
| `/antispam enable: true` | Anti-spam otomatis: >5 pesan/5 detik atau mention massal → **auto-timeout 10 menit** |

### 🎵 Music
```bash
/play query: melly - bahagia                      # judul lagu (cari di YouTube)
/play query: https://youtu.be/xxx                  # link video YouTube (audio-nya yg dimuter)
/play query: https://youtube.com/watch?v=xxx      # link video panjang juga bisa
/play query: https://open.spotify.com/track/xxx   # link Spotify TRACK 🟢
/play query: https://open.spotify.com/album/xxx    # link Spotify ALBUM 🟢 (semua lagu masuk queue)
/play query: https://open.spotify.com/playlist/xxx # link Spotify PLAYLIST 🟢 (max 100 lagu)
/queue                             # lihat antrian
/skip                              # skip lagu sekarang
/nowplaying                        # info lagu + progress bar ▬▬▬▭▭ + thumbnail
/volume percent: 80                # atur volume
/shuffle                           # acak queue
/remove number: 3                   # hapus lagu ke-3 dari queue
/move from: 5 to: 1                # geser lagu ke posisi lain ⬆️ BARU
/lyrics [song]                     # cari lirik lagu (default: yang lagi diputar) ⬆️ BARU
/pause  →  /resume  →  /stop
```
**Spotify support** 🟢 — link track/album/playlist Spotify langsung bisa! Gue ambil judul + artisnya dari Spotify, terus cariin padanan audionya di YouTube (Spotify nggak ngijinin bot stream langsung, jadi ini cara resmi yang paling deket). Tanpa API key. Playlist besar (50+ lagu) aman di-handle. Kalau metadata Spotify nggak kebaca dari server bot (misal region-keblok), lagunya **tetep keputer** — judul dicari pas giliran muter.

**Spotify DIRECT** 🔥⬆️ — pengen audio Spotify ASLI (bukan via YouTube)? Sekarang bisa! Isi `.env`:
```
SPOTIFY_USERNAME=email_akun_premium_dedikasi
SPOTIFY_PASSWORD=passwordnya
# opsional: SPOTIFY_QUALITY=96 / 160 / 320
```
Maka link Spotify dimuter **langsung dari server Spotify** (OGG Vorbis → decode WASM → Opus, tanpa ffmpeg). ⚠️ **WAJIB Premium** & **risiko ToS**: Spotify bisa me-reset/terminate akun yang dipakai bot — pakai **akun dedikasi yang siap hilang**, JANGAN akun utama. Direct kandas (token/DRM diubah Spotify)? Otomatis fallback ke jalur YouTube, lagunya tetep keputer. Tanpa kredensial → jalur lama (via YouTube) jalan normal.

**Video YouTube** 🎬 — paste link video apa pun (vlog, podcast, tutorial, tontonan): audio-nya dimuter di voice channel. Judul, durasi, artis, & thumbnail tetep kebaca di /nowplay

**Tampilan premium** ✨ — /nowplaying & /play pake embed premium: progress bar posisi lagu (`▬▬▬▭▭ 1:30 / 4:23`), thumbnail video, info artis & pemesan, footer rapi konsisten.

> Bot auto-cabut dari voice kalau nggak ada yang dengerin selama 5 menit. Bot pakai **opusscript (pure JS)** — **nggak butuh ffmpeg** alias ringan buat Termux!

### ⚡ Leveling
- Chat apa aja = dapet XP random 15–25 (cooldown 60 detik)
- `/rank` — rank card lo (level, XP, progress bar)
- `/rank user: @bestie` — cek rank orang lain
- `/leaderboard` — top 10 member paling aktif + level masing-masing
- Naik level = bot ngasih tau di chat ⬆️

### 🎮 Game Zone — duel berdua!
```
/ttt lawan: @bestie        # TicTacToe 3x3, klik-klik tombol
/connect4 lawan: @bestie    # Connect 4 — 4 chip sejajar = menang
/tebakkata lawan: @bestie  # battle tebak kata + nyawa ❤️❤️❤️
                         # bank 306 kata + hint
/quiz lawan: @bestie kategori: campur   # Duel Quiz 10 soal ⚡
```
- Semua interaktif pake **tombol** langsung di channel — gak perlu ngetik koordinat
- Giliran pertama **random** biar adil
- Pemenang dapet **+50 XP**, seri **+15 XP** masing-masing
- Game **auto-hangus** kalau idle 15 menit (biar gak nge-block channel)
- Satu channel satu game biar gak tabrakan antar duel
- **Duel Quiz** (`/quiz`): 10 soal bergiliran (5 per pemain), jawab via tombol A-D
  - Kategori: `campur` (default), `umum` (pengetahuan umum), `matematika` (hitung dasar), `english` (vocab A1/A2)
  - Seri di akhir? **Sudden death** — soal tambahan sampai ada yang unggul 🔥
  - Bank **236 soal** (76 umum, 84 matematika, 76 English), urutan soal & posisi jawaban diacak tiap duel

### 👋 Welcome
```
/setwelcome channel: #welcome message: Hai {user} selamat datang di {server}! Kamu member ke-{memberCount} bestie 💜 autorole: @Newbie enable: true
/testwelcome   # tes tampilan pesannya
```
Placeholder: `{user}` `{server}` `{memberCount}`. Auto-role langsung dikasih ke member baru (pastiin role bot di atas role target!).

### 📊 Util
- `/ping` — latency bot
- `/help` — menu lengkap semua fitur

---

## 6. 🔋 Biarkan bot jalan 24/7 di Termux

Termux mati kalau layar HP mati/HP restart. Solusinya:

### Cara 1 — Wake-lock (gampang)
```bash
termux-wake-lock
bash start.sh
```
Plus di notifikasi Termux: tap **Acquire wakelock**. Matiin HP jangan — layar boleh gelap, Termux tetep jalan. Bebas baterai boros dikit.

### Cara 2 — PM2 (auto-restart, lebih aman)
```bash
npm i -g pm2
pm2 start index.js --name jeeval
pm2 save
pm2 logs jeeval        # lihat log bot
pm2 restart jeeval    # restart
```

### Cara 3 — Hosting gratis (paling stabil)
Kalau mau bot online tanpa HP nyala 24/7: upload project ini ke [railway.app](https://railway.app) / [render.com](https://render.com) / VPS — file-nya sama persis, tinggal set env variable `DISCORD_TOKEN` & `OPENROUTER_API_KEY` di dashboard hostingnya. `install-termux.sh`/`start.sh` cuma buat Termux; di hosting cukup `npm install && node index.js`.

---

## 7. ⚙️ Konfigurasi lanjutan (opsional)

Semua di file `.env`:

| Setting | Default | Keterangan |
|---|---|---|
| `AI_MODEL` | `z-ai/glm-5.3-flash` | Model utama. Daftar model: [openrouter.ai/models](https://openrouter.ai/models) — bebas ganti (misal `anthropic/claude-sonnet-5.5` biar lebih pinter) |
| `AI_FALLBACK_MODELS` | `z-ai/glm-5.3,google/gemma-4-31b-it:free` | Kalau model utama down, otomatis pindah ke ini |
| `PREFIX` | `ai!` | Prefix chat AI |
| `GAUL_LEVEL` | `full` | `full` (jaksel), `semi` (sopan), `chill` (netral) |

File data bot (auto-dibuat): `data/ai_history.json` (memori chat), `data/levels.json` (XP), `data/warnings.json` (warn), `data/welcome.json`, `data/antispam.json`. Backup = copy folder `data/`.

---

## 8. 🛠️ Troubleshooting

| Masalah | Solusi |
|---|---|
| `❌ DISCORD_TOKEN belum diisi` | Edit `.env` — ikuti langkah 3d |
| `disallowed intents` saat start | Aktifin **SERVER MEMBERS + MESSAGE CONTENT INTENT** di Developer Portal → tab Bot → Save (langkah 3a) |
| Bot online tapi nggak bales `ai!` | Cek **MESSAGE CONTENT INTENT** nyala; cek bot punya permission Read/Send Messages di channel itu |
| Slash command nggak muncul | Tunggu ±1 jam (registrasi global), atau restart app Discord |
| `401 Unauthorized` OpenRouter | API key salah/kedaluwarsa — bikin ulang di openrouter.ai/keys |
| `429 rate limit` | Model lagi sibuk — tunggu bentar, otomatis fallback ke model cadangan |
| Music nggak bisa join voice | Bot butuh permission **Connect + Speak**; jangan ada yang lagi ngedeny di channel itu |
| Musik putus-putus di Termux | Wajar — WiFi HP lebih labil; coba deket router atau pake 4G/5G |
| Bot mati pas layar HP mati | `termux-wake-lock` dulu, atau pake PM2 (cara 2) |
| Kena `npm ERR!` di install | `npm cache clean --force` lalu `npm install` ulang |
| Ganti API key/token | Edit `.env` → restart bot (`pm2 restart jeeval` atau Ctrl+C lalu `bash start.sh`) |

---

## 📁 Struktur project

```
jeeval/
├── index.js               ← entry point
├── start.sh               ← starter (Termux/Linux/Mac)
├── install-termux.sh      ← installer otomatis
├── .env.example           ← template konfigurasi
├── package.json
├── test/logic.test.js     ← unit test logika
├── src/
│   ├── config.js          ← semua setting
│   ├── openrouter.js      ← klien OpenRouter (fetch native, tanpa SDK)
│   ├── prompts.js         ← persona gaul + translator prompt
│   ├── embeds.js          ← tampilan embed konsisten
│   ├── store.js           ← penyimpanan JSON (Tanpa database!)
│   ├── util.js            ← parse durasi, dll
│   ├── handler.js         ← loader slash commands
│   ├── ai/index.js        ← modul AI (chat, memori, translate)
│   ├── moderation/index.js← moderasi + anti-spam
│   ├── welcome/index.js   ← welcome + auto-role
│   ├── leveling/index.js  ← XP + rank + leaderboard
│   ├── music/index.js     ← player (opusscript, zero-ffmpeg)
│   ├── commands/          ← slash commands (ai, moderation, music, misc)
│   └── events/            ← event handlers Discord
└── data/                  ← JSON storage (auto-dibuat)
```

---

## ⚖️ Catatan penting

- **Biaya AI:** bot pake OpenRouter bayar per token. Model default super murah, tapi tetep butuh credit di akun OpenRouter lo. Pakai model `:free` kalau mau nol biaya.
- **Sumber lagu:** fitur music streaming YouTube pake play-dl untuk keperluan pribadi/komunitas kecil — patuhi ToS YouTube & hak cipta lagu.
- **Token & API key:** jangan pernah share `.env` atau commit ke git publik. Kalau bocor: reset token di Developer Portal + hapus key OpenRouter.

**Gaskeun, dan semoga server lo makin seru bestie! 💜** 🚀
