#!/bin/bash
set -e

echo "📦 Step 1/3: Building Vite frontend..."
vite build

echo "🔧 Step 2/3: Building Express backend..."
esbuild server/index.ts --platform=node --packages=external --bundle --format=esm --outdir=dist

echo "📋 Step 3/3: Copying VERSION file to dist..."
cp VERSION dist/VERSION 2>/dev/null || echo "1.1.11" > dist/VERSION
echo "Build version: $(cat dist/VERSION)"

echo "✅ Production build complete!"
