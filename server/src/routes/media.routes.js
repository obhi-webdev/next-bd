import express from 'express';
import multer from 'multer';
import crypto from 'node:crypto';

import { rateLimit } from 'express-rate-limit';
import { requireAdmin } from '../middleware/auth.js';

const router = express.Router();

router.use(requireAdmin);

const MAX_SIZE =
  (process.env.VERCEL === '1' || process.env.NEXT_BD_SERVERLESS === '1')
    ? Math.min((8 * 1024 * 1024), 4 * 1024 * 1024)
    : (8 * 1024 * 1024);

const upload = multer({
  storage: multer.memoryStorage(),
  limits: {
    fileSize: MAX_SIZE,
    files: 1,
    fields: 2,
    fieldSize: 100
  }
});

const uploadLimiter = rateLimit({
  windowMs: 15 * 60 * 1000,
  limit: 60,
  standardHeaders: 'draft-8',
  legacyHeaders: false
});

function detectImage(buffer) {
  if (!Buffer.isBuffer(buffer)) return null;

  if (
    buffer.length > 8 &&
    buffer.subarray(0, 8).equals(
      Buffer.from([137, 80, 78, 71, 13, 10, 26, 10])
    )
  ) {
    return { mime: 'image/png', ext: 'png' };
  }

  if (
    buffer.length > 3 &&
    buffer[0] === 255 &&
    buffer[1] === 216 &&
    buffer[2] === 255
  ) {
    return { mime: 'image/jpeg', ext: 'jpg' };
  }

  if (
    buffer.length > 12 &&
    buffer.toString('ascii', 0, 4) === 'RIFF' &&
    buffer.toString('ascii', 8, 12) === 'WEBP'
  ) {
    return { mime: 'image/webp', ext: 'webp' };
  }

  if (
    buffer.length > 6 &&
    ['GIF87a', 'GIF89a'].includes(
      buffer.toString('ascii', 0, 6)
    )
  ) {
    return { mime: 'image/gif', ext: 'gif' };
  }

  return null;
}

router.get('/status', (req, res) => {
  res.json({
    success: true,
    configured: Boolean(process.env.IMAGEKIT_PRIVATE_KEY)
  });
});

router.post(
  '/upload',
  uploadLimiter,
  (req, res, next) => {
    upload.single('file')(req, res, error => {
      if (error) {
        return res.status(
          error.code === 'LIMIT_FILE_SIZE' ? 413 : 400
        ).json({
          success: false,
          message: error.code === 'LIMIT_FILE_SIZE'
            ? 'Image must be smaller than 8 MB.'
            : 'Invalid upload request.'
        });
      }

      next();
    });
  },
  async (req, res) => {

    const privateKey = process.env.IMAGEKIT_PRIVATE_KEY;

    if (!privateKey) {
      return res.status(503).json({
        success: false,
        message: 'ImageKit has not been configured.'
      });
    }

    const category = req.body.category || 'products';

    if (!['products', 'branding', 'seo'].includes(category)) {
      return res.status(400).json({
        success: false,
        message: 'Invalid media category.'
      });
    }

    const image = detectImage(req.file?.buffer);

    if (!image) {
      return res.status(400).json({
        success: false,
        message: 'Only JPG, PNG, WebP and GIF images are supported.'
      });
    }

    const fileName =
      'next-bd-' + crypto.randomUUID() + '.' + image.ext;

    const form = new FormData();

    form.append(
      'file',
      new Blob([req.file.buffer], { type: image.mime }),
      fileName
    );

    form.append('fileName', fileName);
    form.append('folder', `/next-bd/${category}`);
    form.append('useUniqueFileName', 'true');

    try {
      const authorization = Buffer
        .from(privateKey + ':')
        .toString('base64');

      const response = await fetch(
        'https://upload.imagekit.io/api/v1/files/upload',
        {
          method: 'POST',
          headers: {
            Authorization: `Basic ${authorization}`
          },
          body: form,
          signal: AbortSignal.timeout(30000)
        }
      );

      const data = await response.json();

      if (
        !response.ok ||
        !data.fileId ||
        typeof data.url !== 'string' ||
        !data.url.startsWith('https://')
      ) {
        console.error('ImageKit upload failed:', response.status);

        return res.status(502).json({
          success: false,
          message: 'Image upload failed. Check ImageKit configuration.'
        });
      }

      res.status(201).json({
        success: true,
        file: {
          id: data.fileId,
          url: data.url,
          name: data.name
        }
      });

    } catch {
      res.status(502).json({
        success: false,
        message: 'Unable to connect to ImageKit.'
      });
    }
  }
);

export default router;
