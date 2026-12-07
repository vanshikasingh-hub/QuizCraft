/**
 * QuizCraft Scoring & Analytics Utility
 * Single source of truth for quiz evaluation, question filtering, and personal analytics.
 */

/**
 * Filter eligible verified questions for a quiz configuration.
 *
 * @param {Array} questions - Full question bank
 * @param {string} topicId - Selected topic id ('all' for all topics)
 * @param {string} difficulty - Selected difficulty ('All', 'Mixed', 'Easy', 'Medium', 'Hard')
 * @returns {Array} Distinct, eligible verified questions
 */
export const getEligibleQuestions = (questions = [], topicId = 'all', difficulty = 'All', source = 'ALL') => {
  if (!Array.isArray(questions)) return [];

  const seenIds = new Set();
  const eligible = [];

  for (const q of questions) {
    // Only verified questions can appear in student quizzes
    if (!q || q.status !== 'Verified') continue;

    // Deduplication check
    if (seenIds.has(q.id)) continue;

    // Topic matching ('all' matches any topic)
    if (topicId && topicId !== 'all' && q.topicId !== topicId) continue;

    // Source matching ('ALL' matches any source)
    if (source && source !== 'ALL' && source !== 'all') {
      if (!(q.source || '').toLowerCase().includes(String(source).toLowerCase())) continue;
    }

    // Difficulty matching ('All' or 'Mixed' matches any difficulty)
    if (
      difficulty &&
      difficulty !== 'All' &&
      difficulty !== 'Mixed' &&
      q.difficulty &&
      q.difficulty.toLowerCase() !== difficulty.toLowerCase()
    ) {
      continue;
    }

    seenIds.add(q.id);
    eligible.push(q);
  }

  return eligible;
};

/**
 * Select exactly N distinct questions from eligible pool using Fisher-Yates shuffle.
 *
 * @param {Array} eligibleQuestions
 * @param {number} requestedCount
 * @returns {Array} Exactly requestedCount questions, or null if insufficient
 */
export const selectDistinctQuestions = (eligibleQuestions = [], requestedCount = 5) => {
  if (!Array.isArray(eligibleQuestions)) return [];
  if (eligibleQuestions.length < requestedCount) {
    return null; // Insufficient questions available
  }

  // Deep clone array to avoid mutating original
  const pool = [...eligibleQuestions];

  // Fisher-Yates Shuffle
  for (let i = pool.length - 1; i > 0; i--) {
    const j = Math.floor(Math.random() * (i + 1));
    [pool[i], pool[j]] = [pool[j], pool[i]];
  }

  // Pick exactly requestedCount questions
  const selected = pool.slice(0, requestedCount);

  // Validate that all IDs in selected set are distinct
  const uniqueIds = new Set(selected.map(q => q.id));
  if (uniqueIds.size !== requestedCount) {
    // Fallback deduplication if any duplicates existed
    const distinctList = [];
    const idSet = new Set();
    for (const q of pool) {
      if (!idSet.has(q.id)) {
        idSet.add(q.id);
        distinctList.push(q);
        if (distinctList.length === requestedCount) break;
      }
    }
    return distinctList.length === requestedCount ? distinctList : null;
  }

  return selected;
};

/**
 * Evaluate a submitted quiz attempt.
 *
 * @param {Object} params
 * @param {Object} params.quiz - Active quiz snapshot
 * @param {Object} params.answers - Map of { [questionId]: selectedOptionIndex }
 * @param {number} params.timeTakenSeconds - Time spent in seconds
 * @param {string} params.userId - Authenticated user stable ID
 * @returns {Object} Complete, immutable attempt record
 */
export const evaluateQuizAttempt = ({ quiz, answers = {}, timeTakenSeconds = 0, userId }) => {
  if (!quiz || !Array.isArray(quiz.questions) || quiz.questions.length === 0) {
    throw new Error('Cannot evaluate quiz without questions snapshot.');
  }

  let correctCount = 0;
  let incorrectCount = 0;
  let unansweredCount = 0;

  // Question-by-question review snapshot
  const detailedReview = quiz.questions.map((q) => {
    const selectedAnswer = answers[q.id];
    const isAnswered = selectedAnswer !== undefined && selectedAnswer !== null;
    const isCorrect = isAnswered && Number(selectedAnswer) === Number(q.correctAnswerIndex);

    if (isAnswered) {
      if (isCorrect) {
        correctCount++;
      } else {
        incorrectCount++;
      }
    } else {
      unansweredCount++;
    }

    return {
      id: q.id,
      topicId: q.topicId,
      topic: q.topic,
      difficulty: q.difficulty || 'Medium',
      question: q.question,
      codeSnippet: q.codeSnippet || '',
      options: [...(q.options || [])],
      correctAnswerIndex: q.correctAnswerIndex,
      userAnswerIndex: isAnswered ? selectedAnswer : null,
      isAnswered,
      isCorrect,
      explanation: q.explanation || 'No explanation provided by source.',
      source: q.source || 'Curated',
      sourceUrl: q.sourceUrl || '#'
    };
  });

  const totalQuestions = quiz.questions.length;
  const attemptedCount = correctCount + incorrectCount;

  // Accuracy = correct / attempted * 100 (handles 0 attempted with 0)
  const accuracy = attemptedCount > 0 ? Math.round((correctCount / attemptedCount) * 100) : 0;

  // Score percentage = correct / total * 100 (equal weight questions)
  const scorePercentage = totalQuestions > 0 ? Math.round((correctCount / totalQuestions) * 100) : 0;

  const nowIso = new Date().toISOString();

  return {
    id: `att-${Date.now()}-${Math.random().toString(36).substring(2, 7)}`,
    quizId: quiz.id,
    userId: userId || 'anonymous',
    topic: quiz.topic,
    topicId: quiz.topicId,
    difficulty: quiz.difficulty,
    mode: quiz.mode,
    totalQuestions,
    attemptedCount,
    correctCount,
    incorrectCount,
    unansweredCount,
    accuracy,
    scorePercentage,
    score: scorePercentage, // Alias for backward compatibility
    timeTakenSeconds: Math.max(1, Math.round(timeTakenSeconds)),
    startTime: quiz.startTime || nowIso,
    completedTime: nowIso,
    date: nowIso.split('T')[0],
    status: 'completed',
    detailedReview
  };
};

/**
 * Calculate consolidated personal analytics from a user's completed attempts.
 *
 * @param {Array} attempts - Array of completed attempt records for this user
 * @param {Array} topics - Supported topics list
 * @returns {Object} Comprehensive analytics metrics
 */
export const calculateUserAnalytics = (attempts = [], topics = []) => {
  if (!Array.isArray(attempts) || attempts.length === 0) {
    return {
      completedQuizzes: 0,
      totalQuestionsAttempted: 0,
      totalQuestionsAssigned: 0,
      totalCorrectAnswers: 0,
      totalIncorrectAnswers: 0,
      totalUnanswered: 0,
      averageScore: null,
      overallAccuracy: null,
      totalPracticeTimeMinutes: 0,
      topicsCovered: 0,
      topicPerformance: (topics || []).map(t => ({
        id: t.id,
        name: t.name,
        accuracy: null,
        attemptedCount: 0,
        correctCount: 0,
        hasData: false
      })),
      recentQuizzes: [],
      hasHistory: false
    };
  }

  // Only consider valid completed attempts
  const validAttempts = attempts.filter(a => a && a.status === 'completed');

  if (validAttempts.length === 0) {
    return {
      completedQuizzes: 0,
      totalQuestionsAttempted: 0,
      totalQuestionsAssigned: 0,
      totalCorrectAnswers: 0,
      totalIncorrectAnswers: 0,
      totalUnanswered: 0,
      averageScore: null,
      overallAccuracy: null,
      totalPracticeTimeMinutes: 0,
      topicsCovered: 0,
      topicPerformance: (topics || []).map(t => ({
        id: t.id,
        name: t.name,
        accuracy: null,
        attemptedCount: 0,
        correctCount: 0,
        hasData: false
      })),
      recentQuizzes: [],
      hasHistory: false
    };
  }

  const completedQuizzes = validAttempts.length;

  let totalQuestionsAttempted = 0;
  let totalQuestionsAssigned = 0;
  let totalCorrectAnswers = 0;
  let totalIncorrectAnswers = 0;
  let totalUnanswered = 0;
  let totalTimeSeconds = 0;

  // Track per-topic performance
  const topicStats = {};

  for (const att of validAttempts) {
    totalQuestionsAttempted += att.attemptedCount || 0;
    totalQuestionsAssigned += att.totalQuestions || 0;
    totalCorrectAnswers += att.correctCount || 0;
    totalIncorrectAnswers += att.incorrectCount || 0;
    totalUnanswered += att.unansweredCount || 0;
    totalTimeSeconds += att.timeTakenSeconds || 0;

    // Tally topic stats from detailed review
    if (Array.isArray(att.detailedReview)) {
      for (const q of att.detailedReview) {
        const tId = q.topicId || att.topicId || 'other';
        if (!topicStats[tId]) {
          topicStats[tId] = { correct: 0, incorrect: 0, unanswered: 0, attempted: 0, total: 0 };
        }
        topicStats[tId].total++;
        if (q.isAnswered) {
          topicStats[tId].attempted++;
          if (q.isCorrect) {
            topicStats[tId].correct++;
          } else {
            topicStats[tId].incorrect++;
          }
        } else {
          topicStats[tId].unanswered++;
        }
      }
    }
  }

  const averageScore = Math.round(
    validAttempts.reduce((sum, a) => sum + (a.scorePercentage || 0), 0) / completedQuizzes
  );

  const overallAccuracy =
    totalQuestionsAttempted > 0
      ? Math.round((totalCorrectAnswers / totalQuestionsAttempted) * 100)
      : null;

  const totalPracticeTimeMinutes = Math.round(totalTimeSeconds / 60);

  // Distinct topics covered where at least one question was attempted
  const topicsCovered = Object.keys(topicStats).filter(
    tId => topicStats[tId] && topicStats[tId].attempted > 0
  ).length;

  // Map topic performance aligned with syllabus topics
  const topicPerformance = (topics || []).map(t => {
    const stats = topicStats[t.id];
    if (stats && stats.attempted > 0) {
      const accuracy = Math.round((stats.correct / stats.attempted) * 100);
      return {
        id: t.id,
        name: t.name,
        category: t.category || 'Data Structures',
        accuracy,
        totalQuestions: stats.total,
        attemptedCount: stats.attempted,
        correctCount: stats.correct,
        incorrectCount: stats.incorrect,
        unansweredCount: stats.unanswered,
        hasData: true
      };
    }
    return {
      id: t.id,
      name: t.name,
      category: t.category || 'Data Structures',
      accuracy: null,
      totalQuestions: 0,
      attemptedCount: 0,
      correctCount: 0,
      incorrectCount: 0,
      unansweredCount: 0,
      hasData: false
    };
  });

  // Recent quizzes sorted newest first
  const recentQuizzes = [...validAttempts].sort(
    (a, b) => new Date(b.completedTime || b.date) - new Date(a.completedTime || a.date)
  );

  return {
    completedQuizzes,
    totalQuestionsAttempted,
    totalQuestionsAssigned,
    totalCorrectAnswers,
    totalIncorrectAnswers,
    totalUnanswered,
    averageScore,
    overallAccuracy,
    totalPracticeTimeMinutes,
    topicsCovered,
    topicPerformance,
    recentQuizzes,
    hasHistory: true
  };
};

/**
 * Generate a consistent, isolated storage key for a user.
 */
export const getUserStorageKey = (userId, suffix) => {
  const cleanId = (userId || 'demo_user').trim().toLowerCase().replace(/[^a-z0-9_]/g, '_');
  return `quizcraft:user:${cleanId}:${suffix}`;
};

/**
 * Derive a stable user ID from email.
 */
export const deriveUserIdFromEmail = (email) => {
  if (!email || typeof email !== 'string') return 'user_demo';
  return 'user_' + email.trim().toLowerCase().replace(/[^a-z0-9]/g, '_');
};
