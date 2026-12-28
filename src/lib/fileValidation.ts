export const MAX_UPLOAD_BYTES = 20 * 1024 * 1024; // 20 MB

export const ALLOWED_EXTENSIONS = new Set([
  'pdf',
  'doc',
  'docx',
  'xls',
  'xlsx',
  'jpg',
  'jpeg',
  'png',
]);

function startsWithBytes(buf: Buffer, signature: number[]): boolean {
  if (buf.length < signature.length) return false;
  for (let i = 0; i < signature.length; i++) {
    if (buf[i] !== signature[i]) return false;
  }
  return true;
}

/**
 * Validates file content against expected magic bytes for the declared extension.
 * Prevents extension spoofing (e.g., uploading HTML/JS/EXE renamed to .pdf or .png).
 */
export function verifyFileMagicBytes(ext: string, buf: Buffer): boolean {
  const lower = ext.toLowerCase();
  if (buf.length < 4) return false;

  switch (lower) {
    case 'pdf':
      // %PDF-
      return startsWithBytes(buf, [0x25, 0x50, 0x44, 0x46, 0x2d]);
    case 'png':
      // 89 50 4E 47 0D 0A 1A 0A
      return startsWithBytes(buf, [0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a]);
    case 'jpg':
    case 'jpeg':
      // FF D8 FF
      return startsWithBytes(buf, [0xff, 0xd8, 0xff]);
    case 'doc':
    case 'xls':
      // OLE2 Compound Binary File: D0 CF 11 E0 A1 B1 1A E1
      return startsWithBytes(buf, [0xd0, 0xcf, 0x11, 0xe0, 0xa1, 0xb1, 0x1a, 0xe1]);
    case 'docx':
    case 'xlsx':
      // OOXML ZIP container: PK\x03\x04 (or PK\x05\x06 / PK\x07\x08)
      return (
        startsWithBytes(buf, [0x50, 0x4b, 0x03, 0x04]) ||
        startsWithBytes(buf, [0x50, 0x4b, 0x05, 0x06]) ||
        startsWithBytes(buf, [0x50, 0x4b, 0x07, 0x08])
      );
    default:
      return false;
  }
}

export function sanitizeOriginalFilename(name: string): string {
  // Remove path separators, null bytes, and control characters
  return name
    .replace(/[/\\]/g, '_')
    .replace(/[\u0000-\u001f\u007f]/g, '')
    .trim()
    .slice(0, 200);
}
