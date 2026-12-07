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

function buildCorsOptions() {
  const configured = [
    process.env.FRONTEND_URL,
    ...(process.env.CORS_ORIGINS || '').split(',')
  ]
    .map(o => (o || '').trim().replace(/\/+$/, ''))
    .filter(Boolean);

  const devDefaults = ['http://localhost:5173', 'http://127.0.0.1:5173', 'http://localhost:4173'];
  const allowList = new Set(
    process.env.NODE_ENV === 'production'
      ? configured
      : [...configured, ...devDefaults]
  );

  return {
    origin(origin, callback) {
      // Allow same-origin / non-browser requests (no Origin header)
      if (!origin) return callback(null, true);
      const cleanOrigin = origin.trim().replace(/\/+$/, '');
      if (allowList.has(cleanOrigin)) {
        return callback(null, true);
      }
      if (process.env.NODE_ENV !== 'production' && /^https?:\/\/(localhost|127\.0\.0\.1)(:\d+)?$/.test(cleanOrigin)) {
        return callback(null, true);
      }
      return callback(new Error(`CORS origin not allowed: ${origin}`));
    },
    credentials: true
  };
}

export function createApp() {
  initDatabase();

  const app = express();
  app.set('trust proxy', 1);
  app.use(cors(buildCorsOptions()));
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
    res.json({
      status: dbOk ? 'ok' : 'degraded',
      service: 'QuizCraft API',
      database: dbOk ? 'connected' : 'error',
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

  // Serve built frontend in production if dist exists
  const distDir = path.join(__dirname, '..', 'dist');
  if (fs.existsSync(distDir)) {
    app.use(express.static(distDir));
    app.get(/^(?!\/api).*/, (req, res) => {
      res.sendFile(path.join(distDir, 'index.html'));
    });
  }

  return app;
}

const PORT = Number(process.env.API_PORT || process.env.PORT || 5000);

if (process.argv[1] && path.resolve(process.argv[1]) === path.resolve(__filename)) {
  const app = createApp();
  app.listen(PORT, () => {
    console.log(`QuizCraft API server running at http://localhost:${PORT}`);
  });
}
