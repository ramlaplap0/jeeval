#!/data/data/com.termux/files/usr/bin/bash
# ══════════════════════════════════════════════════════════
#  Jeeval AI • Starter — jalanin bot (Termux / Linux / macOS)
#  Cara pakai:  bash start.sh
# ══════════════════════════════════════════════════════════
set -e

echo -e "\033[1;35m🚀 Jeeval AI booting…\033[0m"

# Cek .env ada & token udah diisi
if [ ! -f .env ]; then
  echo "❌ File .env belum ada. Jalanin dulu: bash install-termux.sh"
  exit 1
fi
if grep -q "paste_token_bot_lo_disini" .env 2>/dev/null; then
  echo "❌ Token di .env belum diisi bestie. Edit dulu: nano .env"
  echo "   (DISCORD_TOKEN dari discord.com/developers + OPENROUTER_API_KEY dari openrouter.ai/keys)"
  exit 1
fi

# Cek node_modules
if [ ! -d node_modules ]; then
  echo "📦 Dependencies belum terinstall — install otomatis dulu…"
  npm install --no-audit --no-fund
fi

# Jalanin bot
node index.js
