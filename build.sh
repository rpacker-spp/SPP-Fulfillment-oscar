#!/bin/bash
set -e

echo "🎭 Installing Playwright Chromium..."
PLAYWRIGHT_BROWSERS_PATH=$HOME/.cache/ms-playwright npx playwright install chromium

echo "📦 Building application..."
npm run build

echo "✅ Build complete!"
