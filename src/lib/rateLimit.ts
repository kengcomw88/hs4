import { getFirstEnv } from './env';

interface Bucket {
  count: number;
  resetAt: number;
}

const WINDOW_MS = 5 * 60 * 1000; // 5 minutes
const MAX_ATTEMPTS = 10; // 10 attempts per 5 minutes per IP

const globalForRateLimit = globalThis as unknown as { __hs4LoginRateLimit?: Map<string, Bucket> };
const buckets = globalForRateLimit.__hs4LoginRateLimit ?? (globalForRateLimit.__hs4LoginRateLimit = new Map());

function cleanupExpired(now: number): void {
  if (buckets.size < 500) return;
  for (const [key, bucket] of buckets.entries()) {
    if (bucket.resetAt <= now) {
      buckets.delete(key);
    }
  }
}

export function getClientIp(request: Request, fallbackAddress?: string): string {
  const trustProxy = getFirstEnv(['TRUST_PROXY'], 'true').toLowerCase() !== 'false';
  if (trustProxy) {
    const cfIp = request.headers.get('cf-connecting-ip')?.trim();
    if (cfIp) return cfIp;

    const xff = request.headers.get('x-forwarded-for');
    if (xff) {
      const first = xff.split(',')[0]?.trim();
      if (first) return first;
    }

    const realIp = request.headers.get('x-real-ip')?.trim();
    if (realIp) return realIp;
  }
  return fallbackAddress || 'unknown';
}

export function checkLoginRateLimit(ip: string): { allowed: boolean; retryAfterSec: number; remaining: number } {
  const now = Date.now();
  cleanupExpired(now);

  const existing = buckets.get(ip);
  if (!existing || existing.resetAt <= now) {
    return { allowed: true, retryAfterSec: 0, remaining: MAX_ATTEMPTS };
  }

  if (existing.count >= MAX_ATTEMPTS) {
    const retryAfterSec = Math.max(1, Math.ceil((existing.resetAt - now) / 1000));
    return { allowed: false, retryAfterSec, remaining: 0 };
  }

  return { allowed: true, retryAfterSec: 0, remaining: MAX_ATTEMPTS - existing.count };
}

export function recordFailedLogin(ip: string): void {
  const now = Date.now();
  const existing = buckets.get(ip);
  if (!existing || existing.resetAt <= now) {
    buckets.set(ip, { count: 1, resetAt: now + WINDOW_MS });
  } else {
    existing.count += 1;
  }
}

export function resetLoginRateLimit(ip: string): void {
  buckets.delete(ip);
}
