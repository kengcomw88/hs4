import type { APIRoute } from 'astro';
import { jsonError, jsonOk, requireAdmin } from '../../../lib/api';
import { createSubSection, listSubSections } from '../../../lib/repository';

export const GET: APIRoute = async ({ url }) => {
  try {
    const topicIdParam = url.searchParams.get('topic_id');
    const sectionIdParam = url.searchParams.get('section_id');
    const topicId = topicIdParam ? Number(topicIdParam) : undefined;
    const sectionId = sectionIdParam ? Number(sectionIdParam) : undefined;

    const list = await listSubSections({
      topicId: topicId && Number.isInteger(topicId) ? topicId : undefined,
      sectionId: sectionId && Number.isInteger(sectionId) ? sectionId : undefined,
    });
    return jsonOk(list);
  } catch (err) {
    console.error('GET /api/sub-sections error:', err);
    return jsonError('ไม่สามารถโหลดข้อมูลเกณฑ์การประเมินได้', 500);
  }
};

export const POST: APIRoute = async ({ request, cookies }) => {
  const auth = await requireAdmin(cookies);
  if ('response' in auth) return auth.response;

  try {
    const body = await request.json().catch(() => ({}));
    const name = String(body.sub_section ?? body.name ?? '').trim();
    const topicId = Number(body.topic_id);
    const sectionId = Number(body.section_id);

    if (!name || name.length > 1000 || !Number.isInteger(topicId) || topicId <= 0 || !Number.isInteger(sectionId) || sectionId <= 0) {
      return jsonError('กรุณากรอกข้อมูลให้ครบถ้วน', 400);
    }

    const created = await createSubSection(name, topicId, sectionId);
    return jsonOk(created, 201);
  } catch (err) {
    if (err instanceof Error && err.message === 'DUPLICATE') {
      return jsonError('เกณฑ์การประเมินนี้มีอยู่แล้ว กรุณาใช้ชื่ออื่น', 409);
    }
    console.error('POST /api/sub-sections error:', err);
    return jsonError('เกิดข้อผิดพลาดในการบันทึกข้อมูล', 500);
  }
};
