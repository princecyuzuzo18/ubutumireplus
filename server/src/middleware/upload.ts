import crypto from 'node:crypto';
import fs from 'node:fs';
import path from 'node:path';
import multer from 'multer';
import { env } from '../config/env.ts';

if (!fs.existsSync(env.uploadDir)) {
  fs.mkdirSync(env.uploadDir, { recursive: true });
}

const ALLOWED_MIMES = new Set(['image/jpeg', 'image/png', 'image/webp']);
const EXT_MAP: Record<string, string> = {
  'image/jpeg': '.jpg',
  'image/png': '.png',
  'image/webp': '.webp',
};

const storage = multer.diskStorage({
  destination: (_req, _file, cb) => {
    cb(null, env.uploadDir);
  },
  filename: (_req, file, cb) => {
    const ext = EXT_MAP[file.mimetype] || '.jpg';
    const randomName = `${Date.now()}_${crypto.randomBytes(12).toString('hex')}${ext}`;
    cb(null, randomName);
  },
});

export const imageUpload = multer({
  storage,
  limits: {
    fileSize: env.maxUploadBytes,
  },
  fileFilter: (_req, file, cb) => {
    if (!ALLOWED_MIMES.has(file.mimetype)) {
      cb(new Error('Only JPG, PNG, and WebP images are permitted.'));
      return;
    }
    cb(null, true);
  },
});

/**
 * Browsers can lie about Content-Type. Check the actual file header before we
 * trust an uploaded image, and remove the rejected file from disk.
 */
export function verifyUploadedImage(filePath: string, mimeType: string): string | null {
  let header: Buffer;
  try {
    const fd = fs.openSync(filePath, 'r');
    header = Buffer.alloc(16);
    fs.readSync(fd, header, 0, 16, 0);
    fs.closeSync(fd);
  } catch {
    return 'The uploaded file could not be read.';
  }

  if (mimeType === 'image/jpeg' && header[0] === 0xff && header[1] === 0xd8 && header[2] === 0xff) {
    return null;
  }
  if (
    mimeType === 'image/png' &&
    header.subarray(0, 8).equals(Buffer.from([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a]))
  ) {
    return null;
  }
  if (
    mimeType === 'image/webp' &&
    header.subarray(0, 4).toString('ascii') === 'RIFF' &&
    header.subarray(8, 12).toString('ascii') === 'WEBP'
  ) {
    return null;
  }
  return 'The file does not match its declared image type. Only JPG, PNG, and WebP are permitted.';
}

export function removeUploadedFile(filePath: string): void {
  try {
    fs.unlinkSync(filePath);
  } catch {
    // Already gone; nothing to clean up.
  }
}

export function resolveSafeUploadPath(filename: string): string | null {
  const safeBase = path.resolve(env.uploadDir);
  const resolved = path.resolve(safeBase, path.basename(filename));
  if (!resolved.startsWith(safeBase + path.sep)) {
    return null;
  }
  return resolved;
}
