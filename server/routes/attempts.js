import express from 'express';
import crypto from 'crypto';
import { db } from '../db.js';
import { requireAuth } from '../middleware/auth.js';
import { evaluateQuizAttempt } from '../../src/utils/scoring.js';
import { createNotification } from '../notificationService.js';

const router = express.Router();

function formatAttemptRow(row) {
  let detailedReview = [];
  try {
    detailedReview = JSON.parse(row.detailed_review_json || '[]');
  } catch {
    detailedReview = [];
  }
  return {
    id: row.id,
    quizId: row.quiz_id,
    quizName: row.quiz_name,
    userId: row.user_id,
    topic: row.topic,
    topicId: row.topic_id,
    difficulty: row.difficulty,
    mode: row.mode,
    totalQuestions: row.total_questions,
    attemptedCount: row.attempted_count,
    correctCount: row.correct_count,
    incorrectCount: row.incorrect_count,
    unansweredCount: row.unanswered_count,
    accuracy: row.accuracy,
    scorePercentage: row.score_percentage,
    score: row.score_percentage,
    timeTakenSeconds: row.time_taken_seconds,
    startTime: row.start_time,
    completedTime: row.completed_time,
    date: row.date,
    status: row.status,
    detailedReview
  };
}

function getIsoWeekKey(isoString) {
  const d = new Date(isoString);
  const utc = new Date(Date.UTC(d.getUTCFullYear(), d.getUTCMonth(), d.getUTCDate()));
  const day = utc.getUTCDay() || 7; // Mon=1 .. Sun=7
  utc.setUTCDate(utc.getUTCDate() - day + 1); // Monday of that week
  const startStr = utc.toISOString().split('T')[0];
  const end = new Date(utc);
  end.setUTCDate(end.getUTCDate() + 6);
  const label = `${utc.toLocaleDateString('en-US', { month: 'short', day: 'numeric', timeZone: 'UTC' })} – ${end.toLocaleDateString('en-US', { month: 'short', day: 'numeric', timeZone: 'UTC' })}`;
  return { key: startStr, label };
}

function getMonthKey(isoString) {
  const d = new Date(isoString);
  const y = d.getUTCFullYear();
  const m = String(d.getUTCMonth() + 1).padStart(2, '0');
  const label = d.toLocaleDateString('en-US', { month: 'short', year: 'numeric', timeZone: 'UTC' });
  return { key: `${y}-${m}`, label };
}

function aggregateByPeriod(rows, keyFn) {
  const buckets = {};
  for (const r of rows) {
    const { key, label } = keyFn(r.completed_time || `${r.date}T00:00:00.000Z`);
    if (!buckets[key]) {
      buckets[key] = {
        periodKey: key,
        label,
        attemptsCount: 0,
        scoreSum: 0,
        attemptedQuestions: 0,
        correctQuestions: 0,
        totalQuestions: 0,
        timeSeconds: 0
      };
    }
    const b = buckets[key];
    b.attemptsCount += 1;
    b.scoreSum += r.score_percentage || 0;
    b.attemptedQuestions += r.attempted_count || 0;
    b.correctQuestions += r.correct_count || 0;
    b.totalQuestions += r.total_questions || 0;
    b.timeSeconds += r.time_taken_seconds || 0;
  }

  return Object.values(buckets)
    .sort((a, b) => a.periodKey.localeCompare(b.periodKey))
    .map(b => ({
      periodKey: b.periodKey,
      date: b.periodKey,
      label: b.label,
      attemptsCount: b.attemptsCount,
      averageScore: Math.round(b.scoreSum / b.attemptsCount),
      accuracy: b.attemptedQuestions > 0
        ? Math.round((b.correctQuestions / b.attemptedQuestions) * 100)
        : 0,
      totalQuestions: b.totalQuestions,
      correctQuestions: b.correctQuestions,
      totalTimeMinutes: Math.max(1, Math.round(b.timeSeconds / 60))
    }));
}

// Active Quiz DB Persistence (prevents loss of answers across refresh/navigation)
router.get('/active-quiz', requireAuth, (req, res) => {
  const row = db.prepare(`SELECT quiz_json FROM active_quizzes WHERE user_id = ?`).get(req.user.id);
  if (!row) {
    return res.json({ activeQuiz: null });
  }
  try {
    return res.json({ activeQuiz: JSON.parse(row.quiz_json) });
  } catch {
    return res.json({ activeQuiz: null });
  }
});

router.put('/active-quiz', requireAuth, (req, res) => {
  const { activeQuiz } = req.body || {};
  if (!activeQuiz || !Array.isArray(activeQuiz.questions)) {
    return res.status(400).json({ error: 'Invalid active quiz payload.' });
  }
  const now = new Date().toISOString();
  db.prepare(`
    INSERT INTO active_quizzes (user_id, quiz_json, updated_at)
    VALUES (?, ?, ?)
    ON CONFLICT(user_id) DO UPDATE SET
      quiz_json = excluded.quiz_json,
      updated_at = excluded.updated_at
  `).run(req.user.id, JSON.stringify(activeQuiz), now);

  res.json({ ok: true });
});

router.delete('/active-quiz', requireAuth, (req, res) => {
  db.prepare(`DELETE FROM active_quizzes WHERE user_id = ?`).run(req.user.id);
  res.json({ ok: true });
});

router.get('/attempts', requireAuth, (req, res) => {
  const rows = db
    .prepare(`SELECT * FROM quiz_attempts WHERE user_id = ? ORDER BY completed_time DESC`)
    .all(req.user.id);
  res.json({ attempts: rows.map(formatAttemptRow) });
});

router.post('/attempts', requireAuth, (req, res) => {
  try {
    const { quiz, answers, timeTakenSeconds } = req.body || {};
    if (!quiz || !Array.isArray(quiz.questions) || quiz.questions.length === 0) {
      return res.status(400).json({ error: 'Invalid quiz payload.' });
    }

    const evaluated = evaluateQuizAttempt({
      quiz,
      answers: answers || {},
      timeTakenSeconds: Number(timeTakenSeconds || 1),
      userId: req.user.id
    });

    const id = `att_${crypto.randomUUID()}`;
    const quizName = quiz.quizName || `${quiz.topic} (${quiz.mode})`;

    db.prepare(`
      INSERT INTO quiz_attempts (
        id, user_id, quiz_id, quiz_name, topic, topic_id, difficulty, mode,
        total_questions, attempted_count, correct_count, incorrect_count,
        unanswered_count, accuracy, score_percentage, time_taken_seconds,
        start_time, completed_time, date, status, detailed_review_json
      ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
    `).run(
      id,
      req.user.id,
      evaluated.quizId || `quiz-${Date.now()}`,
      quizName,
      evaluated.topic,
      evaluated.topicId,
      evaluated.difficulty || 'All',
      evaluated.mode || 'Practice',
      evaluated.totalQuestions,
      evaluated.attemptedCount,
      evaluated.correctCount,
      evaluated.incorrectCount,
      evaluated.unansweredCount,
      evaluated.accuracy,
      evaluated.scorePercentage,
      evaluated.timeTakenSeconds,
      String(evaluated.startTime),
      evaluated.completedTime,
      evaluated.date,
      'completed',
      JSON.stringify(evaluated.detailedReview)
    );

    // Clear active quiz snapshot once submitted
    db.prepare(`DELETE FROM active_quizzes WHERE user_id = ?`).run(req.user.id);

    // Record genuine user activity notification
    createNotification({
      userId: req.user.id,
      type: evaluated.scorePercentage >= 70 ? 'success' : 'info',
      title: `Completed: ${quizName}`,
      message: `Score ${evaluated.scorePercentage}% (${evaluated.correctCount}/${evaluated.totalQuestions}) • Accuracy ${evaluated.accuracy}%`
    });

    const savedRow = db.prepare(`SELECT * FROM quiz_attempts WHERE id = ?`).get(id);
    return res.status(201).json({ attempt: formatAttemptRow(savedRow) });
  } catch (err) {
    console.error('Save attempt error:', err);
    return res.status(500).json({ error: 'Failed to save quiz attempt.' });
  }
});

// 1. Topic-wise Performance Endpoint (Independent query & topic calculations)
router.get('/analytics/topic-wise', requireAuth, (req, res) => {
  const topics = db.prepare(`SELECT id, name, category FROM topics`).all();
  const attemptRows = db
    .prepare(`SELECT topic_id, detailed_review_json FROM quiz_attempts WHERE user_id = ? AND status = 'completed'`)
    .all(req.user.id);

  const statsMap = {};
  for (const t of topics) {
    statsMap[t.id] = {
      id: t.id,
      name: t.name,
      category: t.category,
      totalQuestions: 0,
      attemptedCount: 0,
      correctCount: 0,
      incorrectCount: 0,
      unansweredCount: 0,
      accuracy: null,
      hasData: false
    };
  }

  for (const row of attemptRows) {
    let review = [];
    try {
      review = JSON.parse(row.detailed_review_json || '[]');
    } catch {
      review = [];
    }
    for (const q of review) {
      const tId = q.topicId || row.topic_id || 'arrays';
      if (!statsMap[tId]) {
        statsMap[tId] = {
          id: tId,
          name: q.topic || tId,
          category: 'Data Structures',
          totalQuestions: 0,
          attemptedCount: 0,
          correctCount: 0,
          incorrectCount: 0,
          unansweredCount: 0,
          accuracy: null,
          hasData: false
        };
      }
      const entry = statsMap[tId];
      entry.totalQuestions += 1;
      if (q.isAnswered) {
        entry.attemptedCount += 1;
        if (q.isCorrect) {
          entry.correctCount += 1;
        } else {
          entry.incorrectCount += 1;
        }
      } else {
        entry.unansweredCount += 1;
      }
    }
  }

  const topicBreakdown = Object.values(statsMap).map(entry => {
    const hasData = entry.attemptedCount > 0;
    return {
      ...entry,
      accuracy: hasData ? Math.round((entry.correctCount / entry.attemptedCount) * 100) : null,
      hasData
    };
  });

  const activeTopics = topicBreakdown.filter(t => t.hasData);
  const strongestTopic = activeTopics.length
    ? [...activeTopics].sort((a, b) => b.accuracy - a.accuracy)[0]
    : null;
  const weakestTopic = activeTopics.length
    ? [...activeTopics].sort((a, b) => a.accuracy - b.accuracy)[0]
    : null;

  res.json({
    hasData: activeTopics.length > 0,
    topicsCovered: activeTopics.length,
    topicBreakdown,
    strongestTopic,
    weakestTopic
  });
});

// 2. Time-wise Performance Endpoint (Daily, Weekly, Monthly aggregations from actual timestamps)
router.get('/analytics/time-wise', requireAuth, (req, res) => {
  const rows = db
    .prepare(`
      SELECT id, quiz_name, topic, date, completed_time, score_percentage, accuracy,
             total_questions, attempted_count, correct_count, time_taken_seconds
      FROM quiz_attempts
      WHERE user_id = ? AND status = 'completed'
      ORDER BY completed_time ASC
    `)
    .all(req.user.id);

  if (rows.length === 0) {
    return res.json({
      hasData: false,
      totalSessions: 0,
      totalPracticeTimeMinutes: 0,
      avgTimePerQuizSeconds: 0,
      avgSecondsPerQuestion: 0,
      scoreTrendDelta: 0,
      dailyTrends: [],
      weeklyTrends: [],
      monthlyTrends: [],
      sessionTimeline: []
    });
  }

  let totalSeconds = 0;
  let totalQuestionsAll = 0;

  const sessionTimeline = rows.map((r, index) => {
    totalSeconds += r.time_taken_seconds || 0;
    totalQuestionsAll += r.total_questions || 0;

    return {
      sessionNumber: index + 1,
      id: r.id,
      date: r.date,
      completedTime: r.completed_time,
      label: new Date(r.completed_time).toLocaleDateString(undefined, { month: 'short', day: 'numeric' }),
      scorePercentage: r.score_percentage,
      accuracy: r.accuracy,
      timeTakenSeconds: r.time_taken_seconds
    };
  });

  const dailyTrends = aggregateByPeriod(rows, (iso) => {
    const dateKey = String(iso).split('T')[0];
    return { key: dateKey, label: dateKey };
  });
  const weeklyTrends = aggregateByPeriod(rows, getIsoWeekKey);
  const monthlyTrends = aggregateByPeriod(rows, getMonthKey);

  const scoreTrendDelta =
    rows.length >= 2
      ? rows[rows.length - 1].score_percentage - rows[0].score_percentage
      : 0;

  res.json({
    hasData: true,
    totalSessions: rows.length,
    totalPracticeTimeMinutes: Math.round(totalSeconds / 60),
    avgTimePerQuizSeconds: Math.round(totalSeconds / rows.length),
    avgSecondsPerQuestion: totalQuestionsAll > 0 ? Math.round(totalSeconds / totalQuestionsAll) : 0,
    scoreTrendDelta,
    dailyTrends,
    weeklyTrends,
    monthlyTrends,
    sessionTimeline
  });
});

// 3. Recent Attempts Endpoint (Independent chronological query newest first)
router.get('/analytics/recent-attempts', requireAuth, (req, res) => {
  const limit = Math.min(Number(req.query.limit || 50), 100);
  const rows = db
    .prepare(`
      SELECT *
      FROM quiz_attempts
      WHERE user_id = ? AND status = 'completed'
      ORDER BY completed_time DESC
      LIMIT ?
    `)
    .all(req.user.id, limit);

  res.json({
    hasData: rows.length > 0,
    totalCount: rows.length,
    attempts: rows.map(formatAttemptRow)
  });
});

export default router;
