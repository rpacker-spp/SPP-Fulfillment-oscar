#!/bin/bash
set -e

echo "🎭 Step 1/4: Installing Playwright Chromium for production..."
export PLAYWRIGHT_BROWSERS_PATH=$HOME/.cache/ms-playwright
npx playwright install chromium

echo "📦 Step 2/4: Building Vite frontend..."
vite build

echo "🔧 Step 3/4: Building Express backend..."
esbuild server/index.ts --platform=node --packages=external --bundle --format=esm --outdir=dist

echo "📋 Step 4/4: Copying VERSION file to dist..."
cp VERSION dist/VERSION 2>/dev/null || echo "1.1.11" > dist/VERSION
echo "Build version: $(cat dist/VERSION)"

echo "✅ Production build complete with Playwright Chromium!"
