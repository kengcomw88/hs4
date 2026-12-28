import crypto from 'node:crypto';
import fs from 'node:fs/promises';
import path from 'node:path';
import type { APIRoute } from 'astro';
import { getVerifiedSession } from '../../../lib/auth';
import { jsonError, jsonOk, requireAuth, toPublicDocument } from '../../../lib/api';
import {
  ALLOWED_EXTENSIONS,
  MAX_UPLOAD_BYTES,
  sanitizeOriginalFilename,
  verifyFileMagicBytes,
} from '../../../lib/fileValidation';
import { createDocument, listDocuments, verifySubSectionHierarchy } from '../../../lib/repository';

const UPLOADS_DIR = path.resolve(process.cwd(), 'uploads');

export const GET: APIRoute = async ({ url, cookies }) => {
  try {
    const topicId = url.searchParams.get('topic_id');
    const sectionId = url.searchParams.get('section_id');
    const subsecId = url.searchParams.get('subsec_id');

    const [docs, user] = await Promise.all([
      listDocuments({
        topicId: topicId && Number.isInteger(Number(topicId)) ? Number(topicId) : undefined,
        sectionId: sectionId && Number.isInteger(Number(sectionId)) ? Number(sectionId) : undefined,
        subsecId: subsecId && Number.isInteger(Number(subsecId)) ? Number(subsecId) : undefined,
      }),
      getVerifiedSession(cookies),
    ]);

    return jsonOk(docs.map((d) => toPublicDocument(d, user)));
  } catch (err) {
    console.error('GET /api/documents error:', err);
    return jsonError('ไม่สามารถโหลดรายการเอกสารได้', 500);
  }
};

export const POST: APIRoute = async ({ request, cookies }) => {
  const auth = await requireAuth(cookies);
  if ('response' in auth) return auth.response;

  try {
    const formData = await request.formData();
    const topicId = Number(formData.get('topic_id'));
    const sectionId = Number(formData.get('section_id'));
    const subsecId = Number(formData.get('subsec_id'));

    if (
      !Number.isInteger(topicId) ||
      topicId <= 0 ||
      !Number.isInteger(sectionId) ||
      sectionId <= 0 ||
      !Number.isInteger(subsecId) ||
      subsecId <= 0
    ) {
      return jsonError('ข้อมูลหมวดหลัก หมวดรอง หรือเกณฑ์การประเมินไม่ถูกต้อง', 400);
    }

    // Verify hierarchy actually exists in DB
    const validHierarchy = await verifySubSectionHierarchy(subsecId, sectionId, topicId);
    if (!validHierarchy) {
      return jsonError('ไม่พบเกณฑ์การประเมินที่ระบุ หรือความสัมพันธ์ของหมวดไม่ถูกต้อง', 404);
    }

    const candidates: { index: number; file: File }[] = [];
    for (const key of ['file_1', 'file_2', 'files']) {
      const entries = formData.getAll(key);
      for (const entry of entries) {
        if (entry instanceof File && entry.size > 0 && entry.name) {
          candidates.push({ index: candidates.length + 1, file: entry });
        }
      }
    }

    if (candidates.length === 0) {
      return jsonError('กรุณาเลือกไฟล์ที่ต้องการแนบอย่างน้อย 1 ไฟล์', 400);
    }

    if (candidates.length > 2) {
      return jsonError('สามารถแนบไฟล์ได้สูงสุด 2 ไฟล์ต่อครั้ง', 400);
    }

    await fs.mkdir(UPLOADS_DIR, { recursive: true });

    const uploaded = [];
    const errors: string[] = [];

    for (const { index, file } of candidates) {
      const originalName = sanitizeOriginalFilename(path.basename(file.name));
      if (!originalName) {
        errors.push(`ไฟล์ที่ ${index}: ชื่อไฟล์ไม่ถูกต้อง`);
        continue;
      }

      if (file.size > MAX_UPLOAD_BYTES) {
        errors.push(`ไฟล์ที่ ${index} (${originalName}): ขนาดไฟล์เกิน 20 MB`);
        continue;
      }

      const ext = path.extname(originalName).replace('.', '').toLowerCase();
      if (!ALLOWED_EXTENSIONS.has(ext)) {
        errors.push(`ไฟล์ที่ ${index} (${originalName}): ประเภทไฟล์ไม่ได้รับอนุญาต`);
        continue;
      }

      const buffer = Buffer.from(await file.arrayBuffer());

      // Magic-byte verification to block spoofed/malicious file types
      if (!verifyFileMagicBytes(ext, buffer)) {
        errors.push(`ไฟล์ที่ ${index} (${originalName}): เนื้อหาไฟล์ไม่ตรงกับนามสกุล .${ext}`);
        continue;
      }

      const safeFilename = `${crypto.randomBytes(12).toString('hex')}_${Math.floor(Date.now() / 1000)}_${index}.${ext}`;
      const targetPath = path.join(UPLOADS_DIR, safeFilename);

      try {
        await fs.writeFile(targetPath, buffer, { flag: 'wx' });

        const doc = await createDocument({
          title: originalName,
          filename: safeFilename,
          subsec_id: subsecId,
          topic_id: topicId,
          section_id: sectionId,
          uploaded_by: auth.user.id,
        });
        uploaded.push(toPublicDocument(doc, auth.user));
      } catch (err) {
        await fs.unlink(targetPath).catch(() => {});
        console.error('Upload save error:', err);
        errors.push(`ไฟล์ที่ ${index} (${originalName}): เกิดข้อผิดพลาดในการบันทึกข้อมูล`);
      }
    }

    if (uploaded.length === 0) {
      return jsonError(errors.join(' | ') || 'ไม่สามารถอัปโหลดไฟล์ได้', 400);
    }

    return jsonOk({ uploaded, errors }, 201);
  } catch (err) {
    console.error('POST /api/documents error:', err);
    return jsonError('เกิดข้อผิดพลาดในการอัปโหลดเอกสาร', 500);
  }
};
