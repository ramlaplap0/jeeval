#!/data/data/com.termux/files/usr/bin/bash
# ══════════════════════════════════════════════════════════
#  Jeeval AI • Installer Termux (Android)
#  Cara pakai:  bash install-termux.sh
# ══════════════════════════════════════════════════════════
set -e

BOLD="\033[1m"; PURPLE="\033[0;35m"; GREEN="\033[0;32m"; RED="\033[0;31m"; RESET="\033[0m"
line() { echo -e "${PURPLE}${BOLD}$1${RESET}"; }

line "╔══════════════════════════════════╗"
line "║   🚀 Jeeval AI Installer — Termux   ║"
line "╚══════════════════════════════════╝"

# ── 1. Cek Node.js ──────────────────────────────────────────
line "\n[1/5] Cek Node.js…"
if ! command -v node >/dev/null 2>&1; then
  line "→ Node.js belum ada. Install dulu (pkg update bisa agak lama, sabar ya bestie)…"
  pkg update -y
  pkg install -y nodejs-lts
fi
NODE_V=$(node -v | cut -d'v' -f2)
NODE_MAJOR=$(echo "$NODE_V" | cut -d'.' -f1)
echo -e "${GREEN}✓${RESET} Node.js v$NODE_V"
if [ "$NODE_MAJOR" -lt 18 ]; then
  echo -e "${RED}✗ Node.js lo versi lama (v$NODE_V). Butuh v18+${RESET}"
  echo "→ Upgrade dulu:  pkg install nodejs-lts -y"
  exit 1
fi

# ── 2. Install dependencies ────────────────────────────────
line "\n[2/5] Install dependencies bot (±2-4 menit)…"
npm install --no-audit --no-fund
echo -e "${GREEN}✓${RESET} Dependencies beres"

# ── 3. Setup file .env ──────────────────────────────────────
line "\n[3/5] Setup file .env…"
if [ ! -f .env ]; then
  cp .env.example .env
  echo -e "${GREEN}✓${RESET} File .env dibuat dari template"
else
  echo -e "• .env udah ada, gak gue timpa"
fi

# ── 4. Cek token udah diisi ────────────────────────────────
line "\n[4/5] Cek konfigurasi…"
if grep -q "paste_token_bot_lo_disini" .env 2>/dev/null; then
  echo -e "${RED}⚠ TOKEN & API KEY belum diisi!${RESET}"
  echo ""
  echo "  ┌──────────────────────────────────────────────────┐"
  echo "  │  Edit file .env sekarang:                        │"
  echo "  │    nano .env                                     │"
  echo "  │                                                  │"
  echo "  │  1. DISCORD_TOKEN    → dari discord.com/developers │"
  echo "  │  2. OPENROUTER_API_KEY → dari openrouter.ai/keys │"
  echo "  └──────────────────────────────────────────────────┘"
else
  echo -e "${GREEN}✓${RESET} Konfigurasi keliatan udah diisi — gaskeun!"
fi

# ── 5. Selesai ──────────────────────────────────────────────
line "\n[5/5] SELESAI! 🎉"
echo ""
echo "  Start bot-nya:   ${BOLD}bash start.sh${RESET}   (atau: node index.js)"
echo "  Auto-restart:    ${BOLD}npm i -g pm2 && pm2 start index.js --name jeeval${RESET}"
echo ""
echo "  Panduan lengkap: buka README.md 💜"
