import type { APIRoute } from 'astro';
import { jsonError, jsonOk, requireAdmin } from '../../../lib/api';
import { createSection, listSections } from '../../../lib/repository';

export const GET: APIRoute = async ({ url }) => {
  try {
    const topicIdParam = url.searchParams.get('topic_id');
    const topicId = topicIdParam ? Number(topicIdParam) : undefined;
    const sections = await listSections(topicId && Number.isInteger(topicId) ? topicId : undefined);
    return jsonOk(sections);
  } catch (err) {
    console.error('GET /api/sections error:', err);
    return jsonError('ไม่สามารถโหลดข้อมูลหมวดรองได้', 500);
  }
};

export const POST: APIRoute = async ({ request, cookies }) => {
  const auth = await requireAdmin(cookies);
  if ('response' in auth) return auth.response;

  try {
    const body = await request.json().catch(() => ({}));
    const name = String(body.section ?? body.name ?? '').trim();
    const topicId = Number(body.topic_id);

    if (!name || name.length > 500) return jsonError('กรุณากรอกชื่อหมวดรองให้ถูกต้อง', 400);
    if (!Number.isInteger(topicId) || topicId <= 0) return jsonError('กรุณาเลือกหมวดหลัก (Topic)', 400);

    const created = await createSection(name, topicId);
    return jsonOk(created, 201);
  } catch (err) {
    if (err instanceof Error && err.message === 'DUPLICATE') {
      return jsonError('ชื่อหมวดรองนี้มีอยู่แล้ว กรุณาใช้ชื่ออื่น', 409);
    }
    console.error('POST /api/sections error:', err);
    return jsonError('เกิดข้อผิดพลาดในการเพิ่มหมวดรอง', 500);
  }
};
