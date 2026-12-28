import type { APIRoute } from 'astro';
import { hashPassword } from '../../../lib/auth';
import { jsonError, jsonOk, requireAdmin, requireAuth } from '../../../lib/api';
import { deleteUser, getUserById, updateUser } from '../../../lib/repository';

export const GET: APIRoute = async ({ params, cookies }) => {
  const auth = await requireAuth(cookies);
  if ('response' in auth) return auth.response;

  const id = Number(params.id);
  if (!Number.isInteger(id) || id <= 0) return jsonError('รหัสผู้ใช้งานไม่ถูกต้อง', 400);

  if (auth.user.role !== 'admin' && auth.user.id !== id) {
    return jsonError('คุณไม่มีสิทธิ์เข้าถึงข้อมูลผู้ใช้นี้', 403);
  }

  try {
    const user = await getUserById(id);
    if (!user) return jsonError('ไม่พบผู้ใช้งานที่ระบุ', 404);
    return jsonOk(user);
  } catch (err) {
    console.error('GET /api/users/[id] error:', err);
    return jsonError('ไม่สามารถโหลดข้อมูลผู้ใช้งานได้', 500);
  }
};

export const PUT: APIRoute = async ({ params, request, cookies }) => {
  const auth = await requireAuth(cookies);
  if ('response' in auth) return auth.response;

  const id = Number(params.id);
  if (!Number.isInteger(id) || id <= 0) return jsonError('รหัสผู้ใช้งานไม่ถูกต้อง', 400);

  if (auth.user.role !== 'admin' && auth.user.id !== id) {
    return jsonError('คุณไม่มีสิทธิ์แก้ไขข้อมูลผู้ใช้นี้', 403);
  }

  try {
    const existing = await getUserById(id);
    if (!existing) return jsonError('ไม่พบผู้ใช้งานที่ต้องการแก้ไข', 404);

    const body = await request.json().catch(() => ({}));
    const fullname = String(body.fullname ?? '').trim();
    const password = String(body.password ?? '');

    // Non-admin users cannot escalate role or change status
    const role: 'admin' | 'user' =
      auth.user.role === 'admin'
        ? body.role === 'admin'
          ? 'admin'
          : 'user'
        : existing.role;
    const status =
      auth.user.role === 'admin' && (body.status === '1' || body.status === '0')
        ? String(body.status)
        : existing.status;

    if (!fullname || fullname.length > 150) return jsonError('กรุณากรอกชื่อ - นามสกุลให้ถูกต้อง', 400);
    if (password && password.length < 6) {
      return jsonError('รหัสผ่านใหม่ต้องมีอย่างน้อย 6 ตัวอักษร', 400);
    }

    const passwordHash = password ? await hashPassword(password) : undefined;
    const updated = await updateUser(id, { fullname, passwordHash, role, status });
    if (!updated) return jsonError('ไม่พบผู้ใช้งานที่ต้องการแก้ไข', 404);
    return jsonOk(updated);
  } catch (err) {
    console.error('PUT /api/users/[id] error:', err);
    return jsonError('เกิดข้อผิดพลาดในการอัปเดตข้อมูลผู้ใช้งาน', 500);
  }
};

export const DELETE: APIRoute = async ({ params, cookies }) => {
  const auth = await requireAdmin(cookies);
  if ('response' in auth) return auth.response;

  const id = Number(params.id);
  if (!Number.isInteger(id) || id <= 0) return jsonError('รหัสผู้ใช้งานไม่ถูกต้อง', 400);

  if (auth.user.id === id) {
    return jsonError('ไม่สามารถลบผู้ใช้ที่คุณกำลังล็อกอินอยู่ได้', 400);
  }

  try {
    const deleted = await deleteUser(id);
    if (!deleted) return jsonError('ไม่พบผู้ใช้งานที่ต้องการลบ', 404);
    return jsonOk({ deleted: true, id });
  } catch (err) {
    console.error('DELETE /api/users/[id] error:', err);
    return jsonError('เกิดข้อผิดพลาดในการลบผู้ใช้งาน', 500);
  }
};
