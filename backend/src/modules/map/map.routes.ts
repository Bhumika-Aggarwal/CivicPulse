import { Router } from 'express';
import { getMapComplaints, getMapWorkers } from './map.controller.js';
import { authenticate, authorize } from '../../middleware/auth.middleware.js';

export const mapRouter = Router();

mapRouter.use(authenticate);

mapRouter.get('/complaints', getMapComplaints);
mapRouter.get('/workers', authorize(['SUPERVISOR', 'ADMIN']), getMapWorkers);
