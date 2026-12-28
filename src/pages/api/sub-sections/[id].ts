import type { APIRoute } from 'astro';
import { jsonError, jsonOk, requireAdmin } from '../../../lib/api';
import { deleteSubSection, getSubSectionById, updateSubSection } from '../../../lib/repository';

export const GET: APIRoute = async ({ params }) => {
  const id = Number(params.id);
  if (!Number.isInteger(id) || id <= 0) return jsonError('รหัสเกณฑ์การประเมินไม่ถูกต้อง', 400);

  try {
    const item = await getSubSectionById(id);
    if (!item) return jsonError('ไม่พบเกณฑ์การประเมินที่ระบุ', 404);
    return jsonOk(item);
  } catch (err) {
    console.error('GET /api/sub-sections/[id] error:', err);
    return jsonError('ไม่สามารถโหลดข้อมูลได้', 500);
  }
};

export const PUT: APIRoute = async ({ params, request, cookies }) => {
  const auth = await requireAdmin(cookies);
  if ('response' in auth) return auth.response;

  const id = Number(params.id);
  if (!Number.isInteger(id) || id <= 0) return jsonError('รหัสเกณฑ์การประเมินไม่ถูกต้อง', 400);

  try {
    const body = await request.json().catch(() => ({}));
    const name = String(body.sub_section ?? body.name ?? '').trim();
    const topicId = Number(body.topic_id);
    const sectionId = Number(body.section_id);

    if (!name || name.length > 1000 || !Number.isInteger(topicId) || topicId <= 0 || !Number.isInteger(sectionId) || sectionId <= 0) {
      return jsonError('กรุณากรอกข้อมูลให้ครบถ้วน', 400);
    }

    const updated = await updateSubSection(id, name, topicId, sectionId);
    if (!updated) return jsonError('ไม่พบเกณฑ์การประเมินที่ต้องการแก้ไข', 404);
    return jsonOk(updated);
  } catch (err) {
    if (err instanceof Error && err.message === 'DUPLICATE') {
      return jsonError('ชื่อเกณฑ์การประเมินนี้มีอยู่แล้ว', 409);
    }
    console.error('PUT /api/sub-sections/[id] error:', err);
    return jsonError('เกิดข้อผิดพลาดในการอัปเดตข้อมูล', 500);
  }
};

export const DELETE: APIRoute = async ({ params, cookies }) => {
  const auth = await requireAdmin(cookies);
  if ('response' in auth) return auth.response;

  const id = Number(params.id);
  if (!Number.isInteger(id) || id <= 0) return jsonError('รหัสเกณฑ์การประเมินไม่ถูกต้อง', 400);

  try {
    const deleted = await deleteSubSection(id);
    if (!deleted) return jsonError('ไม่พบเกณฑ์การประเมินที่ต้องการลบ', 404);
    return jsonOk({ deleted: true, subsec_id: id });
  } catch (err) {
    if (err instanceof Error && err.message === 'IN_USE') {
      return jsonError('ไม่สามารถลบเกณฑ์การประเมินนี้ได้ เนื่องจากมีเอกสารแนบเชื่อมโยงอยู่', 409);
    }
    console.error('DELETE /api/sub-sections/[id] error:', err);
    return jsonError('เกิดข้อผิดพลาดในการลบข้อมูล', 500);
  }
};
