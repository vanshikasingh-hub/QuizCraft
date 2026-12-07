import crypto from 'crypto';
import jwt from 'jsonwebtoken';
import { db } from '../db.js';

const JWT_SECRET = process.env.JWT_SECRET || 'quizcraft-dev-jwt-secret-change-me';
const JWT_EXPIRES_IN = process.env.JWT_EXPIRES_IN || '7d';
const SESSION_TTL_MS = 7 * 24 * 60 * 60 * 1000;

export function createAuthSession(userId) {
  const sessionId = `ses_${crypto.randomUUID()}`;
  const now = Date.now();
  const expiresAt = now + SESSION_TTL_MS;

  db.prepare(`
    INSERT INTO sessions (id, user_id, expires_at, revoked, created_at)
    VALUES (?, ?, ?, 0, ?)
  `).run(sessionId, userId, expiresAt, new Date(now).toISOString());

  const token = jwt.sign({ sub: userId, sid: sessionId }, JWT_SECRET, { expiresIn: JWT_EXPIRES_IN });
  return { token, sessionId };
}

export function revokeSession(sessionId) {
  if (!sessionId) return;
  db.prepare(`UPDATE sessions SET revoked = 1 WHERE id = ?`).run(sessionId);
}

export function revokeAllUserSessions(userId, exceptSessionId = null) {
  if (!userId) return;
  if (exceptSessionId) {
    db.prepare(`UPDATE sessions SET revoked = 1 WHERE user_id = ? AND id != ?`).run(userId, exceptSessionId);
  } else {
    db.prepare(`UPDATE sessions SET revoked = 1 WHERE user_id = ?`).run(userId);
  }
}

export function sanitizeUser(row) {
  if (!row) return null;
  let preferences = {};
  try {
    preferences = row.preferences_json ? JSON.parse(row.preferences_json) : {};
  } catch {
    preferences = {};
  }
  return {
    id: row.id,
    name: row.name,
    email: row.email,
    mobile: row.mobile,
    emailVerified: Boolean(row.email_verified),
    mobileVerified: Boolean(row.mobile_verified),
    preferences,
    createdAt: row.created_at,
    updatedAt: row.updated_at
  };
}

export function requireAuth(req, res, next) {
  const authHeader = req.headers.authorization || '';
  const token = authHeader.startsWith('Bearer ') ? authHeader.slice(7).trim() : '';

  if (!token) {
    return res.status(401).json({ error: 'Authentication required. Please log in.' });
  }

  try {
    const payload = jwt.verify(token, JWT_SECRET);
    if (!payload.sid) {
      return res.status(401).json({ error: 'Session invalid. Please log in again.' });
    }

    const sessionRow = db.prepare(`SELECT * FROM sessions WHERE id = ? AND user_id = ?`).get(payload.sid, payload.sub);
    if (!sessionRow || sessionRow.revoked || sessionRow.expires_at < Date.now()) {
      return res.status(401).json({ error: 'Session expired or revoked. Please log in again.' });
    }

    const userRow = db.prepare(`SELECT * FROM users WHERE id = ?`).get(payload.sub);
    if (!userRow) {
      return res.status(401).json({ error: 'Session invalid or user not found.' });
    }
    req.user = sanitizeUser(userRow);
    req.userRow = userRow;
    req.sessionId = payload.sid;
    next();
  } catch {
    return res.status(401).json({ error: 'Session expired or invalid token. Please log in again.' });
  }
}
