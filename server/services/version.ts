import fs from 'fs';
import path from 'path';
import { execSync } from 'child_process';

let cachedVersion: string | null = null;
let cachedBuildId: string | null = null;

export function getVersion(): string {
  if (cachedVersion) return cachedVersion;

  // Read base version prefix from VERSION file (e.g. "1.1")
  let baseVersion = '1.1';
  try {
    const versionPath = path.join(process.cwd(), 'VERSION');
    if (fs.existsSync(versionPath)) {
      const raw = fs.readFileSync(versionPath, 'utf-8').trim();
      // Use only major.minor (first two segments) as the stable prefix
      const parts = raw.split('.');
      baseVersion = parts.slice(0, 2).join('.');
    }
  } catch (error) {
    console.warn('Failed to read VERSION file:', error);
  }

  // Use git commit count as the auto-incrementing patch number
  let patch = '0';
  try {
    patch = execSync('git rev-list --count HEAD', {
      encoding: 'utf-8',
      stdio: ['pipe', 'pipe', 'pipe'],
    }).trim();
  } catch {
    // Fallback: use deployment timestamp segment
    patch = String(Math.floor(Date.now() / 1000) % 100000);
  }

  cachedVersion = `${baseVersion}.${patch}`;
  return cachedVersion;
}

export function getBuildId(): string {
  if (cachedBuildId) return cachedBuildId;

  try {
    // Try to get git commit hash
    const gitHash = execSync('git rev-parse --short HEAD', {
      encoding: 'utf-8',
      stdio: ['pipe', 'pipe', 'pipe'],
    }).trim();
    cachedBuildId = gitHash;
    return cachedBuildId;
  } catch (error) {
    // Fallback to environment variable or deployment timestamp
    cachedBuildId = process.env.BUILD_ID || `deploy-${Math.floor(Date.now() / 1000)}`;
    return cachedBuildId;
  }
}

export function getVersionInfo() {
  return {
    version: getVersion(),
    buildId: getBuildId(),
    environment: process.env.NODE_ENV || 'development',
    timestamp: new Date().toISOString(),
    hostname: process.env.REPL_SLUGNAME || 'localhost',
  };
}
