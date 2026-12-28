import type { APIRoute } from 'astro';
import { getVerifiedSession } from '../../../lib/auth';
import { jsonError, jsonOk, requireAdmin, toPublicDocument } from '../../../lib/api';
import { deleteTopic, getTopicDetail, updateTopic } from '../../../lib/repository';

export const GET: APIRoute = async ({ params, cookies }) => {
  const id = Number(params.id);
  if (!Number.isInteger(id) || id <= 0) {
    return jsonError('รหัสหมวดหลักไม่ถูกต้อง', 400);
  }

  try {
    const [detail, user] = await Promise.all([getTopicDetail(id), getVerifiedSession(cookies)]);
    if (!detail) return jsonError('ไม่พบหมวดหลักที่ระบุ', 404);

    // Strip internal uploaded_by from public response; include can_delete flag
    const sanitized = {
      topic: detail.topic,
      sections: detail.sections.map((sec) => ({
        ...sec,
        sub_sections: sec.sub_sections.map((sub) => ({
          ...sub,
          documents: (sub.documents ?? []).map((doc) => toPublicDocument(doc, user)),
        })),
      })),
    };
    return jsonOk(sanitized);
  } catch (err) {
    console.error('GET /api/topics/[id] error:', err);
    return jsonError('ไม่สามารถโหลดรายละเอียดหมวดหลักได้', 500);
  }
};

export const PUT: APIRoute = async ({ params, request, cookies }) => {
  const auth = await requireAdmin(cookies);
  if ('response' in auth) return auth.response;

  const id = Number(params.id);
  if (!Number.isInteger(id) || id <= 0) {
    return jsonError('รหัสหมวดหลักไม่ถูกต้อง', 400);
  }

  try {
    const body = await request.json().catch(() => ({}));
    const name = String(body.topic ?? body.name ?? '').trim();
    if (!name || name.length > 500) return jsonError('กรุณากรอกชื่อหมวดหลักให้ถูกต้อง', 400);

    const updated = await updateTopic(id, name);
    if (!updated) return jsonError('ไม่พบหมวดหลักที่ต้องการแก้ไข', 404);
    return jsonOk(updated);
  } catch (err) {
    if (err instanceof Error && err.message === 'DUPLICATE') {
      return jsonError('ชื่อหมวดหลักนี้มีอยู่แล้ว กรุณาใช้ชื่ออื่น', 409);
    }
    console.error('PUT /api/topics/[id] error:', err);
    return jsonError('เกิดข้อผิดพลาดในการอัปเดตหมวดหลัก', 500);
  }
};

export const DELETE: APIRoute = async ({ params, cookies }) => {
  const auth = await requireAdmin(cookies);
  if ('response' in auth) return auth.response;

  const id = Number(params.id);
  if (!Number.isInteger(id) || id <= 0) {
    return jsonError('รหัสหมวดหลักไม่ถูกต้อง', 400);
  }

  try {
    const deleted = await deleteTopic(id);
    if (!deleted) return jsonError('ไม่พบหมวดหลักที่ต้องการลบ', 404);
    return jsonOk({ deleted: true, topic_id: id });
  } catch (err) {
    if (err instanceof Error && err.message === 'IN_USE') {
      return jsonError('ไม่สามารถลบหมวดหลักนี้ได้ เนื่องจากมีหมวดรองที่เชื่อมโยงอยู่', 409);
    }
    console.error('DELETE /api/topics/[id] error:', err);
    return jsonError('เกิดข้อผิดพลาดในการลบหมวดหลัก', 500);
  }
};
