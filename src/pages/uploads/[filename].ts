import fs from 'node:fs/promises';
import path from 'node:path';
import type { APIRoute } from 'astro';

const UPLOADS_DIR = path.resolve(process.cwd(), 'uploads');

const MIME_TYPES: Record<string, { mime: string; inline: boolean }> = {
  '.pdf': { mime: 'application/pdf', inline: true },
  '.jpg': { mime: 'image/jpeg', inline: true },
  '.jpeg': { mime: 'image/jpeg', inline: true },
  '.png': { mime: 'image/png', inline: true },
  '.doc': { mime: 'application/msword', inline: false },
  '.docx': {
    mime: 'application/vnd.openxmlformats-officedocument.wordprocessingml.document',
    inline: false,
  },
  '.xls': { mime: 'application/vnd.ms-excel', inline: false },
  '.xlsx': {
    mime: 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet',
    inline: false,
  },
};

export const GET: APIRoute = async ({ params }) => {
  const rawName = params.filename;
  if (!rawName) return new Response('Not Found', { status: 404 });

  const safeName = path.basename(rawName);
  if (safeName !== rawName || safeName.startsWith('.') || safeName.includes('\0')) {
    return new Response('Forbidden', { status: 403 });
  }

  const ext = path.extname(safeName).toLowerCase();
  const typeInfo = MIME_TYPES[ext];
  if (!typeInfo) {
    return new Response('Forbidden file type', { status: 403 });
  }

  const resolvedPath = path.resolve(UPLOADS_DIR, safeName);
  if (!resolvedPath.startsWith(UPLOADS_DIR + path.sep)) {
    return new Response('Forbidden', { status: 403 });
  }

  try {
    const data = await fs.readFile(resolvedPath);
    const disposition = typeInfo.inline ? 'inline' : 'attachment';

    return new Response(data, {
      status: 200,
      headers: {
        'Content-Type': typeInfo.mime,
        'Content-Disposition': `${disposition}; filename="${encodeURIComponent(safeName)}"`,
        'X-Content-Type-Options': 'nosniff',
        'X-Frame-Options': 'SAMEORIGIN',
        'Content-Security-Policy': "default-src 'none'; sandbox",
        'Cache-Control': 'public, max-age=3600',
      },
    });
  } catch {
    return new Response('File not found', { status: 404 });
  }
};
