import { Router } from 'express';
import { requestUploadSignature, confirmMediaUpload } from './media.controller.js';
import { authenticate } from '../../middleware/auth.middleware.js';

export const mediaRouter = Router();

mediaRouter.use(authenticate);

mediaRouter.post('/upload-signature', requestUploadSignature);
mediaRouter.post('/confirm', confirmMediaUpload);
