import assert from 'assert';
import {
  getEligibleQuestions,
  selectDistinctQuestions,
  evaluateQuizAttempt,
  calculateUserAnalytics,
  getUserStorageKey,
  deriveUserIdFromEmail
} from '../src/utils/scoring.js';
import { INITIAL_QUESTIONS, INITIAL_TOPICS } from '../src/data/initialData.js';

console.log('====================================================');
console.log('QUIZCRAFT COMPREHENSIVE BUG FIX VERIFICATION SUITE');
console.log('====================================================\n');

let passedTests = 0;
let totalTests = 0;

function runTest(name, fn) {
  totalTests++;
  try {
    fn();
    console.log(`[PASS] ${name}`);
    passedTests++;
  } catch (err) {
    console.error(`[FAIL] ${name}`);
    console.error(err);
  }
}

// -----------------------------------------------------------------------------
// TEST SUITE 1: Question Selection & Exact Count (BUG 2)
// -----------------------------------------------------------------------------
console.log('--- TEST SUITE 1: Question Selection & Count Enforcement ---');

runTest('Total verified questions in initial question bank is >= 50', () => {
  const verified = INITIAL_QUESTIONS.filter(q => q.status === 'Verified');
  assert(verified.length >= 50, `Expected at least 50 verified questions, found ${verified.length}`);
});

runTest('Filter questions by topic "arrays" returns only verified array questions', () => {
  const eligible = getEligibleQuestions(INITIAL_QUESTIONS, 'arrays', 'All');
  assert(eligible.length >= 6, `Expected at least 6 array questions, found ${eligible.length}`);
  eligible.forEach(q => {
    assert.strictEqual(q.topicId, 'arrays');
    assert.strictEqual(q.status, 'Verified');
  });
});

runTest('Select 5 questions returns exactly 5 distinct questions', () => {
  const eligible = getEligibleQuestions(INITIAL_QUESTIONS, 'arrays', 'All');
  const selected = selectDistinctQuestions(eligible, 5);
  assert(selected !== null, 'Selected should not be null');
  assert.strictEqual(selected.length, 5, `Expected 5 questions, got ${selected.length}`);

  const ids = new Set(selected.map(q => q.id));
  assert.strictEqual(ids.size, 5, 'Questions must be distinct without duplicates');
});

runTest('Select 10 questions from "all" topics returns exactly 10 distinct questions', () => {
  const eligible = getEligibleQuestions(INITIAL_QUESTIONS, 'all', 'All');
  const selected = selectDistinctQuestions(eligible, 10);
  assert(selected !== null, 'Selected should not be null');
  assert.strictEqual(selected.length, 10, `Expected 10 questions, got ${selected.length}`);

  const ids = new Set(selected.map(q => q.id));
  assert.strictEqual(ids.size, 10, 'All 10 questions must be distinct');
});

runTest('Select 20 questions from "all" topics returns exactly 20 distinct questions', () => {
  const eligible = getEligibleQuestions(INITIAL_QUESTIONS, 'all', 'All');
  const selected = selectDistinctQuestions(eligible, 20);
  assert(selected !== null, 'Selected should not be null');
  assert.strictEqual(selected.length, 20, `Expected 20 questions, got ${selected.length}`);

  const ids = new Set(selected.map(q => q.id));
  assert.strictEqual(ids.size, 20, 'All 20 questions must be distinct');
});

runTest('Requesting more questions than available returns null (prevents silent truncation)', () => {
  const tinyPool = INITIAL_QUESTIONS.slice(0, 3);
  const result = selectDistinctQuestions(tinyPool, 5);
  assert.strictEqual(result, null, 'Must return null when pool size < requested count');
});

runTest('Changing difficulty filter respects selected difficulty', () => {
  const easyQuestions = getEligibleQuestions(INITIAL_QUESTIONS, 'all', 'Easy');
  easyQuestions.forEach(q => {
    assert.strictEqual(q.difficulty.toLowerCase(), 'easy');
  });
  const hardQuestions = getEligibleQuestions(INITIAL_QUESTIONS, 'all', 'Hard');
  hardQuestions.forEach(q => {
    assert.strictEqual(q.difficulty.toLowerCase(), 'hard');
  });
});

// -----------------------------------------------------------------------------
// TEST SUITE 2: Accurate Scoring & Metrics (BUG 3 & BUG 4)
// -----------------------------------------------------------------------------
console.log('\n--- TEST SUITE 2: Quiz Evaluation, Accuracy vs Score Percentage ---');

runTest('Scoring formula: 5 questions with 3 correct, 1 wrong, 1 unanswered -> 75% accuracy, 60% score', () => {
  const mockQuiz = {
    id: 'quiz-test-1',
    topic: 'Arrays & Pointer Basics',
    topicId: 'arrays',
    difficulty: 'Medium',
    mode: 'Practice',
    questions: [
      { id: 'q1', topicId: 'arrays', correctAnswerIndex: 0, question: 'Q1', options: ['A','B','C','D'] },
      { id: 'q2', topicId: 'arrays', correctAnswerIndex: 1, question: 'Q2', options: ['A','B','C','D'] },
      { id: 'q3', topicId: 'arrays', correctAnswerIndex: 2, question: 'Q3', options: ['A','B','C','D'] },
      { id: 'q4', topicId: 'arrays', correctAnswerIndex: 3, question: 'Q4', options: ['A','B','C','D'] },
      { id: 'q5', topicId: 'arrays', correctAnswerIndex: 1, question: 'Q5', options: ['A','B','C','D'] }
    ]
  };

  // User submits:
  // q1: 0 (correct)
  // q2: 1 (correct)
  // q3: 2 (correct)
  // q4: 0 (incorrect: correct was 3)
  // q5: undefined (unanswered)
  const answers = {
    q1: 0,
    q2: 1,
    q3: 2,
    q4: 0
  };

  const attempt = evaluateQuizAttempt({
    quiz: mockQuiz,
    answers,
    timeTakenSeconds: 120,
    userId: 'user_test_123'
  });

  assert.strictEqual(attempt.totalQuestions, 5, 'Total questions should be 5');
  assert.strictEqual(attempt.correctCount, 3, 'Correct answers should be 3');
  assert.strictEqual(attempt.incorrectCount, 1, 'Incorrect answers should be 1');
  assert.strictEqual(attempt.unansweredCount, 1, 'Unanswered questions should be 1');
  assert.strictEqual(attempt.attemptedCount, 4, 'Attempted questions should be 4');
  assert.strictEqual(attempt.accuracy, 75, 'Accuracy should be 75% (3 / 4 * 100)');
  assert.strictEqual(attempt.scorePercentage, 60, 'Score percentage should be 60% (3 / 5 * 100)');
  assert.strictEqual(attempt.timeTakenSeconds, 120, 'Time taken should be 120 seconds');
  assert.strictEqual(attempt.detailedReview.length, 5, 'Detailed review should have 5 items');
  assert.strictEqual(attempt.detailedReview[4].isAnswered, false, 'Q5 must be marked unanswered');
  assert.strictEqual(attempt.detailedReview[3].isCorrect, false, 'Q4 must be marked incorrect');
  assert.strictEqual(attempt.detailedReview[0].isCorrect, true, 'Q1 must be marked correct');
});

runTest('Scoring handles zero attempted questions without NaN', () => {
  const mockQuiz = {
    id: 'quiz-test-zero',
    topic: 'Trees',
    topicId: 'trees',
    difficulty: 'Easy',
    mode: 'Timed Mock Test',
    questions: [
      { id: 't1', topicId: 'trees', correctAnswerIndex: 0, question: 'T1', options: ['A','B'] },
      { id: 't2', topicId: 'trees', correctAnswerIndex: 1, question: 'T2', options: ['A','B'] }
    ]
  };

  const attempt = evaluateQuizAttempt({
    quiz: mockQuiz,
    answers: {},
    timeTakenSeconds: 60,
    userId: 'user_zero'
  });

  assert.strictEqual(attempt.totalQuestions, 2);
  assert.strictEqual(attempt.correctCount, 0);
  assert.strictEqual(attempt.attemptedCount, 0);
  assert.strictEqual(attempt.unansweredCount, 2);
  assert.strictEqual(attempt.accuracy, 0, 'Accuracy with 0 attempted must be 0, not NaN');
  assert.strictEqual(attempt.scorePercentage, 0, 'Score percentage must be 0, not NaN');
  assert(!isNaN(attempt.accuracy), 'Accuracy must not be NaN');
  assert(!isNaN(attempt.scorePercentage), 'Score must not be NaN');
});

// -----------------------------------------------------------------------------
// TEST SUITE 3: Account Isolation & Empty Learning State (BUG 1)
// -----------------------------------------------------------------------------
console.log('\n--- TEST SUITE 3: Account Isolation & Empty Personal Data ---');

runTest('Derives stable, isolated storage keys for different users', () => {
  const user1Id = deriveUserIdFromEmail('richa.vishwakarma@example.com');
  const user2Id = deriveUserIdFromEmail('vanshika.singh@example.com');

  assert(user1Id !== user2Id, 'User IDs must be distinct');
  assert.strictEqual(user1Id, 'user_richa_vishwakarma_example_com');
  assert.strictEqual(user2Id, 'user_vanshika_singh_example_com');

  const key1 = getUserStorageKey(user1Id, 'attempts');
  const key2 = getUserStorageKey(user2Id, 'attempts');

  assert.strictEqual(key1, 'quizcraft:user:user_richa_vishwakarma_example_com:attempts');
  assert.strictEqual(key2, 'quizcraft:user:user_vanshika_singh_example_com:attempts');
  assert(key1 !== key2, 'Storage keys must be namespaced and isolated');
});

runTest('Brand new account with zero attempts returns genuine empty analytics without fabricated data', () => {
  const emptyAnalytics = calculateUserAnalytics([], INITIAL_TOPICS);

  assert.strictEqual(emptyAnalytics.completedQuizzes, 0, 'Completed quizzes must be 0');
  assert.strictEqual(emptyAnalytics.averageScore, null, 'Average score must be null (rendered as —), not fake percentage');
  assert.strictEqual(emptyAnalytics.overallAccuracy, null, 'Overall accuracy must be null');
  assert.strictEqual(emptyAnalytics.totalQuestionsAttempted, 0, 'Total questions attempted must be 0');
  assert.strictEqual(emptyAnalytics.totalPracticeTimeMinutes, 0, 'Total practice time must be 0');
  assert.strictEqual(emptyAnalytics.topicsCovered, 0, 'Topics covered must be 0');
  assert.strictEqual(emptyAnalytics.recentQuizzes.length, 0, 'Recent quizzes must be empty array');
  assert.strictEqual(emptyAnalytics.hasHistory, false, 'hasHistory must be false');

  emptyAnalytics.topicPerformance.forEach(topic => {
    assert.strictEqual(topic.hasData, false, `Topic ${topic.name} must have hasData: false`);
    assert.strictEqual(topic.accuracy, null, `Topic ${topic.name} accuracy must be null`);
  });
});

runTest('Simulated Multi-User Isolation: User A attempts do not bleed into User B', () => {
  const userAAttempts = [
    {
      id: 'att-1',
      userId: 'user_richa_vishwakarma_example_com',
      topic: 'Arrays & Pointer Basics',
      topicId: 'arrays',
      difficulty: 'Medium',
      mode: 'Practice',
      totalQuestions: 5,
      attemptedCount: 5,
      correctCount: 4,
      incorrectCount: 1,
      unansweredCount: 0,
      accuracy: 80,
      scorePercentage: 80,
      timeTakenSeconds: 180,
      status: 'completed',
      detailedReview: [
        { topicId: 'arrays', isAnswered: true, isCorrect: true },
        { topicId: 'arrays', isAnswered: true, isCorrect: true },
        { topicId: 'arrays', isAnswered: true, isCorrect: true },
        { topicId: 'arrays', isAnswered: true, isCorrect: true },
        { topicId: 'arrays', isAnswered: true, isCorrect: false }
      ]
    }
  ];

  const userBAttempts = []; // Brand new registered user

  const userAAnalytics = calculateUserAnalytics(userAAttempts, INITIAL_TOPICS);
  const userBAnalytics = calculateUserAnalytics(userBAttempts, INITIAL_TOPICS);

  // User A has 1 completed quiz with 80% score
  assert.strictEqual(userAAnalytics.completedQuizzes, 1);
  assert.strictEqual(userAAnalytics.averageScore, 80);
  assert.strictEqual(userAAnalytics.totalQuestionsAttempted, 5);
  assert.strictEqual(userAAnalytics.totalPracticeTimeMinutes, 3);
  assert.strictEqual(userAAnalytics.topicsCovered, 1);

  // User B MUST remain completely isolated with 0
  assert.strictEqual(userBAnalytics.completedQuizzes, 0);
  assert.strictEqual(userBAnalytics.averageScore, null);
  assert.strictEqual(userBAnalytics.totalQuestionsAttempted, 0);
  assert.strictEqual(userBAnalytics.totalPracticeTimeMinutes, 0);
  assert.strictEqual(userBAnalytics.topicsCovered, 0);
  assert.strictEqual(userBAnalytics.hasHistory, false);
});

console.log('\n====================================================');
console.log(`TOTAL TESTS: ${totalTests} | PASSED: ${passedTests} | FAILED: ${totalTests - passedTests}`);
console.log('====================================================');

if (passedTests === totalTests) {
  console.log('\nALL VERIFICATION TESTS PASSED SUCCESSFULLY! (100%)\n');
} else {
  process.exit(1);
}
