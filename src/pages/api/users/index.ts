import type { APIRoute } from 'astro';
import { hashPassword } from '../../../lib/auth';
import { jsonError, jsonOk, requireAdmin } from '../../../lib/api';
import { createUser, listUsers } from '../../../lib/repository';

export const GET: APIRoute = async ({ cookies }) => {
  const auth = await requireAdmin(cookies);
  if ('response' in auth) return auth.response;

  try {
    const users = await listUsers();
    return jsonOk(users);
  } catch (err) {
    console.error('GET /api/users error:', err);
    return jsonError('ไม่สามารถโหลดข้อมูลผู้ใช้งานได้', 500);
  }
};

export const POST: APIRoute = async ({ request, cookies }) => {
  const auth = await requireAdmin(cookies);
  if ('response' in auth) return auth.response;

  try {
    const body = await request.json().catch(() => ({}));
    const username = String(body.username ?? '').trim();
    const fullname = String(body.fullname ?? '').trim();
    const password = String(body.password ?? '');
    const role = body.role === 'admin' ? 'admin' : body.role === 'user' ? 'user' : '';
    const status = body.status === '1' || body.status === '0' ? String(body.status) : '';

    if (!username || !fullname || !password || !role || !status) {
      return jsonError('กรุณากรอกข้อมูลให้ครบถ้วน', 400);
    }
    if (!/^[a-zA-Z0-9._-]{3,50}$/.test(username)) {
      return jsonError('ชื่อผู้ใช้ต้องเป็นตัวอักษรภาษาอังกฤษ ตัวเลข หรือ . _ - (3-50 ตัวอักษร)', 400);
    }
    if (fullname.length > 150) {
      return jsonError('ชื่อ - นามสกุลยาวเกินกำหนด', 400);
    }
    if (password.length < 6) {
      return jsonError('รหัสผ่านต้องมีอย่างน้อย 6 ตัวอักษร', 400);
    }

    const passwordHash = await hashPassword(password);
    const created = await createUser({ username, fullname, passwordHash, role, status });
    return jsonOk(created, 201);
  } catch (err) {
    if (err instanceof Error && err.message === 'DUPLICATE') {
      return jsonError('ชื่อผู้ใช้นี้มีอยู่แล้ว กรุณาใช้ชื่ออื่น', 409);
    }
    console.error('POST /api/users error:', err);
    return jsonError('เกิดข้อผิดพลาดในการเพิ่มผู้ใช้งาน', 500);
  }
};
