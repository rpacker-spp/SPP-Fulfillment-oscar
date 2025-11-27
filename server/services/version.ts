import fs from 'fs';
import path from 'path';
import { execSync } from 'child_process';

let cachedVersion: string | null = null;
let cachedBuildId: string | null = null;

export function getVersion(): string {
  if (cachedVersion) return cachedVersion;

  try {
    // Try to read VERSION file
    const versionPath = path.join(process.cwd(), 'VERSION');
    if (fs.existsSync(versionPath)) {
      cachedVersion = fs.readFileSync(versionPath, 'utf-8').trim();
      return cachedVersion;
    }
  } catch (error) {
    console.warn('Failed to read VERSION file:', error);
  }

  // Fallback to environment variable or default
  cachedVersion = process.env.APP_VERSION || '1.1.10';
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
