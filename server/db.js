import fs from 'fs';
import path from 'path';
import { fileURLToPath } from 'url';
import { DatabaseSync } from 'node:sqlite';
import {
  INITIAL_TOPICS,
  INITIAL_QUESTIONS,
  INITIAL_SOURCES,
  INITIAL_INGESTION_LOGS
} from '../src/data/initialData.js';

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);

const DATA_DIR = path.join(__dirname, 'data');
const rawDbPath = process.env.QUIZCRAFT_DB_PATH || process.env.DATABASE_URL || '';
const DB_PATH = rawDbPath
  ? path.resolve(rawDbPath.replace(/^file:/i, ''))
  : path.join(DATA_DIR, 'quizcraft.db');

const dbDir = path.dirname(DB_PATH);
if (!fs.existsSync(dbDir)) {
  fs.mkdirSync(dbDir, { recursive: true });
}

let dbInstance;
try {
  dbInstance = new DatabaseSync(DB_PATH);
} catch (err) {
  console.error('Failed to open SQLite database:', err.message);
  throw err;
}

export const db = dbInstance;

export function initDatabase() {
  db.exec(`
    PRAGMA journal_mode = WAL;
    PRAGMA foreign_keys = ON;

    CREATE TABLE IF NOT EXISTS users (
      id TEXT PRIMARY KEY,
      name TEXT NOT NULL,
      email TEXT NOT NULL UNIQUE,
      mobile TEXT NOT NULL UNIQUE,
      password_hash TEXT NOT NULL,
      email_verified INTEGER NOT NULL DEFAULT 0,
      mobile_verified INTEGER NOT NULL DEFAULT 0,
      preferences_json TEXT NOT NULL DEFAULT '{}',
      created_at TEXT NOT NULL,
      updated_at TEXT NOT NULL
    );

    CREATE TABLE IF NOT EXISTS otp_codes (
      id TEXT PRIMARY KEY,
      user_id TEXT,
      target TEXT NOT NULL,
      channel TEXT NOT NULL CHECK(channel IN ('email', 'mobile')),
      purpose TEXT NOT NULL CHECK(purpose IN ('signup_email', 'signup_mobile', 'reset_password', 'verify_email', 'verify_mobile')),
      code_hash TEXT NOT NULL,
      expires_at INTEGER NOT NULL,
      attempts INTEGER NOT NULL DEFAULT 0,
      used INTEGER NOT NULL DEFAULT 0,
      created_at TEXT NOT NULL
    );

    CREATE INDEX IF NOT EXISTS idx_otp_lookup ON otp_codes(target, channel, purpose, used);

    CREATE TABLE IF NOT EXISTS topics (
      id TEXT PRIMARY KEY,
      name TEXT NOT NULL,
      category TEXT NOT NULL,
      description TEXT NOT NULL,
      key_concepts_json TEXT NOT NULL,
      difficulty TEXT NOT NULL
    );

    CREATE TABLE IF NOT EXISTS questions (
      id TEXT PRIMARY KEY,
      topic_id TEXT NOT NULL,
      topic TEXT NOT NULL,
      title TEXT NOT NULL,
      question TEXT NOT NULL,
      code_snippet TEXT DEFAULT '',
      options_json TEXT NOT NULL,
      correct_answer_index INTEGER NOT NULL,
      explanation TEXT DEFAULT '',
      source TEXT NOT NULL,
      source_url TEXT DEFAULT '',
      difficulty TEXT NOT NULL,
      status TEXT NOT NULL DEFAULT 'Verified',
      created_at TEXT NOT NULL
    );

    CREATE INDEX IF NOT EXISTS idx_questions_topic ON questions(topic_id, difficulty, status);

    CREATE TABLE IF NOT EXISTS sources (
      id TEXT PRIMARY KEY,
      name TEXT NOT NULL,
      short_name TEXT NOT NULL,
      url TEXT NOT NULL,
      license TEXT NOT NULL,
      status TEXT NOT NULL,
      retrieved_count INTEGER NOT NULL DEFAULT 0,
      verified_count INTEGER NOT NULL DEFAULT 0,
      rejected_count INTEGER NOT NULL DEFAULT 0,
      last_sync TEXT NOT NULL,
      health TEXT NOT NULL DEFAULT 'Good'
    );

    CREATE TABLE IF NOT EXISTS ingestion_logs (
      id TEXT PRIMARY KEY,
      timestamp TEXT NOT NULL,
      source TEXT NOT NULL,
      status TEXT NOT NULL,
      retrieved INTEGER NOT NULL DEFAULT 0,
      imported INTEGER NOT NULL DEFAULT 0,
      duplicates INTEGER NOT NULL DEFAULT 0,
      errors INTEGER NOT NULL DEFAULT 0,
      review_pending INTEGER NOT NULL DEFAULT 0
    );

    CREATE TABLE IF NOT EXISTS quiz_attempts (
      id TEXT PRIMARY KEY,
      user_id TEXT NOT NULL,
      quiz_id TEXT NOT NULL,
      quiz_name TEXT NOT NULL,
      topic TEXT NOT NULL,
      topic_id TEXT NOT NULL,
      difficulty TEXT NOT NULL,
      mode TEXT NOT NULL,
      total_questions INTEGER NOT NULL,
      attempted_count INTEGER NOT NULL,
      correct_count INTEGER NOT NULL,
      incorrect_count INTEGER NOT NULL,
      unanswered_count INTEGER NOT NULL,
      accuracy INTEGER NOT NULL,
      score_percentage INTEGER NOT NULL,
      time_taken_seconds INTEGER NOT NULL,
      start_time TEXT NOT NULL,
      completed_time TEXT NOT NULL,
      date TEXT NOT NULL,
      status TEXT NOT NULL DEFAULT 'completed',
      detailed_review_json TEXT NOT NULL,
      FOREIGN KEY (user_id) REFERENCES users(id) ON DELETE CASCADE
    );

    CREATE INDEX IF NOT EXISTS idx_attempts_user_time ON quiz_attempts(user_id, completed_time DESC);

    CREATE TABLE IF NOT EXISTS sessions (
      id TEXT PRIMARY KEY,
      user_id TEXT NOT NULL,
      expires_at INTEGER NOT NULL,
      revoked INTEGER NOT NULL DEFAULT 0,
      created_at TEXT NOT NULL,
      FOREIGN KEY (user_id) REFERENCES users(id) ON DELETE CASCADE
    );

    CREATE INDEX IF NOT EXISTS idx_sessions_user ON sessions(user_id, revoked);

    CREATE TABLE IF NOT EXISTS notifications (
      id TEXT PRIMARY KEY,
      user_id TEXT NOT NULL,
      type TEXT NOT NULL DEFAULT 'info',
      title TEXT NOT NULL,
      message TEXT NOT NULL,
      is_read INTEGER NOT NULL DEFAULT 0,
      created_at TEXT NOT NULL,
      FOREIGN KEY (user_id) REFERENCES users(id) ON DELETE CASCADE
    );

    CREATE INDEX IF NOT EXISTS idx_notifications_user ON notifications(user_id, created_at DESC);

    CREATE TABLE IF NOT EXISTS active_quizzes (
      user_id TEXT PRIMARY KEY,
      quiz_json TEXT NOT NULL,
      updated_at TEXT NOT NULL,
      FOREIGN KEY (user_id) REFERENCES users(id) ON DELETE CASCADE
    );
  `);

  seedInitialContent();
}

function seedInitialContent() {
  const upsertTopic = db.prepare(`
    INSERT INTO topics (id, name, category, description, key_concepts_json, difficulty)
    VALUES (?, ?, ?, ?, ?, ?)
    ON CONFLICT(id) DO UPDATE SET
      name = excluded.name,
      category = excluded.category,
      description = excluded.description,
      key_concepts_json = excluded.key_concepts_json,
      difficulty = excluded.difficulty
  `);

  for (const t of INITIAL_TOPICS) {
    upsertTopic.run(
      t.id,
      t.name,
      t.category,
      t.description,
      JSON.stringify(t.keyConcepts || []),
      t.difficulty || 'Medium'
    );
  }

  // Insert seed questions if not already present (preserves user status edits/deletions if any, while adding new seed questions)
  const insertQuestion = db.prepare(`
    INSERT OR IGNORE INTO questions (
      id, topic_id, topic, title, question, code_snippet, options_json,
      correct_answer_index, explanation, source, source_url, difficulty, status, created_at
    ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
  `);

  for (const q of INITIAL_QUESTIONS) {
    insertQuestion.run(
      q.id,
      q.topicId,
      q.topic,
      q.title || q.topic,
      q.question,
      q.codeSnippet || '',
      JSON.stringify(q.options || []),
      Number(q.correctAnswerIndex || 0),
      q.explanation || '',
      q.source || 'Curated',
      q.sourceUrl || '',
      q.difficulty || 'Medium',
      q.status || 'Verified',
      q.createdAt || new Date().toISOString().split('T')[0]
    );
  }

  const upsertSource = db.prepare(`
    INSERT INTO sources (id, name, short_name, url, license, status, retrieved_count, verified_count, rejected_count, last_sync, health)
    VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
    ON CONFLICT(id) DO UPDATE SET
      name = excluded.name,
      short_name = excluded.short_name,
      url = excluded.url,
      license = excluded.license
  `);

  for (const s of INITIAL_SOURCES) {
    upsertSource.run(
      s.id,
      s.name,
      s.shortName || s.name.split(' ')[0],
      s.url,
      s.license,
      s.status || 'Connected',
      s.retrievedCount || 0,
      s.verifiedCount || 0,
      s.rejectedCount || 0,
      s.lastSync || '',
      s.health || 'Good'
    );
  }

  const insertLog = db.prepare(`
    INSERT OR IGNORE INTO ingestion_logs (id, timestamp, source, status, retrieved, imported, duplicates, errors, review_pending)
    VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?)
  `);

  for (const log of INITIAL_INGESTION_LOGS) {
    insertLog.run(
      log.id,
      log.timestamp,
      log.source,
      log.status,
      log.retrieved || 0,
      log.imported || 0,
      log.duplicates || 0,
      log.errors || 0,
      log.reviewPending || 0
    );
  }
}

export function normalizeEmail(email = '') {
  return String(email).trim().toLowerCase();
}

export function normalizeMobile(mobile = '') {
  const raw = String(mobile).trim();
  if (!raw) return '';
  const cleaned = raw.replace(/[^\d+]/g, '');

  // Handle +91XXXXXXXXXX
  if (cleaned.startsWith('+91')) {
    const rest = cleaned.slice(3).replace(/\D/g, '');
    return `+91${rest}`;
  }

  // Handle other explicit international E.164 numbers
  if (cleaned.startsWith('+')) {
    return `+${cleaned.slice(1).replace(/\D/g, '')}`;
  }

  const digits = cleaned.replace(/\D/g, '');
  const defaultCc = (process.env.DEFAULT_COUNTRY_CODE || '+91').trim();

  // Strip leading 0 on 11-digit local Indian number (09876543210)
  if (digits.length === 11 && digits.startsWith('0')) {
    return `${defaultCc}${digits.slice(1)}`;
  }

  // 12-digit 91XXXXXXXXXX
  if (digits.length === 12 && digits.startsWith('91')) {
    return `+91${digits.slice(2)}`;
  }

  // Standard 10-digit local number -> prepend default country code (+91)
  if (digits.length === 10) {
    return `${defaultCc}${digits}`;
  }

  return digits;
}

export function formatToLocalIndian10(mobile = '') {
  const norm = normalizeMobile(mobile);
  if (norm.startsWith('+91') && norm.length === 13) {
    return norm.slice(3);
  }
  return norm.replace(/^\+/, '');
}

export function isValidEmail(email = '') {
  return /^[^\s@]+@[^\s@]+\.[^\s@]{2,}$/.test(String(email).trim());
}

export function isValidMobile(mobile = '') {
  const normalized = normalizeMobile(mobile);
  if (normalized.startsWith('+91')) {
    return /^\+91[6-9]\d{9}$/.test(normalized);
  }
  return /^\+\d{10,15}$/.test(normalized);
}
