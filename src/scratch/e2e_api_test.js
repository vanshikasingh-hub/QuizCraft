import assert from 'assert';
import fs from 'fs';
import path from 'path';

const TEST_DB = path.resolve('scratch/test_quizcraft.db');
if (fs.existsSync(TEST_DB)) fs.unlinkSync(TEST_DB);
for (const ext of ['-wal', '-shm']) {
  if (fs.existsSync(TEST_DB + ext)) fs.unlinkSync(TEST_DB + ext);
}

process.env.QUIZCRAFT_DB_PATH = TEST_DB;
process.env.NODE_ENV = 'development';

const { createApp } = await import('../server/index.js');
const { db } = await import('../server/db.js');

const app = createApp();
const server = app.listen(0);
const port = server.address().port;
const BASE = `http://localhost:${port}/api`;

async function req(endpoint, options = {}) {
  const res = await fetch(`${BASE}${endpoint}`, {
    ...options,
    headers: {
      'Content-Type': 'application/json',
      ...(options.headers || {})
    }
  });
  const data = await res.json();
  return { status: res.status, data };
}

let passed = 0;
let total = 0;
async function test(name, fn) {
  total++;
  try {
    await fn();
    console.log(`[PASS] ${name}`);
    passed++;
  } catch (err) {
    console.error(`[FAIL] ${name}`);
    console.error(err);
  }
}

try {
  // 1. Mandatory fields & password validation on Signup
  await test('Signup rejects missing mandatory fields', async () => {
    const r = await req('/auth/signup', {
      method: 'POST',
      body: JSON.stringify({ name: 'Aarav', email: 'aarav@example.com' })
    });
    assert.strictEqual(r.status, 400);
  });

  let userId;
  let emailOtp;
  let mobileOtp;

  await test('Signup creates pending account and issues Email & Mobile OTPs', async () => {
    const r = await req('/auth/signup', {
      method: 'POST',
      body: JSON.stringify({
        name: 'Aarav Sharma',
        email: 'aarav.sharma@example.com',
        mobile: '9876543210',
        password: 'Password123',
        confirmPassword: 'Password123'
      })
    });
    assert.strictEqual(r.status, 201);
    userId = r.data.userId;
    emailOtp = r.data.otpDelivery?.email?.devOtp;
    mobileOtp = r.data.otpDelivery?.mobile?.devOtp;
    assert(userId, 'Expected userId');
    assert(/^\d{6}$/.test(emailOtp), 'Expected 6-digit email OTP');
    assert(/^\d{6}$/.test(mobileOtp), 'Expected 6-digit mobile OTP');
  });

  await test('Login blocked before OTP verification completes', async () => {
    const r = await req('/auth/login', {
      method: 'POST',
      body: JSON.stringify({
        identifier: 'aarav.sharma@example.com',
        password: 'Password123'
      })
    });
    assert.strictEqual(r.status, 403);
    assert.strictEqual(r.data.requiresVerification, true);
    // Re-capture latest OTPs issued on pending login attempt
    emailOtp = r.data.otpDelivery?.email?.devOtp || emailOtp;
    mobileOtp = r.data.otpDelivery?.mobile?.devOtp || mobileOtp;
  });

  let authToken;

  await test('Verify Email OTP then Mobile OTP completes verification and issues JWT', async () => {
    const r1 = await req('/auth/verify-otp', {
      method: 'POST',
      body: JSON.stringify({ userId, channel: 'email', code: emailOtp, purpose: 'signup_email' })
    });
    assert.strictEqual(r1.status, 200);
    assert.strictEqual(r1.data.emailVerified, true);
    assert.strictEqual(r1.data.fullyVerified, false);

    const r2 = await req('/auth/verify-otp', {
      method: 'POST',
      body: JSON.stringify({ userId, channel: 'mobile', code: mobileOtp, purpose: 'signup_mobile' })
    });
    assert.strictEqual(r2.status, 200);
    assert.strictEqual(r2.data.fullyVerified, true);
    assert(r2.data.token, 'JWT token must be returned');
    assert.strictEqual(r2.data.user.name, 'Aarav Sharma');
    authToken = r2.data.token;
  });

  await test('Incorrect password is strictly rejected on Login', async () => {
    const r = await req('/auth/login', {
      method: 'POST',
      body: JSON.stringify({
        identifier: 'aarav.sharma@example.com',
        password: 'WrongPassword999'
      })
    });
    assert.strictEqual(r.status, 401);
  });

  await test('Login with Email + correct password succeeds with actual name', async () => {
    const r = await req('/auth/login', {
      method: 'POST',
      body: JSON.stringify({
        identifier: 'aarav.sharma@example.com',
        password: 'Password123'
      })
    });
    assert.strictEqual(r.status, 200);
    assert.strictEqual(r.data.user.name, 'Aarav Sharma');
    assert(r.data.token);
  });

  await test('Login with Mobile Number + correct password succeeds', async () => {
    const r = await req('/auth/login', {
      method: 'POST',
      body: JSON.stringify({
        identifier: '9876543210',
        password: 'Password123'
      })
    });
    assert.strictEqual(r.status, 200);
    assert.strictEqual(r.data.user.email, 'aarav.sharma@example.com');
  });

  await test('Forgot Password & Reset Password via OTP works end-to-end', async () => {
    const reqOtp = await req('/auth/forgot-password', {
      method: 'POST',
      body: JSON.stringify({ identifier: '9876543210', channel: 'mobile' })
    });
    assert.strictEqual(reqOtp.status, 200);
    const resetOtp = reqOtp.data.devOtp;
    assert(/^\d{6}$/.test(resetOtp));

    const badReset = await req('/auth/reset-password', {
      method: 'POST',
      body: JSON.stringify({
        identifier: '9876543210',
        channel: 'mobile',
        code: '000000',
        newPassword: 'NewPassword456',
        confirmPassword: 'NewPassword456'
      })
    });
    assert.strictEqual(badReset.status, 400);

    const goodReset = await req('/auth/reset-password', {
      method: 'POST',
      body: JSON.stringify({
        identifier: '9876543210',
        channel: 'mobile',
        code: resetOtp,
        newPassword: 'NewPassword456',
        confirmPassword: 'NewPassword456'
      })
    });
    assert.strictEqual(goodReset.status, 200);

    const oldLogin = await req('/auth/login', {
      method: 'POST',
      body: JSON.stringify({ identifier: '9876543210', password: 'Password123' })
    });
    assert.strictEqual(oldLogin.status, 401);

    const newLogin = await req('/auth/login', {
      method: 'POST',
      body: JSON.stringify({ identifier: '9876543210', password: 'NewPassword456' })
    });
    assert.strictEqual(newLogin.status, 200);
    authToken = newLogin.data.token;
  });

  await test('NPTEL question bank returns verified NPTEL questions', async () => {
    const r = await req('/questions?source=NPTEL&status=Verified');
    assert.strictEqual(r.status, 200);
    assert(r.data.questions.length >= 25, `Expected >=25 NPTEL questions, got ${r.data.questions.length}`);
  });

  await test('Quiz generation allows < 5 questions (e.g. 2 or 3 questions)', async () => {
    const r2 = await req('/quizzes/generate', {
      method: 'POST',
      body: JSON.stringify({ topicId: 'arrays', difficulty: 'Hard', questionCount: 2 })
    });
    assert.strictEqual(r2.status, 200);
    assert.strictEqual(r2.data.selectedCount, 2);
    assert.strictEqual(r2.data.questions.length, 2);

    const r3 = await req('/quizzes/generate', {
      method: 'POST',
      body: JSON.stringify({ topicId: 'trees', difficulty: 'All', questionCount: 3 })
    });
    assert.strictEqual(r3.status, 200);
    assert.strictEqual(r3.data.selectedCount, 3);
  });

  await test('Quiz attempt submission persists and feeds 3 separate Performance endpoints', async () => {
    const gen = await req('/quizzes/generate', {
      method: 'POST',
      body: JSON.stringify({ topicId: 'arrays', difficulty: 'All', questionCount: 4 })
    });
    const qs = gen.data.questions;
    const answers = {
      [qs[0].id]: qs[0].correctAnswerIndex,
      [qs[1].id]: qs[1].correctAnswerIndex,
      [qs[2].id]: (qs[2].correctAnswerIndex + 1) % 4
      // qs[3] unanswered
    };

    const submit = await req('/attempts', {
      method: 'POST',
      headers: { Authorization: `Bearer ${authToken}` },
      body: JSON.stringify({
        quiz: {
          id: 'quiz-e2e-1',
          quizName: 'Arrays Practice (4Q)',
          topic: 'Arrays',
          topicId: 'arrays',
          difficulty: 'All',
          mode: 'Practice',
          questions: qs,
          startTime: Date.now() - 120000
        },
        answers,
        timeTakenSeconds: 120
      })
    });
    assert.strictEqual(submit.status, 201);
    assert.strictEqual(submit.data.attempt.correctCount, 2);
    assert.strictEqual(submit.data.attempt.incorrectCount, 1);
    assert.strictEqual(submit.data.attempt.unansweredCount, 1);

    const topicRes = await req('/analytics/topic-wise', {
      headers: { Authorization: `Bearer ${authToken}` }
    });
    assert.strictEqual(topicRes.status, 200);
    const arraysStat = topicRes.data.topicBreakdown.find(t => t.id === 'arrays');
    assert.strictEqual(arraysStat.attemptedCount, 3);
    assert.strictEqual(arraysStat.correctCount, 2);
    assert.strictEqual(arraysStat.incorrectCount, 1);
    assert.strictEqual(arraysStat.accuracy, 67);

    const timeRes = await req('/analytics/time-wise', {
      headers: { Authorization: `Bearer ${authToken}` }
    });
    assert.strictEqual(timeRes.status, 200);
    assert.strictEqual(timeRes.data.hasData, true);
    assert.strictEqual(timeRes.data.dailyTrends.length, 1);
    assert.strictEqual(timeRes.data.sessionTimeline.length, 1);

    const recentRes = await req('/analytics/recent-attempts', {
      headers: { Authorization: `Bearer ${authToken}` }
    });
    assert.strictEqual(recentRes.status, 200);
    assert.strictEqual(recentRes.data.attempts.length, 1);
    assert.strictEqual(recentRes.data.attempts[0].quizName, 'Arrays Practice (4Q)');
  });

  await test('Profile updates persist across re-login and do not lose quiz history', async () => {
    const upd = await req('/profile', {
      method: 'PUT',
      headers: { Authorization: `Bearer ${authToken}` },
      body: JSON.stringify({
        name: 'Aarav Kumar',
        email: 'aarav.kumar@example.com',
        mobile: '9876543211'
      })
    });
    assert.strictEqual(upd.status, 200);
    assert.strictEqual(upd.data.user.name, 'Aarav Kumar');

    // Simulate logout & fresh login with updated email
    const relogin = await req('/auth/login', {
      method: 'POST',
      body: JSON.stringify({
        identifier: 'aarav.kumar@example.com',
        password: 'NewPassword456'
      })
    });
    assert.strictEqual(relogin.status, 200);
    assert.strictEqual(relogin.data.user.name, 'Aarav Kumar');
    assert.strictEqual(relogin.data.user.mobile, '9876543211');

    const attemptsAfterRelogin = await req('/attempts', {
      headers: { Authorization: `Bearer ${relogin.data.token}` }
    });
    assert.strictEqual(attemptsAfterRelogin.status, 200);
    assert.strictEqual(attemptsAfterRelogin.data.attempts.length, 1);
    assert.strictEqual(attemptsAfterRelogin.data.attempts[0].topic, 'Arrays');
  });

  console.log(`\nE2E RESULTS: ${passed}/${total} PASSED`);
  if (passed !== total) process.exitCode = 1;
} finally {
  server.close();
  try {
    db.close();
  } catch {
    // ignore
  }
  if (fs.existsSync(TEST_DB)) fs.unlinkSync(TEST_DB);
  for (const ext of ['-wal', '-shm']) {
    if (fs.existsSync(TEST_DB + ext)) fs.unlinkSync(TEST_DB + ext);
  }
}
