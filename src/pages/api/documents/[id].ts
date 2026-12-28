import fs from 'node:fs/promises';
import path from 'node:path';
import type { APIRoute } from 'astro';
import { canDeleteDocument, jsonError, jsonOk, requireAuth } from '../../../lib/api';
import { deleteDocument, getDocumentById } from '../../../lib/repository';

const UPLOADS_DIR = path.resolve(process.cwd(), 'uploads');

export const DELETE: APIRoute = async ({ params, cookies }) => {
  const auth = await requireAuth(cookies);
  if ('response' in auth) return auth.response;

  const id = Number(params.id);
  if (!Number.isInteger(id) || id <= 0) {
    return jsonError('รหัสเอกสารไม่ถูกต้อง', 400);
  }

  try {
    const existing = await getDocumentById(id);
    if (!existing) {
      return jsonError('ไม่พบเอกสารที่ต้องการลบ', 404);
    }

    // Strict RBAC: Admin can delete any document; regular user can only delete their own uploads
    if (!canDeleteDocument(existing, auth.user)) {
      return jsonError('คุณไม่มีสิทธิ์ลบเอกสารนี้ (ลบได้เฉพาะเอกสารที่คุณอัปโหลดเองหรือผู้ดูแลระบบ)', 403);
    }

    const deleted = await deleteDocument(id);
    if (!deleted) {
      return jsonError('ไม่พบเอกสารที่ต้องการลบ', 404);
    }

    if (deleted.filename) {
      const safeName = path.basename(deleted.filename);
      const targetPath = path.resolve(UPLOADS_DIR, safeName);
      if (targetPath.startsWith(UPLOADS_DIR + path.sep)) {
        await fs.unlink(targetPath).catch(() => {});
      }
    }

    return jsonOk({ deleted: true, id });
  } catch (err) {
    console.error('DELETE /api/documents/[id] error:', err);
    return jsonError('เกิดข้อผิดพลาดในการลบเอกสาร', 500);
  }
};
