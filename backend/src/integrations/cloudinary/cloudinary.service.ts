import crypto from 'crypto';
import { env } from '../../config/env.js';

export const ALLOWED_IMAGE_MIME_TYPES = ['image/jpeg', 'image/png', 'image/webp'] as const;
export const MAX_UPLOAD_BYTES = 10 * 1024 * 1024; // 10 MB

export interface SignedUploadParams {
  cloudName: string;
  apiKey: string;
  timestamp: number;
  folder: string;
  signature: string;
  uploadUrl: string;
  isDemoMode: boolean;
}

export function isCloudinaryConfigured(): boolean {
  return Boolean(
    env.CLOUDINARY_CLOUD_NAME && env.CLOUDINARY_API_KEY && env.CLOUDINARY_API_SECRET
  );
}

/**
 * Generates Cloudinary signed direct-upload parameters on the server.
 * Secrets never leave the backend.
 */
export function createCloudinaryUploadSignature(
  folder: 'civicpulse/complaints' | 'civicpulse/evidence'
): SignedUploadParams {
  const timestamp = Math.floor(Date.now() / 1000);

  if (!isCloudinaryConfigured()) {
    return {
      cloudName: 'demo',
      apiKey: 'demo_public_placeholder',
      timestamp,
      folder,
      signature: 'demo_signature_configure_cloudinary_env',
      uploadUrl: 'https://api.cloudinary.com/v1_1/demo/image/upload',
      isDemoMode: true,
    };
  }

  // Cloudinary signature format: sorted params joined by & + api_secret, SHA-1 hex digest
  const paramsToSign = `folder=${folder}&timestamp=${timestamp}${env.CLOUDINARY_API_SECRET}`;
  const signature = crypto.createHash('sha1').update(paramsToSign).digest('hex');

  return {
    cloudName: env.CLOUDINARY_CLOUD_NAME!,
    apiKey: env.CLOUDINARY_API_KEY!,
    timestamp,
    folder,
    signature,
    uploadUrl: `https://api.cloudinary.com/v1_1/${env.CLOUDINARY_CLOUD_NAME}/image/upload`,
    isDemoMode: false,
  };
}
