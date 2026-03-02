import fs from 'fs';
import path from 'path';
import { execSync } from 'child_process';

let cachedVersion: string | null = null;
let cachedBuildId: string | null = null;
let cachedMinor: number | null = null;

function getMajor(): number {
  try {
    const versionPath = path.join(process.cwd(), 'VERSION');
    if (fs.existsSync(versionPath)) {
      const raw = fs.readFileSync(versionPath, 'utf-8').trim();
      const major = parseInt(raw.split('.')[0], 10);
      if (!isNaN(major)) return major;
    }
  } catch {
    // ignore
  }
  return 1;
}

function getGitPatch(): string {
  try {
    return execSync('git rev-list --count HEAD', {
      encoding: 'utf-8',
      stdio: ['pipe', 'pipe', 'pipe'],
    }).trim();
  } catch {
    return String(Math.floor(Date.now() / 1000) % 100000);
  }
}

/**
 * Called once at startup by bootstrapBackgroundServices().
 * In production: reads deploy_count from DB, increments it, saves it back.
 * In development: reads deploy_count from DB but does NOT increment.
 */
export async function initDeployCounter(): Promise<void> {
  try {
    const { storage } = await import('../storage');
    const isProduction = process.env.NODE_ENV === 'production';

    const raw = await storage.getAppConfig('deploy_count');
    let count = raw ? parseInt(raw, 10) : 0;
    if (isNaN(count)) count = 0;

    if (isProduction) {
      count += 1;
      await storage.setAppConfig('deploy_count', String(count));
      console.log(`🔢 [Version] Production deploy #${count} — version will be ${getMajor()}.${count}.${getGitPatch()}`);
    } else {
      console.log(`🔢 [Version] Development mode — deploy counter is ${count} (not incrementing)`);
    }

    cachedMinor = count;
    // Reset cachedVersion so getVersion() recomputes with the new minor
    cachedVersion = null;
  } catch (error: any) {
    console.warn(`⚠️ [Version] Could not initialise deploy counter: ${error.message}`);
    // fallback: minor stays null, getVersion() will show "dev"
  }
}

export function getVersion(): string {
  if (cachedVersion) return cachedVersion;

  const major = getMajor();
  const minor = cachedMinor !== null ? String(cachedMinor) : 'dev';
  const patch = getGitPatch();

  cachedVersion = `${major}.${minor}.${patch}`;
  return cachedVersion;
}

export function getBuildId(): string {
  if (cachedBuildId) return cachedBuildId;

  try {
    const gitHash = execSync('git rev-parse --short HEAD', {
      encoding: 'utf-8',
      stdio: ['pipe', 'pipe', 'pipe'],
    }).trim();
    cachedBuildId = gitHash;
    return cachedBuildId;
  } catch {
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
