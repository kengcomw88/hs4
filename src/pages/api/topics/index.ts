import type { APIRoute } from 'astro';
import { jsonError, jsonOk, requireAdmin } from '../../../lib/api';
import { createTopic, listTopics } from '../../../lib/repository';

export const GET: APIRoute = async () => {
  try {
    const topics = await listTopics();
    return jsonOk(topics);
  } catch (err) {
    console.error('GET /api/topics error:', err);
    return jsonError('ไม่สามารถโหลดข้อมูลหมวดหลักได้', 500);
  }
};

export const POST: APIRoute = async ({ request, cookies }) => {
  const auth = await requireAdmin(cookies);
  if ('response' in auth) return auth.response;

  try {
    const body = await request.json().catch(() => ({}));
    const name = String(body.topic ?? body.name ?? '').trim();
    if (!name || name.length > 500) {
      return jsonError('กรุณากรอกชื่อหมวดหลัก (Topic) ให้ถูกต้อง', 400);
    }

    const created = await createTopic(name);
    return jsonOk(created, 201);
  } catch (err) {
    if (err instanceof Error && err.message === 'DUPLICATE') {
      return jsonError('ชื่อหมวดหลักนี้มีอยู่แล้ว กรุณาใช้ชื่ออื่น', 409);
    }
    console.error('POST /api/topics error:', err);
    return jsonError('เกิดข้อผิดพลาดในการเพิ่มหมวดหลัก', 500);
  }
};
