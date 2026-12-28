import type { APIRoute } from 'astro';
import { jsonError, jsonOk, requireAdmin } from '../../../lib/api';
import { getInstitutionSettings, updateInstitutionSettings } from '../../../lib/settings';
import type { InstitutionSettings } from '../../../lib/types';

export const GET: APIRoute = async ({ cookies }) => {
  const auth = await requireAdmin(cookies);
  if ('response' in auth) return auth.response;
  try {
    return jsonOk(await getInstitutionSettings());
  } catch (err) {
    console.error('GET /api/settings error:', err);
    return jsonError('ไม่สามารถโหลดข้อมูลการตั้งค่าได้', 500);
  }
};

export const PUT: APIRoute = async ({ request, cookies }) => {
  const auth = await requireAdmin(cookies);
  if ('response' in auth) return auth.response;
  try {
    const body = await request.json().catch(() => ({}));
    const input: InstitutionSettings = {
      hospital_name: String(body.hospital_name ?? '').trim(),
      hospital_location: String(body.hospital_location ?? '').trim(),
      system_title: String(body.system_title ?? '').trim(),
      system_short_title: String(body.system_short_title ?? '').trim(),
    };
    if (!input.hospital_name || !input.hospital_location) {
      return jsonError('กรุณากรอกชื่อโรงพยาบาลและพื้นที่รับผิดชอบ', 400);
    }
    if (
      input.hospital_name.length > 150 ||
      input.hospital_location.length > 250 ||
      input.system_title.length > 250 ||
      input.system_short_title.length > 150
    ) {
      return jsonError('ข้อความการตั้งค้ายาวเกินกำหนด', 400);
    }
    if (!input.system_title) input.system_title = 'ระบบประเมินมาตรฐานระบบบริการสุขภาพ (HS4)';
    if (!input.system_short_title) input.system_short_title = 'ระบบประเมินมาตรฐาน HS4';
    return jsonOk(await updateInstitutionSettings(input));
  } catch (err) {
    console.error('PUT /api/settings error:', err);
    return jsonError('ไม่สามารถบันทึกการตั้งค่าได้', 500);
  }
};
