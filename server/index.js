import 'dotenv/config';
import express from 'express';
import cors from 'cors';
import path from 'path';
import fs from 'fs';
import { fileURLToPath } from 'url';
import { db, initDatabase } from './db.js';
import { getSmsConfig, isEmailConfigured, isSmsConfigured } from './otpService.js';
import authRoutes from './routes/auth.js';
import profileRoutes from './routes/profile.js';
import questionRoutes from './routes/questions.js';
import attemptRoutes from './routes/attempts.js';
import notificationRoutes from './routes/notifications.js';

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);

const DEV_ORIGINS = [
  'http://localhost:3000',
  'http://localhost:5173',
  'http://127.0.0.1:3000',
  'http://127.0.0.1:5173',
  'http://localhost:4173',
  'http://127.0.0.1:4173'
];

// Verified production frontend origin(s) + environment-configured origins
const KNOWN_PRODUCTION_ORIGINS = [
  'https://quizcraft-p4dp.onrender.com'
];

export function getAllowedOrigins() {
  const envOrigins = [
    process.env.FRONTEND_URL,
    process.env.CLIENT_URL,
    process.env.RENDER_EXTERNAL_URL,
    ...(process.env.CORS_ORIGINS || '').split(',')
  ]
    .map(o => (o || '').trim().replace(/\/+$/, ''))
    .filter(Boolean);

  const list =
    process.env.NODE_ENV === 'production'
      ? [...KNOWN_PRODUCTION_ORIGINS, ...envOrigins]
      : [...KNOWN_PRODUCTION_ORIGINS, ...envOrigins, ...DEV_ORIGINS];

  return new Set(list);
}

function isSameServerOrigin(req, cleanOrigin) {
  const host = (req.get('x-forwarded-host') || req.get('host') || '').split(',')[0].trim();
  if (!host) return false;
  const proto = (req.get('x-forwarded-proto') || req.protocol || 'https').split(',')[0].trim();
  const selfOrigin = `${proto}://${host}`.replace(/\/+$/, '');
  return cleanOrigin === selfOrigin || cleanOrigin === `https://${host}` || cleanOrigin === `http://${host}`;
}

export function buildCorsOptionsDelegate() {
  const allowList = getAllowedOrigins();

  return (req, callback) => {
    const rawOrigin = req.headers.origin;

    // Allow requests without an Origin header (health checks, curl, server-to-server)
    if (!rawOrigin) {
      return callback(null, { origin: false });
    }

    const cleanOrigin = String(rawOrigin).trim().replace(/\/+$/, '');
    const isDevLocalhost =
      process.env.NODE_ENV !== 'production' &&
      /^https?:\/\/(localhost|127\.0\.0\.1)(:\d+)?$/.test(cleanOrigin);

    if (allowList.has(cleanOrigin) || isSameServerOrigin(req, cleanOrigin) || isDevLocalhost) {
      return callback(null, {
        origin: true,
        credentials: true,
        methods: ['GET', 'POST', 'PUT', 'PATCH', 'DELETE', 'OPTIONS'],
        allowedHeaders: ['Content-Type', 'Authorization'],
        optionsSuccessStatus: 204
      });
    }

    const err = new Error('Origin not allowed by CORS policy.');
    err.statusCode = 403;
    err.code = 'CORS_NOT_ALLOWED';
    err.rejectedOrigin = cleanOrigin;
    return callback(err);
  };
}

export function createApp() {
  let dbReady = true;
  try {
    initDatabase();
  } catch (err) {
    dbReady = false;
    console.error('Database initialization warning:', err.message);
  }

  const app = express();
  app.set('trust proxy', 1);

  const corsMiddleware = cors(buildCorsOptionsDelegate());
  app.use(corsMiddleware);
  app.options(/.*/, corsMiddleware);
  app.use(express.json({ limit: '2mb' }));

  app.get('/api/health', (req, res) => {
    let dbOk = false;
    try {
      db.prepare('SELECT 1').get();
      dbOk = true;
    } catch {
      dbOk = false;
    }

    const smsCfg = getSmsConfig();
    res.status(dbOk ? 200 : 503).json({
      status: dbOk ? 'ok' : 'degraded',
      service: 'QuizCraft API',
      database: dbOk && dbReady ? 'connected' : 'error',
      emailConfigured: isEmailConfigured(),
      smsConfigured: isSmsConfigured(),
      smsProvider: smsCfg.provider || 'unconfigured',
      timestamp: new Date().toISOString()
    });
  });

  app.use('/api/auth', authRoutes);
  app.use('/api/profile', profileRoutes);
  app.use('/api', questionRoutes);
  app.use('/api', attemptRoutes);
  app.use('/api', notificationRoutes);

  // Serve built frontend if dist exists; otherwise expose clean API root status
  const distDir = path.join(__dirname, '..', 'dist');
  if (fs.existsSync(distDir)) {
    app.use(express.static(distDir));
    app.get(/^(?!\/api).*/, (req, res) => {
      res.sendFile(path.join(distDir, 'index.html'));
    });
  } else {
    app.get('/', (req, res) => {
      res.json({
        status: 'ok',
        service: 'QuizCraft API',
        health: '/api/health'
      });
    });
  }

  // Centralized error handler (clean JSON responses without leaking stack traces)
  app.use((err, req, res, _next) => {
    if (err?.code === 'CORS_NOT_ALLOWED') {
      console.warn(`Blocked CORS request from origin: ${err.rejectedOrigin}`);
      return res.status(403).json({
        error: 'Origin not allowed by CORS policy.'
      });
    }

    if (err instanceof SyntaxError && err.status === 400 && 'body' in err) {
      return res.status(400).json({ error: 'Invalid JSON request payload.' });
    }

    console.error('Unhandled server error:', err?.message || err);
    const status = Number(err?.statusCode || err?.status) || 500;
    return res.status(status).json({
      error: status >= 500 && process.env.NODE_ENV === 'production'
        ? 'Internal server error.'
        : (err?.message || 'Internal server error.')
    });
  });

  return app;
}

const PORT = Number(process.env.PORT || process.env.API_PORT || 5000);

if (process.argv[1] && path.resolve(process.argv[1]) === path.resolve(__filename)) {
  const app = createApp();
  app.listen(PORT, '0.0.0.0', () => {
    console.log(`QuizCraft API server listening on 0.0.0.0:${PORT}`);
  });
}
