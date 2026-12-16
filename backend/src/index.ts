import http from 'http';
import express from 'express';
import cors from 'cors';
import helmet from 'helmet';
import { env } from './config/env';
import { prisma } from './lib/prisma';
import { initSocketIO } from './services/socket';
import { startReminderScheduler, stopReminderScheduler } from './services/reminderScheduler';
import { startTelegramBot, stopTelegramBot } from './bot/telegramBot';
import { stopAllBroadcastWorkers } from './services/broadcasterService';
import { disconnectAllUserbots } from './services/userbotManager';

import authRoutes from './routes/auth.routes';
import cargoRoutes from './routes/cargo.routes';
import archiveRoutes from './routes/archive.routes';
import settingsRoutes from './routes/settings.routes';
import adminRoutes from './routes/admin.routes';
import broadcastRoutes from './routes/broadcast.routes';

const app = express();
const httpServer = http.createServer(app);

// Security & middleware
app.use(
  helmet({
    crossOriginResourcePolicy: { policy: 'cross-origin' },
  })
);
app.use(
  cors({
    origin: env.corsOrigin === '*' ? true : env.corsOrigin.split(','),
    credentials: true,
  })
);
app.use(express.json({ limit: '2mb' }));

// Health check
app.get('/health', (_req, res) => res.status(200).send('ok'));

app.get('/api/health', async (_req, res) => {
  try {
    await prisma.$queryRaw`SELECT 1`;
    res.json({
      status: 'ok',
      service: 'MMSH BOARD API',
      timestamp: new Date().toISOString(),
    });
  } catch {
    res.status(503).json({
      status: 'degraded',
      service: 'MMSH BOARD API',
      database: 'disconnected',
      timestamp: new Date().toISOString(),
    });
  }
});

// Mount API routes
app.use('/api/auth', authRoutes);
app.use('/api/cargos', cargoRoutes);
app.use('/api/archive', archiveRoutes);
app.use('/api/settings', settingsRoutes);
app.use('/api/admin', adminRoutes);
app.use('/api/broadcast', broadcastRoutes);

// 404 fallback
app.use('/api/*', (_req, res) => {
  res.status(404).json({ error: 'API yo‘nalishi topilmadi' });
});

// Initialize Socket.IO
initSocketIO(httpServer);

httpServer.listen(env.port, '0.0.0.0', () => {
  console.log(`
╔══════════════════════════════════════════════════════╗
║   MMSH BOARD — Smart Logistics. Real-Time Control.   ║
║   Backend API + Socket.IO running on port ${String(env.port).padEnd(10)} ║
╚══════════════════════════════════════════════════════╝
  `);
  startReminderScheduler();
  startTelegramBot();

  const renderUrl = process.env.RENDER_EXTERNAL_URL;
  if (renderUrl) {
    setInterval(async () => {
      try {
        const res = await fetch(`${renderUrl}/health`);
        if (!res.ok) {
          throw new Error(`HTTP ${res.status}`);
        }
        console.log('[KeepAlive] ping ok');
      } catch (err) {
        const message = err instanceof Error ? err.message : String(err);
        console.error('[KeepAlive] ping error:', message);
      }
    }, 10 * 60 * 1000);
  }
});

// Graceful shutdown
const shutdown = async () => {
  console.log('\n[MMSH BOARD] Shutting down gracefully...');
  stopReminderScheduler();
  stopTelegramBot();
  stopAllBroadcastWorkers();
  await disconnectAllUserbots();
  await prisma.$disconnect();
  httpServer.close(() => {
    process.exit(0);
  });
};

process.on('SIGINT', shutdown);
process.on('SIGTERM', shutdown);
