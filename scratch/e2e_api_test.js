import assert from 'assert';
import fs from 'fs';
import path from 'path';

const TEST_DB = path.resolve('scratch/test_quizcraft.db');
if (fs.existsSync(TEST_DB)) fs.unlinkSync(TEST_DB);
for (const ext of ['-wal', '-shm']) {
  if (fs.existsSync(TEST_DB + ext)) fs.unlinkSync(TEST_DB + ext);
}

process.env.QUIZCRAFT_DB_PATH = TEST_DB;
process.env.NODE_ENV = 'test';

const { createApp } = await import('../server/index.js');
const { db } = await import('../server/db.js');
const { setTestOtpTransport } = await import('../server/otpService.js');

const sentOtps = [];
setTestOtpTransport(async ({ channel, to, code, purpose }) => {
  sentOtps.push({ channel, to, code, purpose });
});

function getLatestOtp(channel, to) {
  for (let i = sentOtps.length - 1; i >= 0; i--) {
    if (sentOtps[i].channel === channel && (!to || sentOtps[i].to === to)) {
      return sentOtps[i].code;
    }
  }
  return null;
}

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
  // 1. Test missing provider credentials does NOT fake success in non-test mode
  await test('Without configured SMTP/SMS credentials, server rejects with 503 (no fake OTP)', async () => {
    const prevEnv = process.env.NODE_ENV;
    process.env.NODE_ENV = 'development';
    const r = await req('/auth/signup', {
      method: 'POST',
      body: JSON.stringify({
        name: 'No Provider Test',
        email: 'noprov@example.com',
        mobile: '9876543219',
        password: 'Password123',
        confirmPassword: 'Password123'
      })
    });
    process.env.NODE_ENV = prevEnv;
    assert.strictEqual(r.status, 503);
    assert(r.data.error.includes('not configured'));
  });

  // 2. Reject invalid Indian phone number (starts with 1)
  await test('Rejects invalid Indian mobile number and missing mandatory fields', async () => {
    const missing = await req('/auth/signup', {
      method: 'POST',
      body: JSON.stringify({ name: 'Aarav', email: 'aarav@example.com' })
    });
    assert.strictEqual(missing.status, 400);

    const invalidPhone = await req('/auth/signup', {
      method: 'POST',
      body: JSON.stringify({
        name: 'Aarav Sharma',
        email: 'aarav.sharma@example.com',
        mobile: '1234567890',
        password: 'Password123',
        confirmPassword: 'Password123'
      })
    });
    assert.strictEqual(invalidPhone.status, 400);
  });

  let userId;

  await test('Signup sends OTPs via provider without exposing OTPs in HTTP JSON', async () => {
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
    assert.strictEqual(r.data.mobile, '+919876543210');
    assert.strictEqual(r.data.otpDelivery.email.sent, true);
    assert.strictEqual(r.data.otpDelivery.mobile.sent, true);
    // Ensure OTP code is NEVER leaked in response payload
    const jsonStr = JSON.stringify(r.data);
    const eCode = getLatestOtp('email', 'aarav.sharma@example.com');
    const mCode = getLatestOtp('mobile', '+919876543210');
    assert(/^\d{6}$/.test(eCode));
    assert(/^\d{6}$/.test(mCode));
    assert(!jsonStr.includes(eCode), 'Email OTP must never be returned in API response');
    assert(!jsonStr.includes(mCode), 'Mobile OTP must never be returned in API response');
    userId = r.data.userId;
  });

  await test('Incorrect, expired, and already-used OTPs are rejected cleanly', async () => {
    const eCode = getLatestOtp('email', 'aarav.sharma@example.com');

    // Incorrect OTP
    const bad = await req('/auth/verify-otp', {
      method: 'POST',
      body: JSON.stringify({ userId, channel: 'email', code: '000000', purpose: 'signup_email' })
    });
    assert.strictEqual(bad.status, 400);
    assert(bad.data.error.includes('Incorrect'));

    // Simulate expired OTP (5-minute TTL exceeded)
    db.prepare(`UPDATE otp_codes SET expires_at = ? WHERE target = ? AND channel = 'email' AND used = 0`)
      .run(Date.now() - 1000, 'aarav.sharma@example.com');
    const expired = await req('/auth/verify-otp', {
      method: 'POST',
      body: JSON.stringify({ userId, channel: 'email', code: eCode, purpose: 'signup_email' })
    });
    assert.strictEqual(expired.status, 400);
    assert(expired.data.error.includes('expired'));
  });

  await test('Update pending contact updates email and issues a new OTP', async () => {
    const upd = await req('/auth/update-pending-contact', {
      method: 'POST',
      body: JSON.stringify({
        userId,
        channel: 'email',
        value: 'aarav.corrected@example.com'
      })
    });
    assert.strictEqual(upd.status, 200);
    assert.strictEqual(upd.data.email, 'aarav.corrected@example.com');
    assert(/^\d{6}$/.test(getLatestOtp('email', 'aarav.corrected@example.com')));
  });

  await test('60s resend cooldown is enforced on backend', async () => {
    const r = await req('/auth/send-otp', {
      method: 'POST',
      body: JSON.stringify({ userId, channel: 'email', purpose: 'signup_email' })
    });
    assert.strictEqual(r.status, 429);
    assert(r.data.retryAfterSeconds > 0);
  });

  let authToken;

  await test('Verifying both Email and Mobile OTPs activates account and rejects OTP reuse', async () => {
    const eCode = getLatestOtp('email', 'aarav.corrected@example.com');
    const mCode = getLatestOtp('mobile', '+919876543210');

    const v1 = await req('/auth/verify-otp', {
      method: 'POST',
      body: JSON.stringify({ userId, channel: 'email', code: eCode, purpose: 'signup_email' })
    });
    assert.strictEqual(v1.status, 200);
    assert.strictEqual(v1.data.emailVerified, true);
    assert.strictEqual(v1.data.fullyVerified, false);

    // Reuse attempt on already-used email OTP must fail
    const reuse = await req('/auth/verify-otp', {
      method: 'POST',
      body: JSON.stringify({ userId, channel: 'email', code: eCode, purpose: 'signup_email' })
    });
    assert.strictEqual(reuse.status, 400);

    const v2 = await req('/auth/verify-otp', {
      method: 'POST',
      body: JSON.stringify({ userId, channel: 'mobile', code: mCode, purpose: 'signup_mobile' })
    });
    assert.strictEqual(v2.status, 200);
    assert.strictEqual(v2.data.fullyVerified, true);
    assert(v2.data.token);
    authToken = v2.data.token;
  });

  await test('Login accepts Email, 10-digit Indian mobile, or +91 format and rejects wrong password', async () => {
    const bad = await req('/auth/login', {
      method: 'POST',
      body: JSON.stringify({ identifier: '9876543210', password: 'WrongPassword1' })
    });
    assert.strictEqual(bad.status, 401);

    for (const id of ['aarav.corrected@example.com', '9876543210', '+919876543210', '09876543210']) {
      const ok = await req('/auth/login', {
        method: 'POST',
        body: JSON.stringify({ identifier: id, password: 'Password123' })
      });
      assert.strictEqual(ok.status, 200, `Expected login to succeed for ${id}`);
      assert.strictEqual(ok.data.user.name, 'Aarav Sharma');
      authToken = ok.data.token;
    }
  });

  await test('Forgot Password & Reset Password via OTP revokes prior sessions', async () => {
    const reqOtp = await req('/auth/forgot-password', {
      method: 'POST',
      body: JSON.stringify({ identifier: '9876543210', channel: 'mobile' })
    });
    assert.strictEqual(reqOtp.status, 200);
    const resetOtp = getLatestOtp('mobile', '+919876543210');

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

    const oldSession = await req('/auth/me', { headers: { Authorization: `Bearer ${authToken}` } });
    assert.strictEqual(oldSession.status, 401);

    const relogin = await req('/auth/login', {
      method: 'POST',
      body: JSON.stringify({ identifier: '9876543210', password: 'NewPassword456' })
    });
    assert.strictEqual(relogin.status, 200);
    authToken = relogin.data.token;
  });

  await test('Health check reports DB and config status without leaking secrets', async () => {
    const h = await req('/health');
    assert.strictEqual(h.status, 200);
    assert.strictEqual(h.data.database, 'connected');
    assert.strictEqual('emailConfigured' in h.data, true);
    assert.strictEqual('smsConfigured' in h.data, true);
    assert.strictEqual(JSON.stringify(h.data).includes('Password'), false);
  });

  await test('CORS allows production Render origin and OPTIONS preflight, rejects unknown origin cleanly', async () => {
    // 1. OPTIONS preflight from https://quizcraft-p4dp.onrender.com
    const pre = await fetch(`${BASE}/auth/login`, {
      method: 'OPTIONS',
      headers: {
        Origin: 'https://quizcraft-p4dp.onrender.com',
        'Access-Control-Request-Method': 'POST',
        'Access-Control-Request-Headers': 'Content-Type, Authorization'
      }
    });
    assert.strictEqual(pre.status, 204);
    assert.strictEqual(pre.headers.get('access-control-allow-origin'), 'https://quizcraft-p4dp.onrender.com');
    assert.strictEqual(pre.headers.get('access-control-allow-credentials'), 'true');

    // 2. Actual GET request from https://quizcraft-p4dp.onrender.com
    const allowed = await fetch(`${BASE}/topics`, {
      headers: { Origin: 'https://quizcraft-p4dp.onrender.com' }
    });
    assert.strictEqual(allowed.status, 200);
    assert.strictEqual(allowed.headers.get('access-control-allow-origin'), 'https://quizcraft-p4dp.onrender.com');

    // 3. Disallowed external origin in production mode returns 403 JSON without stack trace
    const prevEnv = process.env.NODE_ENV;
    process.env.NODE_ENV = 'production';
    const blocked = await fetch(`${BASE}/topics`, {
      headers: { Origin: 'https://unauthorized-site.example.com' }
    });
    process.env.NODE_ENV = prevEnv;
    assert.strictEqual(blocked.status, 403);
    const blockedBody = await blocked.json();
    assert.strictEqual(blockedBody.error, 'Origin not allowed by CORS policy.');
  });

  await test('NPTEL question bank, <5 quiz generation, and 3 independent analytics endpoints work', async () => {
    const nptel = await req('/questions?source=NPTEL&status=Verified');
    assert.strictEqual(nptel.status, 200);
    assert(nptel.data.questions.length >= 25);

    const gen = await req('/quizzes/generate', {
      method: 'POST',
      body: JSON.stringify({ topicId: 'arrays', difficulty: 'All', questionCount: 3 })
    });
    assert.strictEqual(gen.status, 200);
    assert.strictEqual(gen.data.selectedCount, 3);

    const qs = gen.data.questions;
    const submit = await req('/attempts', {
      method: 'POST',
      headers: { Authorization: `Bearer ${authToken}` },
      body: JSON.stringify({
        quiz: {
          id: 'quiz-e2e-1',
          quizName: 'Arrays Quick 3Q',
          topic: 'Arrays',
          topicId: 'arrays',
          difficulty: 'All',
          mode: 'Practice',
          questions: qs,
          startTime: Date.now() - 90000
        },
        answers: {
          [qs[0].id]: qs[0].correctAnswerIndex,
          [qs[1].id]: (qs[1].correctAnswerIndex + 1) % 4
        },
        timeTakenSeconds: 90
      })
    });
    assert.strictEqual(submit.status, 201);

    const topicRes = await req('/analytics/topic-wise', { headers: { Authorization: `Bearer ${authToken}` } });
    const timeRes = await req('/analytics/time-wise', { headers: { Authorization: `Bearer ${authToken}` } });
    const recentRes = await req('/analytics/recent-attempts', { headers: { Authorization: `Bearer ${authToken}` } });
    assert.strictEqual(topicRes.data.topicBreakdown.find(t => t.id === 'arrays').attemptedCount, 2);
    assert.strictEqual(timeRes.data.dailyTrends.length, 1);
    assert.strictEqual(timeRes.data.weeklyTrends.length, 1);
    assert.strictEqual(timeRes.data.monthlyTrends.length, 1);
    assert.strictEqual(recentRes.data.attempts.length, 1);
  });

  await test('Logout revokes session and profile + history persist on re-login', async () => {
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

    const out = await req('/auth/logout', {
      method: 'POST',
      headers: { Authorization: `Bearer ${authToken}` }
    });
    assert.strictEqual(out.status, 200);

    const reuse = await req('/auth/me', { headers: { Authorization: `Bearer ${authToken}` } });
    assert.strictEqual(reuse.status, 401);

    const relogin = await req('/auth/login', {
      method: 'POST',
      body: JSON.stringify({ identifier: '9876543211', password: 'NewPassword456' })
    });
    assert.strictEqual(relogin.status, 200);
    assert.strictEqual(relogin.data.user.name, 'Aarav Kumar');
    const attempts = await req('/attempts', { headers: { Authorization: `Bearer ${relogin.data.token}` } });
    assert.strictEqual(attempts.data.attempts.length, 1);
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
