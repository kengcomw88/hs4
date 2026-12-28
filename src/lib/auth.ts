import crypto from 'node:crypto';
import bcrypt from 'bcryptjs';
import type { AstroCookies } from 'astro';
import type { RowDataPacket } from 'mysql2/promise';
import { getPool } from './db';
import { getFirstEnv } from './env';
import { BASE_PATH } from './url';
import type { SessionUser } from './types';

export const SESSION_COOKIE_NAME = 'hs4_session';
const COOKIE_PATH = BASE_PATH || '/';
const SESSION_MAX_AGE = 60 * 60 * 12; // 12 hours
const MIN_SECRET_LENGTH = 32;
const PLACEHOLDER_PREFIX = 'replace-with-';

// Precomputed valid bcrypt hash used to equalize login timing when username does not exist
const DUMMY_BCRYPT_HASH = '$2a$10$N9qo8uLOickgx2ZMRZoMyeIjZAgcfl7p92ldGxad68LJZdL17lhWy';

// Ephemeral dev-only secret if SESSION_SECRET is omitted in development
let ephemeralDevSecret: string | null = null;

function getSecret(): string {
  const configured = getFirstEnv(['HS4_SESSION_SECRET', 'SESSION_SECRET'], '').trim();
  const isProd = process.env.NODE_ENV === 'production';

  if (configured.length >= MIN_SECRET_LENGTH && !configured.startsWith(PLACEHOLDER_PREFIX)) {
    return configured;
  }

  if (isProd) {
    throw new Error(
      'FATAL: SESSION_SECRET must be configured with at least 32 random characters in production.'
    );
  }

  if (!ephemeralDevSecret) {
    ephemeralDevSecret = crypto.randomBytes(48).toString('hex');
    console.warn('[AUTH] SESSION_SECRET not set — using ephemeral development secret.');
  }
  return ephemeralDevSecret;
}

interface SessionPayload {
  id: number;
  username: string;
  fullname: string;
  role: 'admin' | 'user';
  exp: number;
}

export function signSession(user: SessionUser): string {
  const payload: SessionPayload = {
    id: user.id,
    username: user.username,
    fullname: user.fullname,
    role: user.role,
    exp: Math.floor(Date.now() / 1000) + SESSION_MAX_AGE,
  };
  const data = Buffer.from(JSON.stringify(payload), 'utf8').toString('base64url');
  const sig = crypto.createHmac('sha256', getSecret()).update(data).digest('base64url');
  return `${data}.${sig}`;
}

export function verifySessionToken(token: string | undefined): SessionUser | null {
  if (!token) return null;
  const parts = token.split('.');
  if (parts.length !== 2) return null;
  const [data, sig] = parts;
  if (!data || !sig) return null;

  let expectedSig: string;
  try {
    expectedSig = crypto.createHmac('sha256', getSecret()).update(data).digest('base64url');
  } catch {
    return null;
  }

  const sigBuf = Buffer.from(sig);
  const expectedBuf = Buffer.from(expectedSig);
  if (sigBuf.length !== expectedBuf.length || !crypto.timingSafeEqual(sigBuf, expectedBuf)) {
    return null;
  }

  try {
    const parsed = JSON.parse(Buffer.from(data, 'base64url').toString('utf8')) as SessionPayload;
    if (!parsed.exp || parsed.exp < Math.floor(Date.now() / 1000)) {
      return null;
    }
    if (!Number.isInteger(parsed.id) || parsed.id <= 0) {
      return null;
    }
    return {
      id: parsed.id,
      username: String(parsed.username),
      fullname: String(parsed.fullname),
      role: parsed.role === 'admin' ? 'admin' : 'user',
    };
  } catch {
    return null;
  }
}

/**
 * Verifies session cookie signature AND checks live user status & role against MySQL.
 * If the account was disabled (status != '1') or deleted, clears the cookie immediately.
 */
export async function getVerifiedSession(cookies: AstroCookies): Promise<SessionUser | null> {
  const token = cookies.get(SESSION_COOKIE_NAME)?.value;
  const claims = verifySessionToken(token);
  if (!claims) return null;

  try {
    const [rows] = await getPool().query<RowDataPacket[]>(
      "SELECT id, username, fullname, role, status FROM users WHERE id = ? AND status = '1' LIMIT 1",
      [claims.id]
    );
    if (!rows.length) {
      clearSessionCookie(cookies);
      return null;
    }
    const row = rows[0];
    return {
      id: Number(row.id),
      username: String(row.username),
      fullname: String(row.fullname),
      role: row.role === 'admin' ? 'admin' : 'user',
    };
  } catch (err) {
    console.error('[AUTH] Failed to verify session against MySQL:', err instanceof Error ? err.message : err);
    return null;
  }
}

export function setSessionCookie(cookies: AstroCookies, user: SessionUser, request?: Request): void {
  const token = signSession(user);
  const cookieSecureEnv = getFirstEnv(['COOKIE_SECURE'], '');
  const isHttpsReq =
    request?.headers.get('x-forwarded-proto')?.split(',')[0]?.trim() === 'https' ||
    request?.url.startsWith('https://');
  const secure =
    cookieSecureEnv !== ''
      ? cookieSecureEnv.toLowerCase() !== 'false'
      : process.env.NODE_ENV === 'production' || Boolean(isHttpsReq);

  cookies.set(SESSION_COOKIE_NAME, token, {
    path: COOKIE_PATH,
    httpOnly: true,
    sameSite: 'lax',
    secure,
    maxAge: SESSION_MAX_AGE,
  });
}

export function clearSessionCookie(cookies: AstroCookies): void {
  cookies.delete(SESSION_COOKIE_NAME, { path: COOKIE_PATH });
}

export async function hashPassword(plain: string): Promise<string> {
  return bcrypt.hash(plain, 10);
}

export async function verifyPassword(plain: string, hash: string | undefined): Promise<boolean> {
  if (!hash) {
    // Perform dummy comparison to keep timing consistent
    await bcrypt.compare(plain, DUMMY_BCRYPT_HASH);
    return false;
  }
  // PHP password_hash() produces $2y$ hashes; normalize to $2a$ for bcryptjs compatibility
  const normalized = hash.startsWith('$2y$') ? `$2a$${hash.slice(4)}` : hash;
  return bcrypt.compare(plain, normalized);
}
