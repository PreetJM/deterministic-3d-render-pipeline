#!/usr/bin/env bash
set -euo pipefail

# Oracle Cloud Always Free Ubuntu 24.04 ARM64 (2 OCPUs, 12 GB RAM) setup script
# Installs Node 22, Python 3 + faster-whisper, FFmpeg, ARM64 Chromium + WebGL/SwiftShader libs,
# checks `agy` CLI, and installs the systemd daemon service.

SCRIPT_DIR="$(cd "$(dirname "${BASH_SOURCE[0]}")" && pwd)"
PROJECT_DIR="$(cd "${SCRIPT_DIR}/.." && pwd)"
RUN_USER="${SUDO_USER:-$(whoami)}"

echo "==> Project directory: ${PROJECT_DIR}"
echo "==> Service user:      ${RUN_USER}"

echo "==> [1/6] Installing system packages, FFmpeg, Python, and WebGL/SwiftShader deps..."
sudo apt-get update -y
sudo apt-get install -y \
  curl git unzip ca-certificates gnupg \
  ffmpeg python3 python3-venv python3-pip \
  fonts-dejavu-core fonts-liberation \
  libnss3 libnspr4 libatk1.0-0 libatk-bridge2.0-0 libcups2 \
  libdrm2 libxkbcommon0 libxcomposite1 libxdamage1 libxfixes3 \
  libxrandr2 libgbm1 libasound2t64 libpango-1.0-0 libcairo2 \
  libgl1 libgl1-mesa-dri libegl1 libgles2 libvulkan1 mesa-vulkan-drivers \
  || sudo apt-get install -y libasound2

echo "==> [2/6] Ensuring Chromium on Ubuntu 24.04 ARM64..."
CHROMIUM_BIN=""
for candidate in /usr/bin/chromium /usr/bin/chromium-browser /snap/bin/chromium /usr/bin/google-chrome; do
  if [ -x "$candidate" ]; then
    CHROMIUM_BIN="$candidate"
    break
  fi
done

if [ -z "$CHROMIUM_BIN" ]; then
  if sudo apt-get install -y chromium-browser 2>/dev/null || sudo apt-get install -y chromium 2>/dev/null; then
    for candidate in /usr/bin/chromium /usr/bin/chromium-browser /snap/bin/chromium; do
      if [ -x "$candidate" ]; then
        CHROMIUM_BIN="$candidate"
        break
      fi
    done
  fi
fi

echo "==> [3/6] Ensuring Node.js 22 LTS..."
NODE_MAJOR=0
if command -v node >/dev/null 2>&1; then
  NODE_MAJOR="$(node -v | sed -E 's/^v([0-9]+).*/\1/')"
fi
if [ "${NODE_MAJOR}" -lt 22 ]; then
  curl -fsSL https://deb.nodesource.com/setup_22.x | sudo -E bash -
  sudo apt-get install -y nodejs
fi
echo "Node version: $(node -v)"

echo "==> [4/6] Installing Node dependencies and preparing .env & directories..."
cd "${PROJECT_DIR}"
npm ci --omit=dev || npm install --omit=dev

if [ -z "$CHROMIUM_BIN" ]; then
  echo "Installing Puppeteer ARM64 Chrome fallback binary..."
  npx puppeteer browsers install chrome || true
fi

mkdir -p "${PROJECT_DIR}/assets/music" "${PROJECT_DIR}/jobs" "${PROJECT_DIR}/out"
if [ ! -f "${PROJECT_DIR}/.env" ] && [ -f "${PROJECT_DIR}/.env.example" ]; then
  cp "${PROJECT_DIR}/.env.example" "${PROJECT_DIR}/.env"
fi

if [ -n "$CHROMIUM_BIN" ] && grep -q '^CHROMIUM_PATH=' "${PROJECT_DIR}/.env"; then
  sed -i "s|^CHROMIUM_PATH=.*|CHROMIUM_PATH=${CHROMIUM_BIN}|" "${PROJECT_DIR}/.env"
fi

echo "==> [5/6] Setting up Python .venv + faster-whisper (optional, auto-fallback to ffmpeg silencedetect)..."
if [ ! -d "${PROJECT_DIR}/.venv" ]; then
  python3 -m venv "${PROJECT_DIR}/.venv"
fi
"${PROJECT_DIR}/.venv/bin/pip" install --upgrade pip wheel >/dev/null
if "${PROJECT_DIR}/.venv/bin/pip" install faster-whisper; then
  echo "faster-whisper installed cleanly."
else
  echo "WARN: faster-whisper wheel unavailable on this host; pipeline will use built-in FFmpeg silencedetect."
fi

echo "==> [6/6] Checking agy CLI & installing systemd unit..."
if command -v agy >/dev/null 2>&1; then
  echo "agy CLI found at: $(command -v agy)"
else
  echo "================================================================="
  echo "IMPORTANT: 'agy' CLI not found on PATH yet!"
  echo "Install the Antigravity CLI on this VPS and run 'agy' once to"
  echo "authenticate your Gemini AI Pro account before starting the service."
  echo "================================================================="
fi

SERVICE_DST="/etc/systemd/system/video-worker.service"
NODE_BIN="$(command -v node)"
sed \
  -e "s|__USER__|${RUN_USER}|g" \
  -e "s|__WORKDIR__|${PROJECT_DIR}|g" \
  -e "s|__NODE_BIN__|${NODE_BIN}|g" \
  "${PROJECT_DIR}/deploy/video-worker.service" | sudo tee "${SERVICE_DST}" >/dev/null

sudo systemctl daemon-reload
sudo systemctl enable video-worker.service

echo ""
echo "Setup complete!"
echo "Next steps:"
echo "  1. Upload credentials.json into ${PROJECT_DIR}/credentials.json"
echo "  2. Run 'agy' interactively once to sign in to Gemini AI Pro"
echo "  3. Start worker:  sudo systemctl start video-worker"
echo "  4. Follow logs:   journalctl -u video-worker -f"
