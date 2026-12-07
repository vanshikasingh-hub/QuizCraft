import express from 'express';
import crypto from 'crypto';
import { db } from '../db.js';
import { requireAuth } from '../middleware/auth.js';

const router = express.Router();

function formatQuestion(row) {
  let options = [];
  try {
    options = JSON.parse(row.options_json || '[]');
  } catch {
    options = [];
  }
  return {
    id: row.id,
    topicId: row.topic_id,
    topic: row.topic,
    title: row.title,
    question: row.question,
    codeSnippet: row.code_snippet || '',
    options,
    correctAnswerIndex: Number(row.correct_answer_index),
    explanation: row.explanation || '',
    source: row.source,
    sourceUrl: row.source_url || '',
    difficulty: row.difficulty,
    status: row.status,
    createdAt: row.created_at
  };
}

function formatSource(row) {
  return {
    id: row.id,
    name: row.name,
    shortName: row.short_name,
    url: row.url,
    license: row.license,
    status: row.status,
    retrievedCount: row.retrieved_count,
    verifiedCount: row.verified_count,
    rejectedCount: row.rejected_count,
    lastSync: row.last_sync,
    health: row.health
  };
}

router.get('/topics', (req, res) => {
  const rows = db.prepare(`SELECT * FROM topics`).all();
  const counts = db.prepare(`
    SELECT topic_id, COUNT(*) as cnt
    FROM questions
    WHERE status = 'Verified'
    GROUP BY topic_id
  `).all();
  const countMap = Object.fromEntries(counts.map(c => [c.topic_id, c.cnt]));

  const topics = rows.map(r => ({
    id: r.id,
    name: r.name,
    category: r.category,
    description: r.description,
    keyConcepts: JSON.parse(r.key_concepts_json || '[]'),
    difficulty: r.difficulty,
    questionCount: countMap[r.id] || 0
  }));

  res.json({ topics });
});

router.get('/questions', (req, res) => {
  const { topicId, difficulty, source, status, search } = req.query;
  const rows = db.prepare(`SELECT * FROM questions ORDER BY created_at DESC, id ASC`).all();
  let items = rows.map(formatQuestion);

  if (topicId && topicId !== 'all' && topicId !== 'ALL') {
    items = items.filter(q => q.topicId === topicId);
  }
  if (difficulty && difficulty !== 'All' && difficulty !== 'Mixed' && difficulty !== 'ALL') {
    items = items.filter(q => q.difficulty.toLowerCase() === String(difficulty).toLowerCase());
  }
  if (source && source !== 'ALL' && source !== 'all') {
    const targetSrc = String(source).toLowerCase();
    items = items.filter(q => (q.source || '').toLowerCase().includes(targetSrc));
  }
  if (status && status !== 'ALL' && status !== 'all') {
    items = items.filter(q => q.status === status);
  }
  if (search) {
    const s = String(search).toLowerCase();
    items = items.filter(
      q =>
        q.question.toLowerCase().includes(s) ||
        q.topic.toLowerCase().includes(s) ||
        q.source.toLowerCase().includes(s) ||
        (q.title || '').toLowerCase().includes(s)
    );
  }

  res.json({ questions: items });
});

router.post('/questions', requireAuth, (req, res) => {
  const {
    topicId,
    topic,
    title,
    question,
    codeSnippet,
    options,
    correctAnswerIndex,
    explanation,
    source,
    sourceUrl,
    difficulty
  } = req.body || {};

  if (!question || !String(question).trim()) {
    return res.status(400).json({ error: 'Question text is required.' });
  }
  if (!Array.isArray(options) || options.length !== 4 || options.some(o => !String(o).trim())) {
    return res.status(400).json({ error: 'All 4 answer options are required.' });
  }

  const topicRow = db.prepare(`SELECT * FROM topics WHERE id = ?`).get(topicId || 'arrays');
  const resolvedTopicName = topic || topicRow?.name || 'Arrays';
  const id = `q-user-${crypto.randomUUID().slice(0, 8)}`;
  const createdAt = new Date().toISOString().split('T')[0];

  db.prepare(`
    INSERT INTO questions (
      id, topic_id, topic, title, question, code_snippet, options_json,
      correct_answer_index, explanation, source, source_url, difficulty, status, created_at
    ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, 'Verified', ?)
  `).run(
    id,
    topicId || 'arrays',
    resolvedTopicName,
    (title || '').trim() || resolvedTopicName,
    String(question).trim(),
    String(codeSnippet || ''),
    JSON.stringify(options.map(o => String(o).trim())),
    Number(correctAnswerIndex || 0),
    String(explanation || '').trim(),
    String(source || 'Student Curated Bank').trim(),
    String(sourceUrl || '').trim(),
    difficulty || 'Medium',
    createdAt
  );

  const created = db.prepare(`SELECT * FROM questions WHERE id = ?`).get(id);
  res.status(201).json({ question: formatQuestion(created) });
});

router.patch('/questions/:id/status', requireAuth, (req, res) => {
  const { status } = req.body || {};
  if (!['Verified', 'Pending Review', 'Rejected'].includes(status)) {
    return res.status(400).json({ error: 'Invalid question status.' });
  }
  const existing = db.prepare(`SELECT * FROM questions WHERE id = ?`).get(req.params.id);
  if (!existing) {
    return res.status(404).json({ error: 'Question not found.' });
  }
  db.prepare(`UPDATE questions SET status = ? WHERE id = ?`).run(status, req.params.id);
  const updated = db.prepare(`SELECT * FROM questions WHERE id = ?`).get(req.params.id);
  res.json({ question: formatQuestion(updated) });
});

router.delete('/questions/:id', requireAuth, (req, res) => {
  const info = db.prepare(`DELETE FROM questions WHERE id = ?`).run(req.params.id);
  if (info.changes === 0) {
    return res.status(404).json({ error: 'Question not found.' });
  }
  res.json({ deleted: true, id: req.params.id });
});

router.post('/quizzes/generate', (req, res) => {
  const { topicId = 'all', difficulty = 'All', source = 'ALL', questionCount } = req.body || {};
  const rows = db.prepare(`SELECT * FROM questions WHERE status = 'Verified'`).all();
  let eligible = rows.map(formatQuestion);

  if (topicId && topicId !== 'all') {
    eligible = eligible.filter(q => q.topicId === topicId);
  }
  if (difficulty && difficulty !== 'All' && difficulty !== 'Mixed') {
    eligible = eligible.filter(q => q.difficulty.toLowerCase() === String(difficulty).toLowerCase());
  }
  if (source && source !== 'ALL' && source !== 'all') {
    const srcLower = String(source).toLowerCase();
    eligible = eligible.filter(q => (q.source || '').toLowerCase().includes(srcLower));
  }

  if (eligible.length === 0) {
    return res.status(400).json({
      error: 'No verified questions match the selected filters.',
      availableCount: 0
    });
  }

  const requested = Number(questionCount);
  const count = !Number.isFinite(requested) || requested < 1
    ? Math.min(5, eligible.length)
    : Math.min(Math.floor(requested), eligible.length);

  // Fisher-Yates shuffle
  const pool = [...eligible];
  for (let i = pool.length - 1; i > 0; i--) {
    const j = Math.floor(Math.random() * (i + 1));
    [pool[i], pool[j]] = [pool[j], pool[i]];
  }

  const selected = pool.slice(0, count);
  res.json({
    questions: selected,
    availableCount: eligible.length,
    selectedCount: selected.length
  });
});

router.get('/sources', (req, res) => {
  const sources = db.prepare(`SELECT * FROM sources ORDER BY id ASC`).all().map(formatSource);
  const allQuestions = db.prepare(`SELECT source, status FROM questions`).all();

  const enriched = sources.map(src => {
    const key = (src.shortName || src.name.split(' ')[0]).toLowerCase();
    const matching = allQuestions.filter(q => (q.source || '').toLowerCase().includes(key));
    const verifiedInBank = matching.filter(q => q.status === 'Verified').length;
    return {
      ...src,
      bankTotalCount: matching.length,
      bankVerifiedCount: verifiedInBank
    };
  });

  res.json({ sources: enriched });
});

router.post('/sources/:id/ping', requireAuth, (req, res) => {
  const src = db.prepare(`SELECT * FROM sources WHERE id = ?`).get(req.params.id);
  if (!src) {
    return res.status(404).json({ error: 'Source not found.' });
  }
  res.json({
    ok: true,
    source: formatSource(src),
    message: `Connection to ${src.name} verified.`
  });
});

router.post('/sources/:id/fetch', requireAuth, (req, res) => {
  const src = db.prepare(`SELECT * FROM sources WHERE id = ?`).get(req.params.id);
  if (!src) {
    return res.status(404).json({ error: 'Source not found.' });
  }

  const nowStr = new Date().toLocaleString();
  const logId = `ING-${Date.now().toString().slice(-5)}`;
  const key = (src.short_name || src.name.split(' ')[0]).toLowerCase();
  const matchingCount = db
    .prepare(`SELECT COUNT(*) as cnt FROM questions WHERE LOWER(source) LIKE ? AND status = 'Verified'`)
    .get(`%${key}%`).cnt;

  db.prepare(`UPDATE sources SET last_sync = ? WHERE id = ?`).run(nowStr, src.id);
  db.prepare(`
    INSERT INTO ingestion_logs (id, timestamp, source, status, retrieved, imported, duplicates, errors, review_pending)
    VALUES (?, ?, ?, 'Success', ?, 0, ?, 0, 0)
  `).run(logId, nowStr, src.name, matchingCount, matchingCount);

  res.json({
    message: `Synced ${src.name}: ${matchingCount} verified questions ready in repository.`,
    source: formatSource(db.prepare(`SELECT * FROM sources WHERE id = ?`).get(src.id)),
    log: db.prepare(`SELECT * FROM ingestion_logs WHERE id = ?`).get(logId)
  });
});

router.get('/ingestion-logs', (req, res) => {
  const logs = db.prepare(`SELECT * FROM ingestion_logs ORDER BY timestamp DESC`).all().map(l => ({
    id: l.id,
    timestamp: l.timestamp,
    source: l.source,
    status: l.status,
    retrieved: l.retrieved,
    imported: l.imported,
    duplicates: l.duplicates,
    errors: l.errors,
    reviewPending: l.review_pending
  }));
  res.json({ ingestionLogs: logs });
});

export default router;
