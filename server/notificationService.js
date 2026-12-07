import crypto from 'crypto';
import { db } from './db.js';

export function createNotification({ userId, type = 'info', title, message }) {
  if (!userId || !title) return null;
  const id = `ntf_${crypto.randomUUID()}`;
  const createdAt = new Date().toISOString();

  db.prepare(`
    INSERT INTO notifications (id, user_id, type, title, message, is_read, created_at)
    VALUES (?, ?, ?, ?, ?, 0, ?)
  `).run(id, userId, type, title, message || '', createdAt);

  return {
    id,
    userId,
    type,
    title,
    message: message || '',
    isRead: false,
    createdAt
  };
}
