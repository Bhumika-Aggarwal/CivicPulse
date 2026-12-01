import http from 'http';
import { Server } from 'socket.io';
import { app } from './app.js';
import { env } from './config/env.js';
import { logger } from './config/logger.js';
import { initializeSocketGateway } from './realtime/socket.js';

const server = http.createServer(app);

export const io = new Server(server, {
  cors: {
    origin: env.CLIENT_ORIGIN,
    methods: ['GET', 'POST'],
    credentials: true,
  },
});

initializeSocketGateway(io);

const PORT = env.PORT || 4000;

server.listen(PORT, () => {
  logger.info(`🚀 CivicPulse API Server running at http://localhost:${PORT}`);
  logger.info(`📡 Socket.IO authenticated gateway ready for connections`);
});
