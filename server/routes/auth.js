import express from 'express';
import crypto from 'crypto';
import bcrypt from 'bcryptjs';
import {
  db,
  normalizeEmail,
  normalizeMobile,
  isValidEmail,
  isValidMobile
} from '../db.js';
import { issueOtp, verifyOtpRecord } from '../otpService.js';
import {
  requireAuth,
  sanitizeUser,
  createAuthSession,
  revokeSession,
  revokeAllUserSessions
} from '../middleware/auth.js';
import {
  loginRateLimiter,
  otpSendRateLimiter,
  otpVerifyRateLimiter
} from '../middleware/rateLimit.js';
import { createNotification } from '../notificationService.js';

const router = express.Router();

function validatePasswordStrength(password = '') {
  if (typeof password !== 'string' || password.length < 8) {
    return 'Password must be at least 8 characters long.';
  }
  if (!/[A-Za-z]/.test(password) || !/\d/.test(password)) {
    return 'Password must contain at least one letter and one number.';
  }
  return null;
}

function findUserByIdentifier(identifier = '') {
  const raw = String(identifier).trim();
  if (!raw) return null;

  if (raw.includes('@')) {
    return db.prepare(`SELECT * FROM users WHERE email = ?`).get(normalizeEmail(raw));
  }

  const normMobile = normalizeMobile(raw);
  return db.prepare(`SELECT * FROM users WHERE mobile = ?`).get(normMobile);
}

function maskEmail(email = '') {
  return email.replace(/(.{2})(.*)(@.*)/, (_, a, b, c) => `${a}${'*'.repeat(Math.min(4, Math.max(1, b.length)))}${c}`);
}

function maskMobile(mobile = '') {
  const digits = String(mobile);
  if (digits.length <= 4) return digits;
  return `${digits.slice(0, 3)}******${digits.slice(-4)}`;
}

async function tryIssueChannelOtp({ userId, target, channel, purpose, enforceCooldown }) {
  try {
    const info = await issueOtp({ userId, target, channel, purpose, enforceCooldown });
    return {
      sent: true,
      channel: info.deliveryChannel,
      cooldownSeconds: info.cooldownSeconds,
      expiresAt: info.expiresAt
    };
  } catch (err) {
    return {
      sent: false,
      statusCode: err.statusCode || 502,
      error: err.message || `Failed to send ${channel} OTP.`
    };
  }
}

router.post('/signup', otpSendRateLimiter, async (req, res) => {
  try {
    const { name, email, mobile, password, confirmPassword } = req.body || {};

    const cleanName = String(name || '').trim();
    const cleanEmail = normalizeEmail(email || '');
    const cleanMobile = normalizeMobile(mobile || '');

    if (!cleanName || !cleanEmail || !cleanMobile || !password || !confirmPassword) {
      return res.status(400).json({ error: 'All mandatory fields (*) are required.' });
    }

    if (cleanName.length < 2) {
      return res.status(400).json({ error: 'Full name must be at least 2 characters.' });
    }

    if (!isValidEmail(cleanEmail)) {
      return res.status(400).json({ error: 'Please enter a valid email address.' });
    }

    if (!isValidMobile(cleanMobile)) {
      return res.status(400).json({
        error: 'Please enter a valid 10-digit Indian mobile number (with or without +91) or valid international E.164 number.'
      });
    }

    const pwdError = validatePasswordStrength(password);
    if (pwdError) {
      return res.status(400).json({ error: pwdError });
    }

    if (password !== confirmPassword) {
      return res.status(400).json({ error: 'Password and Confirm Password do not match.' });
    }

    const existingEmail = db.prepare(`SELECT * FROM users WHERE email = ?`).get(cleanEmail);
    const existingMobile = db.prepare(`SELECT * FROM users WHERE mobile = ?`).get(cleanMobile);

    if (existingEmail && (existingEmail.email_verified || existingEmail.mobile_verified)) {
      return res.status(409).json({ error: 'An account with this email address already exists.' });
    }
    if (existingMobile && (existingMobile.email_verified || existingMobile.mobile_verified)) {
      return res.status(409).json({ error: 'An account with this mobile number already exists.' });
    }
    if (existingEmail && existingMobile && existingEmail.id !== existingMobile.id) {
      return res.status(409).json({ error: 'Email or mobile number is already registered to another pending account.' });
    }

    const passwordHash = bcrypt.hashSync(password, 10);
    const now = new Date().toISOString();
    let userId;

    const pendingUser = existingEmail || existingMobile;
    if (pendingUser) {
      userId = pendingUser.id;
      db.prepare(`
        UPDATE users
        SET name = ?, email = ?, mobile = ?, password_hash = ?, email_verified = 0, mobile_verified = 0, updated_at = ?
        WHERE id = ?
      `).run(cleanName, cleanEmail, cleanMobile, passwordHash, now, userId);
    } else {
      userId = `usr_${crypto.randomUUID()}`;
      const defaultPrefs = JSON.stringify({
        defaultDifficulty: 'Medium',
        defaultQuizMode: 'Practice',
        autoSubmitOnTimeout: true,
        instantAnswerFeedback: true
      });
      db.prepare(`
        INSERT INTO users (id, name, email, mobile, password_hash, email_verified, mobile_verified, preferences_json, created_at, updated_at)
        VALUES (?, ?, ?, ?, ?, 0, 0, ?, ?, ?)
      `).run(userId, cleanName, cleanEmail, cleanMobile, passwordHash, defaultPrefs, now, now);
    }

    const [emailResult, mobileResult] = await Promise.all([
      tryIssueChannelOtp({
        userId,
        target: cleanEmail,
        channel: 'email',
        purpose: 'signup_email',
        enforceCooldown: false
      }),
      tryIssueChannelOtp({
        userId,
        target: cleanMobile,
        channel: 'mobile',
        purpose: 'signup_mobile',
        enforceCooldown: false
      })
    ]);

    if (!emailResult.sent && !mobileResult.sent) {
      const status = emailResult.statusCode === 503 || mobileResult.statusCode === 503 ? 503 : 502;
      return res.status(status).json({
        error: `Account created, but OTP delivery failed. Email: ${emailResult.error} | Mobile: ${mobileResult.error}`,
        userId,
        email: cleanEmail,
        mobile: cleanMobile,
        maskedEmail: maskEmail(cleanEmail),
        maskedMobile: maskMobile(cleanMobile),
        otpDelivery: { email: emailResult, mobile: mobileResult }
      });
    }

    return res.status(201).json({
      message:
        emailResult.sent && mobileResult.sent
          ? 'Verification codes sent to your email address and mobile number (valid for 5 minutes).'
          : 'Account created. Check delivery status below for each verification channel.',
      userId,
      email: cleanEmail,
      mobile: cleanMobile,
      maskedEmail: maskEmail(cleanEmail),
      maskedMobile: maskMobile(cleanMobile),
      emailVerified: false,
      mobileVerified: false,
      otpDelivery: {
        email: emailResult,
        mobile: mobileResult
      }
    });
  } catch (err) {
    console.error('Signup error:', err);
    return res.status(err.statusCode || 500).json({ error: err.message || 'Failed to create account.' });
  }
});

router.post('/update-pending-contact', otpSendRateLimiter, async (req, res) => {
  try {
    const { userId, channel, value } = req.body || {};
    if (!userId || !['email', 'mobile'].includes(channel) || !value) {
      return res.status(400).json({ error: 'User ID, channel, and new contact value are required.' });
    }

    const userRow = db.prepare(`SELECT * FROM users WHERE id = ?`).get(userId);
    if (!userRow) {
      return res.status(404).json({ error: 'Account not found.' });
    }
    if (userRow.email_verified && userRow.mobile_verified) {
      return res.status(400).json({ error: 'Account is already verified. Update contact details in Settings.' });
    }

    const now = new Date().toISOString();
    if (channel === 'email') {
      const cleanEmail = normalizeEmail(value);
      if (!isValidEmail(cleanEmail)) {
        return res.status(400).json({ error: 'Please enter a valid email address.' });
      }
      const conflict = db.prepare(`SELECT id FROM users WHERE email = ? AND id != ?`).get(cleanEmail, userId);
      if (conflict) {
        return res.status(409).json({ error: 'This email address is already registered to another account.' });
      }
      db.prepare(`UPDATE users SET email = ?, email_verified = 0, updated_at = ? WHERE id = ?`).run(cleanEmail, now, userId);
      const delivery = await issueOtp({
        userId,
        target: cleanEmail,
        channel: 'email',
        purpose: 'signup_email',
        enforceCooldown: false
      });
      return res.json({
        message: `Email updated to ${cleanEmail} and new OTP sent.`,
        email: cleanEmail,
        maskedEmail: maskEmail(cleanEmail),
        emailVerified: false,
        deliveryChannel: delivery.deliveryChannel,
        cooldownSeconds: delivery.cooldownSeconds
      });
    }

    const cleanMobile = normalizeMobile(value);
    if (!isValidMobile(cleanMobile)) {
      return res.status(400).json({ error: 'Please enter a valid 10-digit Indian mobile number (with or without +91).' });
    }
    const conflict = db.prepare(`SELECT id FROM users WHERE mobile = ? AND id != ?`).get(cleanMobile, userId);
    if (conflict) {
      return res.status(409).json({ error: 'This mobile number is already registered to another account.' });
    }
    db.prepare(`UPDATE users SET mobile = ?, mobile_verified = 0, updated_at = ? WHERE id = ?`).run(cleanMobile, now, userId);
    const delivery = await issueOtp({
      userId,
      target: cleanMobile,
      channel: 'mobile',
      purpose: 'signup_mobile',
      enforceCooldown: false
    });
    return res.json({
      message: `Mobile updated to ${cleanMobile} and new OTP sent.`,
      mobile: cleanMobile,
      maskedMobile: maskMobile(cleanMobile),
      mobileVerified: false,
      deliveryChannel: delivery.deliveryChannel,
      cooldownSeconds: delivery.cooldownSeconds
    });
  } catch (err) {
    console.error('Update pending contact error:', err);
    return res.status(err.statusCode || 500).json({ error: err.message || 'Failed to update contact details.' });
  }
});

router.post('/send-otp', otpSendRateLimiter, async (req, res) => {
  try {
    const { userId, identifier, channel, purpose } = req.body || {};
    if (!channel || !['email', 'mobile'].includes(channel)) {
      return res.status(400).json({ error: 'Valid verification channel (email or mobile) is required.' });
    }

    let userRow = null;
    if (userId) {
      userRow = db.prepare(`SELECT * FROM users WHERE id = ?`).get(userId);
    } else if (identifier) {
      userRow = findUserByIdentifier(identifier);
    }

    if (!userRow) {
      return res.status(404).json({ error: 'User account not found.' });
    }

    const target = channel === 'email' ? userRow.email : userRow.mobile;
    const resolvedPurpose =
      purpose ||
      (channel === 'email' ? 'signup_email' : 'signup_mobile');

    const info = await issueOtp({
      userId: userRow.id,
      target,
      channel,
      purpose: resolvedPurpose,
      enforceCooldown: true
    });

    return res.json({
      message: `Verification code sent to ${channel === 'email' ? maskEmail(target) : maskMobile(target)} (expires in 5 minutes).`,
      deliveryChannel: info.deliveryChannel,
      cooldownSeconds: info.cooldownSeconds
    });
  } catch (err) {
    console.error('Send OTP error:', err);
    return res.status(err.statusCode || 500).json({
      error: err.message || 'Failed to send verification code.',
      ...(err.retryAfterSeconds ? { retryAfterSeconds: err.retryAfterSeconds } : {})
    });
  }
});

router.post('/verify-otp', otpVerifyRateLimiter, (req, res) => {
  try {
    const { userId, identifier, channel, code, purpose } = req.body || {};

    if (!channel || !['email', 'mobile'].includes(channel)) {
      return res.status(400).json({ error: 'Invalid verification channel.' });
    }

    let userRow = null;
    if (userId) {
      userRow = db.prepare(`SELECT * FROM users WHERE id = ?`).get(userId);
    } else if (identifier) {
      userRow = findUserByIdentifier(identifier);
    }

    if (!userRow) {
      return res.status(404).json({ error: 'Account not found.' });
    }

    const target = channel === 'email' ? userRow.email : userRow.mobile;
    const resolvedPurpose = purpose || (channel === 'email' ? 'signup_email' : 'signup_mobile');

    const result = verifyOtpRecord({
      target,
      channel,
      purpose: resolvedPurpose,
      code
    });

    if (!result.valid) {
      return res.status(400).json({ error: result.error });
    }

    const now = new Date().toISOString();
    if (channel === 'email') {
      db.prepare(`UPDATE users SET email_verified = 1, updated_at = ? WHERE id = ?`).run(now, userRow.id);
    } else {
      db.prepare(`UPDATE users SET mobile_verified = 1, updated_at = ? WHERE id = ?`).run(now, userRow.id);
    }

    const updatedUser = db.prepare(`SELECT * FROM users WHERE id = ?`).get(userRow.id);
    const fullyVerified = Boolean(updatedUser.email_verified && updatedUser.mobile_verified);

    if (fullyVerified) {
      const { token } = createAuthSession(updatedUser.id);
      createNotification({
        userId: updatedUser.id,
        type: 'success',
        title: 'Account Verified',
        message: 'Your email address and mobile number have been verified.'
      });
      return res.json({
        verified: true,
        fullyVerified: true,
        emailVerified: true,
        mobileVerified: true,
        token,
        user: sanitizeUser(updatedUser),
        message: 'Verification complete! Welcome to QuizCraft.'
      });
    }

    return res.json({
      verified: true,
      fullyVerified: false,
      emailVerified: Boolean(updatedUser.email_verified),
      mobileVerified: Boolean(updatedUser.mobile_verified),
      message: `${channel === 'email' ? 'Email' : 'Mobile number'} verified! Please verify your ${channel === 'email' ? 'mobile number' : 'email address'} to continue.`
    });
  } catch (err) {
    console.error('Verify OTP error:', err);
    return res.status(500).json({ error: 'Failed to verify OTP code.' });
  }
});

router.post('/login', loginRateLimiter, async (req, res) => {
  try {
    const { identifier, password } = req.body || {};

    const cleanIdentifier = String(identifier || '').trim();
    if (!cleanIdentifier || !password) {
      return res.status(400).json({ error: 'Email or mobile number and password are required.' });
    }

    const userRow = findUserByIdentifier(cleanIdentifier);
    if (!userRow) {
      return res.status(401).json({ error: 'No account found with that email address or mobile number.' });
    }

    const passwordMatches = bcrypt.compareSync(String(password), userRow.password_hash);
    if (!passwordMatches) {
      return res.status(401).json({ error: 'Incorrect password. Please check your password and try again.' });
    }

    if (!userRow.email_verified || !userRow.mobile_verified) {
      const otpDelivery = {};
      if (!userRow.email_verified) {
        otpDelivery.email = await tryIssueChannelOtp({
          userId: userRow.id,
          target: userRow.email,
          channel: 'email',
          purpose: 'signup_email',
          enforceCooldown: false
        });
      }
      if (!userRow.mobile_verified) {
        otpDelivery.mobile = await tryIssueChannelOtp({
          userId: userRow.id,
          target: userRow.mobile,
          channel: 'mobile',
          purpose: 'signup_mobile',
          enforceCooldown: false
        });
      }

      return res.status(403).json({
        error: 'Please complete email and mobile verification before logging in.',
        requiresVerification: true,
        userId: userRow.id,
        email: userRow.email,
        mobile: userRow.mobile,
        maskedEmail: maskEmail(userRow.email),
        maskedMobile: maskMobile(userRow.mobile),
        emailVerified: Boolean(userRow.email_verified),
        mobileVerified: Boolean(userRow.mobile_verified),
        otpDelivery
      });
    }

    const { token } = createAuthSession(userRow.id);
    return res.json({
      token,
      user: sanitizeUser(userRow)
    });
  } catch (err) {
    console.error('Login error:', err);
    return res.status(err.statusCode || 500).json({ error: err.message || 'Login failed. Please try again.' });
  }
});

router.post('/logout', requireAuth, (req, res) => {
  revokeSession(req.sessionId);
  return res.json({ ok: true, message: 'Logged out successfully.' });
});

router.post('/forgot-password', otpSendRateLimiter, async (req, res) => {
  try {
    const { identifier, channel } = req.body || {};
    const cleanIdentifier = String(identifier || '').trim();
    if (!cleanIdentifier) {
      return res.status(400).json({ error: 'Please enter your registered email address or mobile number.' });
    }

    const userRow = findUserByIdentifier(cleanIdentifier);
    if (!userRow) {
      return res.status(404).json({ error: 'No account found with that email address or mobile number.' });
    }

    const resolvedChannel =
      channel === 'mobile' || (!cleanIdentifier.includes('@') && channel !== 'email')
        ? 'mobile'
        : 'email';
    const target = resolvedChannel === 'email' ? userRow.email : userRow.mobile;

    const info = await issueOtp({
      userId: userRow.id,
      target,
      channel: resolvedChannel,
      purpose: 'reset_password',
      enforceCooldown: true
    });

    return res.json({
      message: `Password reset OTP sent to your registered ${resolvedChannel === 'email' ? 'email address' : 'mobile number'} (expires in 5 minutes).`,
      channel: resolvedChannel,
      maskedTarget: resolvedChannel === 'email' ? maskEmail(userRow.email) : maskMobile(userRow.mobile),
      deliveryChannel: info.deliveryChannel,
      cooldownSeconds: info.cooldownSeconds
    });
  } catch (err) {
    console.error('Forgot password error:', err);
    return res.status(err.statusCode || 500).json({
      error: err.message || 'Failed to send password reset code.',
      ...(err.retryAfterSeconds ? { retryAfterSeconds: err.retryAfterSeconds } : {})
    });
  }
});

router.post('/reset-password', otpVerifyRateLimiter, (req, res) => {
  try {
    const { identifier, channel, code, newPassword, confirmPassword } = req.body || {};
    const cleanIdentifier = String(identifier || '').trim();

    if (!cleanIdentifier || !code || !newPassword || !confirmPassword) {
      return res.status(400).json({ error: 'All mandatory fields (*) are required.' });
    }

    const userRow = findUserByIdentifier(cleanIdentifier);
    if (!userRow) {
      return res.status(404).json({ error: 'Account not found.' });
    }

    const pwdErr = validatePasswordStrength(newPassword);
    if (pwdErr) {
      return res.status(400).json({ error: pwdErr });
    }

    if (newPassword !== confirmPassword) {
      return res.status(400).json({ error: 'New Password and Confirm Password do not match.' });
    }

    const resolvedChannel =
      channel === 'mobile' || (!cleanIdentifier.includes('@') && channel !== 'email')
        ? 'mobile'
        : 'email';
    const target = resolvedChannel === 'email' ? userRow.email : userRow.mobile;

    const otpResult = verifyOtpRecord({
      target,
      channel: resolvedChannel,
      purpose: 'reset_password',
      code
    });

    if (!otpResult.valid) {
      return res.status(400).json({ error: otpResult.error });
    }

    const passwordHash = bcrypt.hashSync(newPassword, 10);
    const now = new Date().toISOString();

    db.prepare(`
      UPDATE users SET password_hash = ?, updated_at = ? WHERE id = ?
    `).run(passwordHash, now, userRow.id);

    revokeAllUserSessions(userRow.id);

    createNotification({
      userId: userRow.id,
      type: 'info',
      title: 'Password Reset',
      message: 'Your account password was changed successfully.'
    });

    return res.json({
      message: 'Password reset successfully! You can now log in with your new password.'
    });
  } catch (err) {
    console.error('Reset password error:', err);
    return res.status(500).json({ error: 'Failed to reset password.' });
  }
});

router.get('/me', requireAuth, (req, res) => {
  return res.json({ user: req.user });
});

export default router;
