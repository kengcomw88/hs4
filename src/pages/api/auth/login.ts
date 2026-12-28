import type { APIRoute } from 'astro';
import { setSessionCookie, verifyPassword } from '../../../lib/auth';
import { jsonError, jsonOk } from '../../../lib/api';
import {
  checkLoginRateLimit,
  getClientIp,
  recordFailedLogin,
  resetLoginRateLimit,
} from '../../../lib/rateLimit';
import { findActiveUserByUsername } from '../../../lib/repository';

export const POST: APIRoute = async ({ request, cookies, clientAddress }) => {
  const ip = getClientIp(request, clientAddress);
  const limit = checkLoginRateLimit(ip);
  if (!limit.allowed) {
    return jsonError(
      `มีการพยายามเข้าสู่ระบบหลายครั้งเกินไป กรุณารออีก ${limit.retryAfterSec} วินาที`,
      429,
      { 'Retry-After': String(limit.retryAfterSec) }
    );
  }

  try {
    const body = await request.json().catch(() => ({}));
    const username = String(body.username ?? '').trim();
    const password = String(body.password ?? '');

    if (!username || !password) {
      return jsonError('กรุณากรอกชื่อผู้ใช้และรหัสผ่าน', 400);
    }

    const user = await findActiveUserByUsername(username);
    const valid = await verifyPassword(password, user?.password);

    if (!user || !valid) {
      recordFailedLogin(ip);
      return jsonError('ชื่อผู้ใช้หรือรหัสผ่านไม่ถูกต้อง', 401);
    }

    resetLoginRateLimit(ip);

    const sessionUser = {
      id: user.id,
      username: user.username,
      fullname: user.fullname,
      role: user.role,
    };
    setSessionCookie(cookies, sessionUser, request);

    return jsonOk({ user: sessionUser });
  } catch (err) {
    console.error('POST /api/auth/login error:', err);
    return jsonError('เกิดข้อผิดพลาดในการเข้าสู่ระบบ กรุณาลองใหม่อีกครั้ง', 500);
  }
};
