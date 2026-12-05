import { Request, Response } from 'express';
import { z } from 'zod';
import {
  ALLOWED_IMAGE_MIME_TYPES,
  MAX_UPLOAD_BYTES,
  createCloudinaryUploadSignature,
} from '../../integrations/cloudinary/cloudinary.service.js';

const uploadSignatureSchema = z.object({
  purpose: z.enum(['complaint', 'evidence']).default('complaint'),
  mimeType: z.enum(ALLOWED_IMAGE_MIME_TYPES, {
    errorMap: () => ({
      message: `Unsupported file type. Allowed MIME types: ${ALLOWED_IMAGE_MIME_TYPES.join(', ')}`,
    }),
  }),
  fileSizeBytes: z
    .number()
    .int()
    .positive()
    .max(MAX_UPLOAD_BYTES, `File exceeds maximum allowed size of ${MAX_UPLOAD_BYTES / (1024 * 1024)} MB.`),
});

const confirmMediaSchema = z.object({
  secureUrl: z.string().url(),
  publicId: z.string().min(1).max(255),
  format: z.enum(['jpg', 'jpeg', 'png', 'webp']).optional(),
  bytes: z.number().int().positive().max(MAX_UPLOAD_BYTES).optional(),
});

export function requestUploadSignature(req: Request, res: Response): void {
  if (!req.user) {
    res.status(401).json({ success: false, error: { code: 'UNAUTHORIZED' } });
    return;
  }

  const parsed = uploadSignatureSchema.safeParse(req.body);
  if (!parsed.success) {
    res.status(400).json({
      success: false,
      error: {
        code: 'INVALID_UPLOAD_REQUEST',
        message: 'Upload validation failed.',
        details: parsed.error.errors,
      },
    });
    return;
  }

  if (parsed.data.purpose === 'evidence' && req.user.role !== 'WORKER' && req.user.role !== 'ADMIN') {
    res.status(403).json({
      success: false,
      error: { code: 'FORBIDDEN', message: 'Only field workers may sign resolution evidence uploads.' },
    });
    return;
  }

  const folder =
    parsed.data.purpose === 'evidence' ? 'civicpulse/evidence' : 'civicpulse/complaints';
  const signedParams = createCloudinaryUploadSignature(folder);

  res.json({
    success: true,
    data: signedParams,
  });
}

export function confirmMediaUpload(req: Request, res: Response): void {
  if (!req.user) {
    res.status(401).json({ success: false, error: { code: 'UNAUTHORIZED' } });
    return;
  }

  const parsed = confirmMediaSchema.safeParse(req.body);
  if (!parsed.success) {
    res.status(400).json({
      success: false,
      error: {
        code: 'VALIDATION_ERROR',
        message: 'Invalid uploaded media metadata.',
        details: parsed.error.errors,
      },
    });
    return;
  }

  res.json({
    success: true,
    data: {
      confirmed: true,
      media: parsed.data,
    },
  });
}
