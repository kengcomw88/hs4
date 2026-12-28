import type { APIRoute } from 'astro';
import { jsonError, jsonOk, requireAdmin } from '../../../lib/api';
import { deleteSection, updateSection } from '../../../lib/repository';

export const PUT: APIRoute = async ({ params, request, cookies }) => {
  const auth = await requireAdmin(cookies);
  if ('response' in auth) return auth.response;

  const id = Number(params.id);
  if (!Number.isInteger(id) || id <= 0) return jsonError('รหัสหมวดรองไม่ถูกต้อง', 400);

  try {
    const body = await request.json().catch(() => ({}));
    const name = String(body.section ?? body.name ?? '').trim();
    const topicId = Number(body.topic_id);

    if (!name || name.length > 500) return jsonError('กรุณากรอกชื่อหมวดรองให้ถูกต้อง', 400);
    if (!Number.isInteger(topicId) || topicId <= 0) return jsonError('กรุณาเลือกหมวดหลัก (Topic)', 400);

    const updated = await updateSection(id, name, topicId);
    if (!updated) return jsonError('ไม่พบหมวดรองที่ต้องการแก้ไข', 404);
    return jsonOk(updated);
  } catch (err) {
    if (err instanceof Error && err.message === 'DUPLICATE') {
      return jsonError('ชื่อหมวดรองนี้มีอยู่แล้ว กรุณาใช้ชื่ออื่น', 409);
    }
    console.error('PUT /api/sections/[id] error:', err);
    return jsonError('เกิดข้อผิดพลาดในการอัปเดตหมวดรอง', 500);
  }
};

export const DELETE: APIRoute = async ({ params, cookies }) => {
  const auth = await requireAdmin(cookies);
  if ('response' in auth) return auth.response;

  const id = Number(params.id);
  if (!Number.isInteger(id) || id <= 0) return jsonError('รหัสหมวดรองไม่ถูกต้อง', 400);

  try {
    const deleted = await deleteSection(id);
    if (!deleted) return jsonError('ไม่พบหมวดรองที่ต้องการลบ', 404);
    return jsonOk({ deleted: true, section_id: id });
  } catch (err) {
    if (err instanceof Error && err.message === 'IN_USE') {
      return jsonError('ไม่สามารถลบหมวดรองนี้ได้ เนื่องจากมีหมวดย่อยที่เชื่อมโยงอยู่', 409);
    }
    console.error('DELETE /api/sections/[id] error:', err);
    return jsonError('เกิดข้อผิดพลาดในการลบหมวดรอง', 500);
  }
};
