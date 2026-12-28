import { defineMiddleware } from 'astro:middleware';
import { getFirstEnv } from './lib/env';
import { withBase } from './lib/url';

const MUTATING_METHODS = new Set(['POST', 'PUT', 'DELETE', 'PATCH']);

function isTrustedProxy(): boolean {
  const val = getFirstEnv(['TRUST_PROXY'], 'true');
  return val.toLowerCase() !== 'false';
}

function getExpectedOrigin(request: Request, url: URL): string {
  if (isTrustedProxy()) {
    const fwdProto = request.headers.get('x-forwarded-proto')?.split(',')[0]?.trim();
    const fwdHost = request.headers.get('x-forwarded-host')?.split(',')[0]?.trim();
    if (fwdProto && fwdHost) {
      return `${fwdProto}://${fwdHost}`.toLowerCase();
    }
  }
  return url.origin.toLowerCase();
}

function getAllowedOrigins(request: Request, url: URL): Set<string> {
  const allowed = new Set<string>([url.origin.toLowerCase(), getExpectedOrigin(request, url)]);
  const extra = getFirstEnv(['ALLOWED_ORIGINS'], '');
  for (const item of extra.split(',')) {
    const trimmed = item.trim().toLowerCase().replace(/\/+$/, '');
    if (trimmed) allowed.add(trimmed);
  }
  return allowed;
}

export const onRequest = defineMiddleware(async (context, next) => {
  const { request, url } = context;

  // 0. Redirect legacy PHP entrypoint (e.g., /hospitalnew/hs42026/index.php -> /hospitalnew/hs42026/)
  if (url.pathname.toLowerCase().endsWith('/index.php')) {
    return Response.redirect(new URL(withBase('/'), url.origin), 301);
  }

  // 1. Origin / Referer CSRF verification on state-changing requests
  if (MUTATING_METHODS.has(request.method.toUpperCase())) {
    const allowedOrigins = getAllowedOrigins(request, url);
    const originHeader = request.headers.get('origin')?.trim().toLowerCase();
    const refererHeader = request.headers.get('referer')?.trim();

    let requestOrigin: string | null = originHeader || null;
    if (!requestOrigin && refererHeader) {
      try {
        requestOrigin = new URL(refererHeader).origin.toLowerCase();
      } catch {
        requestOrigin = null;
      }
    }

    if (requestOrigin && !allowedOrigins.has(requestOrigin)) {
      return new Response(
        JSON.stringify({ ok: false, error: 'คำขอไม่ผ่านการตรวจสอบแหล่งที่มา (Invalid Origin)' }),
        {
          status: 403,
          headers: { 'Content-Type': 'application/json; charset=utf-8' },
        }
      );
    }
  }

  const response = await next();

  // 2. Apply baseline HTTP security headers (preserve stricter headers already set by route, e.g., /uploads/*)
  const headers = new Headers(response.headers);

  if (!headers.has('X-Content-Type-Options')) {
    headers.set('X-Content-Type-Options', 'nosniff');
  }
  if (!headers.has('X-Frame-Options')) {
    headers.set('X-Frame-Options', 'DENY');
  }
  if (!headers.has('Referrer-Policy')) {
    headers.set('Referrer-Policy', 'strict-origin-when-cross-origin');
  }
  if (!headers.has('Permissions-Policy')) {
    headers.set('Permissions-Policy', 'camera=(), microphone=(), geolocation=(), payment=()');
  }
  if (!headers.has('Content-Security-Policy')) {
    headers.set(
      'Content-Security-Policy',
      [
        "default-src 'self'",
        "script-src 'self' 'unsafe-inline'",
        "style-src 'self' 'unsafe-inline' https://fonts.googleapis.com",
        "font-src 'self' https://fonts.gstatic.com data:",
        "img-src 'self' data: blob:",
        "connect-src 'self'",
        "object-src 'none'",
        "base-uri 'self'",
        "form-action 'self'",
        "frame-ancestors 'none'",
      ].join('; ')
    );
  }

  const isHttps =
    url.protocol === 'https:' ||
    (isTrustedProxy() && request.headers.get('x-forwarded-proto')?.split(',')[0]?.trim() === 'https');

  if (isHttps || process.env.NODE_ENV === 'production') {
    headers.set('Strict-Transport-Security', 'max-age=31536000; includeSubDomains');
  }

  return new Response(response.body, {
    status: response.status,
    statusText: response.statusText,
    headers,
  });
});
