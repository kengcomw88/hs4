import fs from 'node:fs';
import path from 'node:path';

const DEFAULT_SECRETS_PATH = '/var/www/secrets/kchweb.env';

let loaded = false;
const fileEnv: Record<string, string> = {};

function parseEnvContent(content: string): Record<string, string> {
  const result: Record<string, string> = {};
  const lines = content.split(/\r?\n/);

  for (const rawLine of lines) {
    const line = rawLine.trim();
    if (!line || line.startsWith('#')) continue;

    const cleaned = line.startsWith('export ') ? line.slice(7).trim() : line;
    const eqIndex = cleaned.indexOf('=');
    if (eqIndex <= 0) continue;

    const key = cleaned.slice(0, eqIndex).trim();
    let value = cleaned.slice(eqIndex + 1).trim();

    if (
      (value.startsWith('"') && value.endsWith('"') && value.length >= 2) ||
      (value.startsWith("'") && value.endsWith("'") && value.length >= 2)
    ) {
      value = value.slice(1, -1);
    } else {
      // Strip inline comment for unquoted values (e.g. VALUE # comment)
      const hashIdx = value.indexOf(' #');
      if (hashIdx !== -1) {
        value = value.slice(0, hashIdx).trim();
      }
    }

    if (key) {
      result[key] = value;
    }
  }
  return result;
}

function loadEnvFilesOnce(): void {
  if (loaded) return;
  loaded = true;

  const secretsPath = process.env.KCHWEB_ENV_PATH || DEFAULT_SECRETS_PATH;
  const localEnvPath = path.resolve(process.cwd(), '.env');

  // Load local .env first, then let /var/www/secrets/kchweb.env take precedence over local .env
  // (Real process.env always has highest precedence)
  for (const filePath of [localEnvPath, secretsPath]) {
    try {
      if (fs.existsSync(filePath)) {
        const content = fs.readFileSync(filePath, 'utf8');
        const parsed = parseEnvContent(content);
        Object.assign(fileEnv, parsed);
      }
    } catch (err) {
      console.warn(
        `[ENV] Could not read env file ${filePath}:`,
        err instanceof Error ? err.message : err
      );
    }
  }
}

export function getEnv(key: string): string | undefined {
  loadEnvFilesOnce();
  if (process.env[key] !== undefined && process.env[key] !== '') {
    return process.env[key];
  }
  if (fileEnv[key] !== undefined) {
    return fileEnv[key];
  }
  const viteVal = (import.meta.env as Record<string, unknown>)[key];
  if (typeof viteVal === 'string' && viteVal !== '') {
    return viteVal;
  }
  return undefined;
}

export function getFirstEnv(keys: string[], fallback = ''): string {
  for (const key of keys) {
    const val = getEnv(key);
    if (val !== undefined) return val;
  }
  return fallback;
}
