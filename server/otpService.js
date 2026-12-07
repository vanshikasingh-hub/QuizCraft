import crypto from 'crypto';
import nodemailer from 'nodemailer';
import { db, formatToLocalIndian10 } from './db.js';

const OTP_SECRET = process.env.OTP_SECRET || process.env.JWT_SECRET || 'quizcraft-dev-otp-secret-change-me';
const OTP_TTL_MS = 5 * 60 * 1000; // 5 minutes expiry
const RESEND_COOLDOWN_MS = 60 * 1000; // 60 seconds cooldown
const MAX_OTP_ATTEMPTS = 5;

let testTransportHandler = null;

/**
 * Only usable in automated Node test runs (NODE_ENV === 'test').
 */
export function setTestOtpTransport(fn) {
  if (process.env.NODE_ENV !== 'test') {
    throw new Error('Test OTP transport can only be registered when NODE_ENV=test.');
  }
  testTransportHandler = fn;
}

function hashOtp(code) {
  return crypto.createHmac('sha256', OTP_SECRET).update(String(code)).digest('hex');
}

function generateNumericOtp() {
  return String(crypto.randomInt(100000, 1000000));
}

export function getEmailConfig() {
  const host = (process.env.EMAIL_HOST || process.env.SMTP_HOST || '').trim();
  const port = Number(process.env.EMAIL_PORT || process.env.SMTP_PORT || 587);
  const secure = String(process.env.EMAIL_SECURE || process.env.SMTP_SECURE || (port === 465 ? 'true' : 'false')) === 'true';
  const user = (process.env.EMAIL_USER || process.env.SMTP_USER || '').trim();
  const pass = (process.env.EMAIL_PASS || process.env.SMTP_PASS || '').trim();
  const from = (process.env.EMAIL_FROM || process.env.SMTP_FROM || user).trim();

  return { host, port, secure, user, pass, from };
}

export function isEmailConfigured() {
  const cfg = getEmailConfig();
  return Boolean(cfg.host && cfg.user && cfg.pass);
}

export function getSmsConfig() {
  const explicitProvider = (process.env.SMS_PROVIDER || '').trim().toLowerCase();
  const twilioSid = (process.env.TWILIO_ACCOUNT_SID || '').trim();
  const twilioToken = (process.env.TWILIO_AUTH_TOKEN || '').trim();
  const twilioFrom = (process.env.TWILIO_PHONE_NUMBER || '').trim();

  const apiKey = (process.env.SMS_API_KEY || process.env.MSG91_AUTH_KEY || process.env.FAST2SMS_API_KEY || '').trim();
  const senderId = (process.env.SMS_SENDER_ID || process.env.MSG91_SENDER_ID || '').trim();
  const templateId = (process.env.SMS_TEMPLATE_ID || process.env.MSG91_TEMPLATE_ID || '').trim();
  const fast2smsRoute = (process.env.FAST2SMS_ROUTE || 'otp').trim().toLowerCase();

  let provider = explicitProvider;
  if (!provider) {
    if (twilioSid && twilioToken && twilioFrom) provider = 'twilio';
    else if (apiKey && templateId) provider = 'msg91';
    else if (apiKey) provider = 'fast2sms';
  }

  return {
    provider,
    twilioSid,
    twilioToken,
    twilioFrom,
    apiKey,
    senderId,
    templateId,
    fast2smsRoute
  };
}

export function isSmsConfigured() {
  const cfg = getSmsConfig();
  if (cfg.provider === 'twilio') {
    return Boolean(cfg.twilioSid && cfg.twilioToken && cfg.twilioFrom);
  }
  if (cfg.provider === 'msg91') {
    return Boolean(cfg.apiKey && cfg.templateId);
  }
  if (cfg.provider === 'fast2sms') {
    return Boolean(cfg.apiKey);
  }
  return false;
}

function buildEmailHtml({ code, purpose }) {
  const headingMap = {
    signup_email: 'Verify Your Email Address',
    verify_email: 'Confirm Your New Email Address',
    reset_password: 'Reset Your QuizCraft Password'
  };
  const subtitleMap = {
    signup_email: 'Welcome to QuizCraft! Use the verification code below to activate your student account.',
    verify_email: 'Use the verification code below to confirm your updated email address.',
    reset_password: 'We received a password reset request for your QuizCraft account. Use the code below to continue.'
  };

  const heading = headingMap[purpose] || 'Verification Code';
  const subtitle = subtitleMap[purpose] || 'Use the six-digit verification code below to continue.';

  return `
    <!doctype html>
    <html lang="en">
      <head>
        <meta charset="UTF-8" />
        <meta name="viewport" content="width=device-width, initial-scale=1.0" />
        <title>QuizCraft Verification Code</title>
      </head>
      <body style="margin:0;padding:0;background-color:#f4f8ff;font-family:-apple-system,BlinkMacSystemFont,'Segoe UI',Roboto,Arial,sans-serif;">
        <table role="presentation" width="100%" cellspacing="0" cellpadding="0" style="padding:28px 16px;">
          <tr>
            <td align="center">
              <table role="presentation" width="100%" cellspacing="0" cellpadding="0" style="max-width:520px;background:#ffffff;border:1px solid #e2e8f0;border-radius:16px;overflow:hidden;">
                <tr>
                  <td style="background:linear-gradient(135deg,#1e3a8a,#2563eb);padding:22px 28px;color:#ffffff;">
                    <div style="font-size:20px;font-weight:800;letter-spacing:-0.02em;">QuizCraft</div>
                    <div style="font-size:12px;color:#dbeafe;margin-top:2px;">Smart Quiz &amp; Mock Test Maker</div>
                  </td>
                </tr>
                <tr>
                  <td style="padding:28px;">
                    <h1 style="margin:0 0 10px;font-size:20px;color:#172554;">${heading}</h1>
                    <p style="margin:0 0 22px;font-size:14px;line-height:1.6;color:#475569;">${subtitle}</p>
                    <div style="background:#eff6ff;border:1px solid #bfdbfe;border-radius:12px;padding:18px;text-align:center;margin-bottom:22px;">
                      <div style="font-size:11px;font-weight:700;letter-spacing:1.2px;text-transform:uppercase;color:#1d4ed8;margin-bottom:6px;">One-Time Verification Code</div>
                      <div style="font-size:32px;font-weight:800;letter-spacing:8px;color:#172554;font-family:'Courier New',monospace;">${code}</div>
                    </div>
                    <p style="margin:0 0 14px;font-size:13px;color:#334155;">
                      <strong>Expires in:</strong> 5 minutes
                    </p>
                    <div style="background:#fffbeb;border:1px solid #fde68a;border-radius:10px;padding:12px 14px;font-size:12.5px;line-height:1.5;color:#92400e;">
                      <strong>Security Notice:</strong> Never share this code with anyone. QuizCraft will never ask you for your OTP or password by phone or email. If you did not request this code, you can safely ignore this message.
                    </div>
                  </td>
                </tr>
                <tr>
                  <td style="padding:16px 28px;background:#f8fafc;border-top:1px solid #e2e8f0;font-size:12px;color:#64748b;text-align:center;">
                    &copy; ${new Date().getFullYear()} QuizCraft. Automated security notification.
                  </td>
                </tr>
              </table>
            </td>
          </tr>
        </table>
      </body>
    </html>
  `;
}

async function deliverEmailOtp({ to, code, purpose }) {
  if (process.env.NODE_ENV === 'test' && typeof testTransportHandler === 'function') {
    await testTransportHandler({ channel: 'email', to, code, purpose });
    return { deliveryChannel: 'test_transport' };
  }

  if (!isEmailConfigured()) {
    const err = new Error(
      'Email OTP service is not configured. Set EMAIL_HOST, EMAIL_PORT, EMAIL_USER, EMAIL_PASS, and EMAIL_FROM in your server environment (.env).'
    );
    err.statusCode = 503;
    throw err;
  }

  const cfg = getEmailConfig();
  const subjectMap = {
    signup_email: 'QuizCraft — Verify Your Email Address',
    verify_email: 'QuizCraft — Confirm Your Email Address',
    reset_password: 'QuizCraft — Password Reset Verification Code'
  };
  const subject = subjectMap[purpose] || 'QuizCraft — Verification Code';

  try {
    const transporter = nodemailer.createTransport({
      host: cfg.host,
      port: cfg.port,
      secure: cfg.secure,
      auth: {
        user: cfg.user,
        pass: cfg.pass
      },
      connectionTimeout: 10000,
      greetingTimeout: 10000,
      socketTimeout: 15000
    });

    await transporter.sendMail({
      from: cfg.from || cfg.user,
      to,
      subject,
      text: `Your QuizCraft verification code is ${code}. It expires in 5 minutes. Never share this code with anyone.`,
      html: buildEmailHtml({ code, purpose })
    });

    return { deliveryChannel: 'smtp' };
  } catch (smtpErr) {
    console.error('SMTP email delivery failed:', smtpErr);
    const err = new Error(
      `Unable to send verification email via SMTP (${smtpErr.responseCode || smtpErr.code || 'delivery error'}). Check EMAIL_* credentials and recipient address.`
    );
    err.statusCode = 502;
    throw err;
  }
}

async function deliverViaTwilio({ to, code, cfg }) {
  const url = `https://api.twilio.com/2010-04-01/Accounts/${cfg.twilioSid}/Messages.json`;
  const body = new URLSearchParams({
    From: cfg.twilioFrom,
    To: to,
    Body: `Your QuizCraft verification code is ${code}. Valid for 5 minutes. Do not share this code.`
  });

  const authHeader = Buffer.from(`${cfg.twilioSid}:${cfg.twilioToken}`).toString('base64');
  const res = await fetch(url, {
    method: 'POST',
    headers: {
      Authorization: `Basic ${authHeader}`,
      'Content-Type': 'application/x-www-form-urlencoded'
    },
    body
  });

  const payload = await res.json().catch(() => ({}));
  if (!res.ok) {
    throw new Error(payload?.message || `Twilio returned HTTP ${res.status}`);
  }
  return { deliveryChannel: 'twilio' };
}

async function deliverViaMsg91({ to, code, cfg }) {
  // MSG91 expects country code without '+' (e.g. 919876543210)
  const mobileNoPlus = to.replace(/^\+/, '');
  const res = await fetch('https://control.msg91.com/api/v5/otp', {
    method: 'POST',
    headers: {
      authkey: cfg.apiKey,
      'Content-Type': 'application/json'
    },
    body: JSON.stringify({
      template_id: cfg.templateId,
      mobile: mobileNoPlus,
      otp: code,
      ...(cfg.senderId ? { sender: cfg.senderId } : {}),
      otp_expiry: 5
    })
  });

  const payload = await res.json().catch(() => ({}));
  if (!res.ok || payload?.type === 'error') {
    throw new Error(payload?.message || `MSG91 returned HTTP ${res.status}`);
  }
  return { deliveryChannel: 'msg91' };
}

async function deliverViaFast2Sms({ to, code, cfg }) {
  const local10 = formatToLocalIndian10(to);
  if (!/^[6-9]\d{9}$/.test(local10)) {
    throw new Error('Fast2SMS supports 10-digit Indian mobile numbers starting with 6-9.');
  }

  const body =
    cfg.fast2smsRoute === 'dlt' && cfg.templateId && cfg.senderId
      ? {
          route: 'dlt',
          sender_id: cfg.senderId,
          message: cfg.templateId,
          variables_values: code,
          flash: 0,
          numbers: local10
        }
      : {
          route: 'otp',
          variables_values: code,
          flash: 0,
          numbers: local10
        };

  const res = await fetch('https://www.fast2sms.com/dev/bulkV2', {
    method: 'POST',
    headers: {
      authorization: cfg.apiKey,
      'Content-Type': 'application/json'
    },
    body: JSON.stringify(body)
  });

  const payload = await res.json().catch(() => ({}));
  if (!res.ok || payload?.return === false) {
    const msg = Array.isArray(payload?.message) ? payload.message.join(', ') : payload?.message;
    throw new Error(msg || `Fast2SMS returned HTTP ${res.status}`);
  }
  return { deliveryChannel: 'fast2sms' };
}

async function deliverMobileOtp({ to, code, purpose }) {
  if (process.env.NODE_ENV === 'test' && typeof testTransportHandler === 'function') {
    await testTransportHandler({ channel: 'mobile', to, code, purpose });
    return { deliveryChannel: 'test_transport' };
  }

  if (!isSmsConfigured()) {
    const err = new Error(
      'SMS OTP service is not configured. Configure SMS_PROVIDER (msg91, fast2sms, or twilio) and gateway credentials in your server environment (.env).'
    );
    err.statusCode = 503;
    throw err;
  }

  const cfg = getSmsConfig();
  try {
    if (cfg.provider === 'twilio') {
      return await deliverViaTwilio({ to, code, cfg });
    }
    if (cfg.provider === 'msg91') {
      return await deliverViaMsg91({ to, code, cfg });
    }
    if (cfg.provider === 'fast2sms') {
      return await deliverViaFast2Sms({ to, code, cfg });
    }
    throw new Error(`Unsupported SMS_PROVIDER: ${cfg.provider}`);
  } catch (smsErr) {
    console.error(`SMS delivery failed (${cfg.provider}):`, smsErr);
    const err = new Error(`Failed to send SMS OTP via ${cfg.provider.toUpperCase()}: ${smsErr.message}`);
    err.statusCode = 502;
    throw err;
  }
}

export async function issueOtp({ userId = null, target, channel, purpose, enforceCooldown = true }) {
  const now = Date.now();

  if (enforceCooldown) {
    const latest = db.prepare(`
      SELECT created_at FROM otp_codes
      WHERE target = ? AND channel = ? AND purpose = ?
      ORDER BY created_at DESC
      LIMIT 1
    `).get(target, channel, purpose);

    if (latest) {
      const elapsed = now - new Date(latest.created_at).getTime();
      if (elapsed >= 0 && elapsed < RESEND_COOLDOWN_MS) {
        const retryAfterSeconds = Math.ceil((RESEND_COOLDOWN_MS - elapsed) / 1000);
        const err = new Error(`Please wait ${retryAfterSeconds}s before requesting another ${channel} OTP.`);
        err.statusCode = 429;
        err.retryAfterSeconds = retryAfterSeconds;
        throw err;
      }
    }
  }

  const code = generateNumericOtp();
  const codeHash = hashOtp(code);
  const expiresAt = now + OTP_TTL_MS;
  const id = `otp_${crypto.randomUUID()}`;

  // Deliver via real provider BEFORE committing OTP record so failed sends don't lock cooldown
  const deliveryInfo =
    channel === 'email'
      ? await deliverEmailOtp({ to: target, code, purpose })
      : await deliverMobileOtp({ to: target, code, purpose });

  db.prepare(`
    UPDATE otp_codes
    SET used = 1
    WHERE target = ? AND channel = ? AND purpose = ? AND used = 0
  `).run(target, channel, purpose);

  db.prepare(`
    INSERT INTO otp_codes (id, user_id, target, channel, purpose, code_hash, expires_at, attempts, used, created_at)
    VALUES (?, ?, ?, ?, ?, ?, ?, 0, 0, ?)
  `).run(id, userId, target, channel, purpose, codeHash, expiresAt, new Date(now).toISOString());

  return {
    expiresAt,
    cooldownSeconds: Math.floor(RESEND_COOLDOWN_MS / 1000),
    deliveryChannel: deliveryInfo.deliveryChannel
  };
}

export function verifyOtpRecord({ target, channel, purpose, code }) {
  const cleanCode = String(code || '').trim();
  if (!/^\d{6}$/.test(cleanCode)) {
    return { valid: false, error: 'Please enter a valid 6-digit verification code.' };
  }

  const record = db.prepare(`
    SELECT * FROM otp_codes
    WHERE target = ? AND channel = ? AND purpose = ? AND used = 0
    ORDER BY created_at DESC
    LIMIT 1
  `).get(target, channel, purpose);

  if (!record) {
    return { valid: false, error: 'No active verification code found. Please request a new OTP.' };
  }

  if (record.expires_at < Date.now()) {
    db.prepare(`UPDATE otp_codes SET used = 1 WHERE id = ?`).run(record.id);
    return { valid: false, error: 'Verification code has expired (5-minute limit). Please request a new OTP.' };
  }

  if (record.attempts >= MAX_OTP_ATTEMPTS) {
    db.prepare(`UPDATE otp_codes SET used = 1 WHERE id = ?`).run(record.id);
    return { valid: false, error: 'Maximum verification attempts reached. Please request a new OTP.' };
  }

  const providedHash = Buffer.from(hashOtp(cleanCode), 'hex');
  const storedHash = Buffer.from(record.code_hash, 'hex');
  const matches =
    providedHash.length === storedHash.length &&
    crypto.timingSafeEqual(providedHash, storedHash);

  if (!matches) {
    db.prepare(`UPDATE otp_codes SET attempts = attempts + 1 WHERE id = ?`).run(record.id);
    const remaining = MAX_OTP_ATTEMPTS - (record.attempts + 1);
    return {
      valid: false,
      error: remaining > 0
        ? `Incorrect verification code. ${remaining} attempt(s) remaining.`
        : 'Maximum verification attempts reached. Please request a new OTP.'
    };
  }

  db.prepare(`UPDATE otp_codes SET used = 1 WHERE id = ?`).run(record.id);
  return { valid: true, userId: record.user_id, recordId: record.id };
}
