import { Router } from 'express';
import {
  analyzeDraftController,
  getAiHealth,
  summarizeController,
} from './ai.controller.js';
import { authenticate, authorize } from '../../middleware/auth.middleware.js';

export const aiRouter = Router();

aiRouter.get('/health', getAiHealth);
aiRouter.post('/analyze-draft', authenticate, analyzeDraftController);
aiRouter.post('/summarize', authenticate, authorize(['SUPERVISOR', 'ADMIN']), summarizeController);
