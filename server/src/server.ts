import http from 'http';
import { Server as SocketIOServer } from 'socket.io';
import app from './app';
import { env } from './config/env';
import { prisma } from './config/prisma';
import { initAlertSocket } from './sockets/alert.socket';

const httpServer = http.createServer(app);

export const io = new SocketIOServer(httpServer, {
  cors: {
    origin: env.corsOrigins,
    credentials: true,
  },
});

initAlertSocket(io);

const server = httpServer.listen(env.PORT, () => {
  console.log(
    `🚀 RiskPulse API listening on port ${env.PORT} (${env.NODE_ENV})`
  );
});

async function shutdown(signal: string): Promise<void> {
  console.log(`\n${signal} received. Shutting down gracefully...`);
  server.close(async () => {
    await prisma.$disconnect();
    console.log('Database disconnected. Process exiting.');
    process.exit(0);
  });
}

process.on('SIGTERM', () => {
  void shutdown('SIGTERM');
});
process.on('SIGINT', () => {
  void shutdown('SIGINT');
});
