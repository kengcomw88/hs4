import type { AstroCookies } from 'astro';
import { getVerifiedSession } from './auth';
import type { DocumentRecord, PublicDocumentRecord, SessionUser } from './types';

export function jsonOk<T>(data: T, status = 200, extraHeaders?: Record<string, string>): Response {
  return new Response(JSON.stringify({ ok: true, data }), {
    status,
    headers: {
      'Content-Type': 'application/json; charset=utf-8',
      'Cache-Control': 'no-store',
      ...extraHeaders,
    },
  });
}

export function jsonError(message: string, status = 400, extraHeaders?: Record<string, string>): Response {
  return new Response(JSON.stringify({ ok: false, error: message }), {
    status,
    headers: {
      'Content-Type': 'application/json; charset=utf-8',
      'Cache-Control': 'no-store',
      ...extraHeaders,
    },
  });
}

export async function requireAuth(
  cookies: AstroCookies
): Promise<{ user: SessionUser } | { response: Response }> {
  const user = await getVerifiedSession(cookies);
  if (!user) {
    return { response: jsonError('กรุณาเข้าสู่ระบบก่อนดำเนินการ', 401) };
  }
  return { user };
}

export async function requireAdmin(
  cookies: AstroCookies
): Promise<{ user: SessionUser } | { response: Response }> {
  const auth = await requireAuth(cookies);
  if ('response' in auth) return auth;
  if (auth.user.role !== 'admin') {
    return { response: jsonError('คุณไม่มีสิทธิ์ดำเนินการนี้ (ต้องเป็นผู้ดูแลระบบ)', 403) };
  }
  return auth;
}

export function canDeleteDocument(doc: DocumentRecord, user: SessionUser | null): boolean {
  if (!user) return false;
  if (user.role === 'admin') return true;
  return doc.uploaded_by !== null && doc.uploaded_by === user.id;
}

export function toPublicDocument(doc: DocumentRecord, user: SessionUser | null): PublicDocumentRecord {
  return {
    id: doc.id,
    title: doc.title,
    filename: doc.filename,
    subsec_id: doc.subsec_id,
    topic_id: doc.topic_id,
    section_id: doc.section_id,
    upload_date: doc.upload_date,
    can_delete: canDeleteDocument(doc, user),
  };
}

/**
 * Returns the current Thai government fiscal year in Buddhist Era (พ.ศ.).
 * Thai fiscal year starts on October 1 and ends on September 30 (Asia/Bangkok timezone).
 */
export function getThaiFiscalYear(now: Date = new Date()): number {
  const parts = new Intl.DateTimeFormat('en-US', {
    timeZone: 'Asia/Bangkok',
    year: 'numeric',
    month: 'numeric',
  }).formatToParts(now);

  const ceYear = Number(parts.find((p) => p.type === 'year')?.value ?? now.getFullYear());
  const month = Number(parts.find((p) => p.type === 'month')?.value ?? now.getMonth() + 1);
  const buddhistYear = ceYear + 543;
  return month >= 10 ? buddhistYear + 1 : buddhistYear;
}

export function replaceYearPlaceholders(text: string): string {
  const currentYear = getThaiFiscalYear();
  const previousYear = currentYear - 1;
  return text
    .replace(/\[\[year\]\]/g, String(currentYear))
    .replace(/\[\[yearold\]\]/g, String(previousYear));
}

export function getFileIconClass(filename: string): { icon: string; color: string } {
  const ext = filename.split('.').pop()?.toLowerCase() ?? '';
  if (ext === 'pdf') return { icon: 'fa-file-pdf', color: 'text-red-500' };
  if (['doc', 'docx'].includes(ext)) return { icon: 'fa-file-word', color: 'text-blue-600' };
  if (['xls', 'xlsx'].includes(ext)) return { icon: 'fa-file-excel', color: 'text-emerald-600' };
  if (['jpg', 'jpeg', 'png'].includes(ext)) return { icon: 'fa-file-image', color: 'text-purple-500' };
  return { icon: 'fa-file', color: 'text-slate-500' };
}
