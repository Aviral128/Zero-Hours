import 'dotenv/config';
import express from 'express';
import cookieParser from 'cookie-parser';
import path from 'path';
import { fileURLToPath } from 'url';
import { studentRouter } from './src/server/routes/studentRoutes.ts';
import { mockStudentRouter } from './src/server/routes/mockStudentRoutes.ts';
import { adminRouter } from './src/server/routes/adminRoutes.ts';
import { voiceRouter } from './src/server/routes/voiceRoutes.ts';
import { ensureAdminRosterSeeded } from './src/server/adminRoster.ts';
import { purgeInactiveAdminSessions } from './src/server/auth.ts';
import { ensureChallengesSeeded } from './src/server/competition.ts';
import { ensureMockSeeded, getActiveGameMode } from './src/server/systemMode.ts';
import { withDbRetry } from './src/db/index.ts';
import { MOCK_TOTAL_CHALLENGES, TOTAL_CHALLENGES } from './src/shared/types.ts';

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);

async function startServer() {
  const bootRetryOpts = { maxAttempts: 6, initialDelayMs: 500, maxDelayMs: 3000 };
  withDbRetry(() => ensureAdminRosterSeeded(), bootRetryOpts).catch((err) => {
    console.error('Admin roster bootstrap warning:', err);
  });
  withDbRetry(() => ensureChallengesSeeded(), bootRetryOpts).catch((err) => {
    console.error('Challenges seed bootstrap warning:', err);
  });
  withDbRetry(() => ensureMockSeeded(), bootRetryOpts).catch((err) => {
    console.error('Mock seed bootstrap warning:', err);
  });
  const idleSweeper = setInterval(() => {
    purgeInactiveAdminSessions().catch(() => {});
  }, 60_000);
  idleSweeper.unref?.();
  const app = express();
  const PORT = Number(process.env.PORT || 3000);

  app.set('trust proxy', 1);
  app.use('/api/admin/questions/parse-pdf', express.json({ limit: '14mb' }));
  app.use(express.json({ limit: '2mb' }));
  app.use(cookieParser());

  // Basic origin/CSRF guard for state-mutating API calls
  app.use('/api', (req, res, next) => {
    if (['POST', 'PUT', 'PATCH', 'DELETE'].includes(req.method)) {
      const origin = req.headers.origin;
      const host = req.headers['x-forwarded-host'] || req.headers.host;
      if (origin && host) {
        try {
          const parsedOrigin = new URL(origin);
          if (parsedOrigin.host !== String(host).split(',')[0].trim() && !req.headers.authorization) {
            return res.status(403).json({ error: 'Cross-origin request rejected.' });
          }
        } catch {
          return res.status(403).json({ error: 'Invalid request origin.' });
        }
      }
    }
    return next();
  });

  app.get('/api/health', (_req, res) => {
    res.json({
      status: 'ok',
      app: 'CHRONOSPHERE: ZERO HOUR',
      serverNow: new Date().toISOString(),
    });
  });

  app.get('/api/system/mode', async (_req, res) => {
    try {
      const snap = await getActiveGameMode();
      return res.json(snap);
    } catch {
      return res.json({
        mode: 'REAL',
        updatedAt: null,
        realChallengeCount: TOTAL_CHALLENGES,
        mockChallengeCount: MOCK_TOTAL_CHALLENGES,
      });
    }
  });

  app.use('/api/student', studentRouter);
  app.use('/api/mock', mockStudentRouter);
  app.use('/api/admin', adminRouter);
  app.use('/api/voice', voiceRouter);

  // Unknown API route handler
  app.use('/api', (_req, res) => {
    res.status(404).json({ error: 'Endpoint not found.' });
  });

  if (process.env.NODE_ENV !== 'production') {
    const { createServer: createViteServer } = await import('vite');
    const vite = await createViteServer({
      server: { middlewareMode: true },
      appType: 'spa',
    });
    app.use(vite.middlewares);
  } else {
    const distDir = path.resolve(__dirname, 'dist');
    app.use(
      express.static(distDir, {
        maxAge: '1d',
        index: false,
      })
    );
    app.get('*', (_req, res) => {
      res.sendFile(path.join(distDir, 'index.html'));
    });
  }

  const httpServer = app.listen(PORT, '0.0.0.0', () => {
    console.log(`CHRONOSPHERE: ZERO HOUR server listening on http://0.0.0.0:${PORT}`);
  });
  httpServer.keepAliveTimeout = 65_000;
  httpServer.headersTimeout = 66_000;
  httpServer.maxConnections = 2500;
}

startServer().catch((err) => {
  console.error('Fatal server startup error:', err);
  process.exit(1);
});
