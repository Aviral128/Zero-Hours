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
import { isWeakSecret, purgeInactiveAdminSessions, validateProductionCryptoConfig } from './src/server/auth.ts';
import { ensureChallengesSeeded } from './src/server/competition.ts';
import { ensureMockSeeded, getActiveGameModeStrict, SystemModeUnavailableError } from './src/server/systemMode.ts';
import {
  apiErrorAutoCaptureMiddleware,
  apiUnhandledErrorMiddleware,
  incidentsPublicRouter,
  recordTechnicalIncident,
} from './src/server/incidentReporter.ts';
import { pool, withDbRetry } from './src/db/index.ts';
import { realtimeHub } from './src/server/realtime.ts';

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);

async function startServer() {
  if (process.env.NODE_ENV === 'production') {
    validateProductionCryptoConfig();
    if (process.env.SQL_PASSWORD && isWeakSecret(process.env.SQL_PASSWORD)) {
      throw new Error('FATAL: SQL_PASSWORD is set to a weak placeholder value in production.');
    }
    if (process.env.ADMIN_PASSCODE && isWeakSecret(process.env.ADMIN_PASSCODE)) {
      throw new Error('FATAL: ADMIN_PASSCODE is set to a weak placeholder value in production.');
    }
  }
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
  // Pre-warm active game mode cache at startup so cold-start requests immediately know REAL vs MOCK
  withDbRetry(() => getActiveGameModeStrict(true), bootRetryOpts).catch((err) => {
    console.error('System mode cache warmup warning:', err);
  });

  process.on('unhandledRejection', (reason) => {
    const msg = reason instanceof Error ? `${reason.name}: ${reason.message}` : String(reason);
    console.error('Unhandled Promise Rejection:', reason);
    void recordTechnicalIncident({
      category: 'AUTO_SERVER',
      description: `[AUTO · PROCESS] UnhandledRejection — ${msg.slice(0, 260)}`,
      dedupeKey: `PROC_REJ::${msg.slice(0, 100)}`,
    });
  });

  const idleSweeper = setInterval(() => {
    purgeInactiveAdminSessions().catch(() => {});
  }, 60_000);
  idleSweeper.unref?.();
  const app = express();
  const PORT = Number(process.env.PORT || 3000);

  app.set('trust proxy', 1);
  app.disable('x-powered-by');
  app.use((_req, res, next) => {
    res.setHeader('X-Content-Type-Options', 'nosniff');
    res.setHeader('Referrer-Policy', 'strict-origin-when-cross-origin');
    res.setHeader('Permissions-Policy', 'camera=(), microphone=(), geolocation=()');
    next();
  });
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

  // Automatically record any 5xx API errors into Technical Incidents
  app.use('/api', apiErrorAutoCaptureMiddleware);

  // Prevent proxies, CDNs, and browsers from caching live API responses (mode switches, logins, sessions)
  app.use('/api', (_req, res, next) => {
    res.setHeader('Cache-Control', 'no-store, no-cache, must-revalidate, proxy-revalidate');
    res.setHeader('Pragma', 'no-cache');
    res.setHeader('Expires', '0');
    next();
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
      const snap = await getActiveGameModeStrict();
      return res.json(snap);
    } catch (err) {
      if (err instanceof SystemModeUnavailableError) {
        return res.status(503).json({
          error: 'Competition database is waking up. Retrying...',
          retryable: true,
        });
      }
      return res.status(503).json({
        error: 'System mode temporarily unavailable. Retrying...',
        retryable: true,
      });
    }
  });

  app.use('/api/incidents', incidentsPublicRouter);
  app.use('/api/student', studentRouter);
  app.use('/api/mock', mockStudentRouter);
  app.use('/api/admin', adminRouter);
  app.use('/api/voice', voiceRouter);

  // Unknown API route handler
  app.use('/api', (_req, res) => {
    res.status(404).json({ error: 'Endpoint not found.' });
  });

  // Unhandled API exception auto-capture handler
  app.use('/api', apiUnhandledErrorMiddleware);

  // Restrict /assets/aistudio/ strictly to explicitly allowlisted public brand imagery
  // so sensitive uploaded roster CSVs, internal PDFs, and screenshots are never publicly downloadable.
  const PUBLIC_AISTUDIO_ASSETS = new Set(['/assets/aistudio/chronosphere-logo_d1f2b608.webp']);
  app.use((req, res, next) => {
    let decodedPath = req.path;
    try {
      decodedPath = decodeURIComponent(req.path);
    } catch {
      return res.status(400).end();
    }
    const normalizedPath = path.posix.normalize(decodedPath);
    if (normalizedPath.toLowerCase().startsWith('/assets/aistudio/')) {
      if (!PUBLIC_AISTUDIO_ASSETS.has(normalizedPath)) {
        return res.status(404).type('text/plain').send('Not found');
      }
    }
    return next();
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
      res.setHeader('Cache-Control', 'no-store');
      res.sendFile(path.join(distDir, 'index.html'));
    });
  }

  const httpServer = app.listen(PORT, '0.0.0.0', () => {
    console.log(`CHRONOSPHERE: ZERO HOUR server listening on http://0.0.0.0:${PORT}`);
  });
  httpServer.keepAliveTimeout = 65_000;
  httpServer.headersTimeout = 66_000;
  httpServer.maxConnections = 2500;

  let shuttingDown = false;
  const gracefulShutdown = (signal: string) => {
    if (shuttingDown) return;
    shuttingDown = true;
    console.log(`Received ${signal}; shutting down CHRONOSPHERE gracefully...`);
    clearInterval(idleSweeper);
    realtimeHub.closeAll();
    const forceTimer = setTimeout(() => {
      console.error('Forced shutdown after timeout.');
      process.exit(1);
    }, 10_000);
    forceTimer.unref?.();
    httpServer.close(() => {
      pool
        .end()
        .catch(() => {})
        .finally(() => {
          clearTimeout(forceTimer);
          process.exit(0);
        });
    });
  };

  process.on('SIGTERM', () => gracefulShutdown('SIGTERM'));
  process.on('SIGINT', () => gracefulShutdown('SIGINT'));
}

startServer().catch((err) => {
  console.error('Fatal server startup error:', err);
  process.exit(1);
});
