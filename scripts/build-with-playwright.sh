#!/bin/bash
set -e

echo "🎭 Step 1/3: Installing Playwright Chromium for production..."
export PLAYWRIGHT_BROWSERS_PATH=$HOME/.cache/ms-playwright
npx playwright install chromium

echo "📦 Step 2/3: Building Vite frontend..."
vite build

echo "🔧 Step 3/3: Building Express backend..."
esbuild server/index.ts --platform=node --packages=external --bundle --format=esm --outdir=dist

echo "✅ Production build complete with Playwright Chromium!"
