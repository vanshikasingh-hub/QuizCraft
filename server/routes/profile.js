import express from 'express';
import bcrypt from 'bcryptjs';
import {
  db,
  normalizeEmail,
  normalizeMobile,
  isValidEmail,
  isValidMobile
} from '../db.js';
import { requireAuth, sanitizeUser, revokeAllUserSessions } from '../middleware/auth.js';
import { createNotification } from '../notificationService.js';

const router = express.Router();

router.put('/', requireAuth, (req, res) => {
  try {
    const { name, email, mobile, currentPassword, newPassword, confirmPassword } = req.body || {};
    const cleanName = String(name || '').trim();
    const cleanEmail = normalizeEmail(email || '');
    const cleanMobile = normalizeMobile(mobile || '');

    if (!cleanName || !cleanEmail || !cleanMobile) {
      return res.status(400).json({ error: 'Full Name, Email Address, and Mobile Number are required.' });
    }

    if (cleanName.length < 2) {
      return res.status(400).json({ error: 'Full Name must be at least 2 characters.' });
    }

    if (!isValidEmail(cleanEmail)) {
      return res.status(400).json({ error: 'Please enter a valid email address.' });
    }

    if (!isValidMobile(cleanMobile)) {
      return res.status(400).json({ error: 'Please enter a valid 10 to 15 digit mobile number.' });
    }

    // Check email/mobile uniqueness excluding current user
    const emailConflict = db.prepare(`SELECT id FROM users WHERE email = ? AND id != ?`).get(cleanEmail, req.user.id);
    if (emailConflict) {
      return res.status(409).json({ error: 'This email address is already used by another account.' });
    }

    const mobileConflict = db.prepare(`SELECT id FROM users WHERE mobile = ? AND id != ?`).get(cleanMobile, req.user.id);
    if (mobileConflict) {
      return res.status(409).json({ error: 'This mobile number is already used by another account.' });
    }

    let nextPasswordHash = req.userRow.password_hash;
    let passwordChanged = false;
    const wantsPasswordChange = Boolean(currentPassword || newPassword || confirmPassword);

    if (wantsPasswordChange) {
      if (!currentPassword || !newPassword || !confirmPassword) {
        return res.status(400).json({ error: 'Current Password, New Password, and Confirm New Password are all required to change your password.' });
      }
      const matches = bcrypt.compareSync(String(currentPassword), req.userRow.password_hash);
      if (!matches) {
        return res.status(400).json({ error: 'Current password is incorrect.' });
      }
      if (newPassword.length < 8 || !/[A-Za-z]/.test(newPassword) || !/\d/.test(newPassword)) {
        return res.status(400).json({ error: 'New password must be at least 8 characters and include a letter and a number.' });
      }
      if (newPassword !== confirmPassword) {
        return res.status(400).json({ error: 'New password and confirmation do not match.' });
      }
      nextPasswordHash = bcrypt.hashSync(newPassword, 10);
      passwordChanged = true;
    }

    const now = new Date().toISOString();
    db.prepare(`
      UPDATE users
      SET name = ?, email = ?, mobile = ?, password_hash = ?, updated_at = ?
      WHERE id = ?
    `).run(cleanName, cleanEmail, cleanMobile, nextPasswordHash, now, req.user.id);

    if (passwordChanged) {
      revokeAllUserSessions(req.user.id, req.sessionId);
    }

    createNotification({
      userId: req.user.id,
      type: 'info',
      title: 'Profile Updated',
      message: passwordChanged
        ? 'Your profile information and password were updated.'
        : 'Your profile details were updated.'
    });

    const updated = db.prepare(`SELECT * FROM users WHERE id = ?`).get(req.user.id);
    return res.json({
      message: 'Profile information saved successfully.',
      user: sanitizeUser(updated)
    });
  } catch (err) {
    console.error('Update profile error:', err);
    return res.status(500).json({ error: 'Failed to save profile information.' });
  }
});

router.put('/preferences', requireAuth, (req, res) => {
  try {
    const { preferences } = req.body || {};
    if (!preferences || typeof preferences !== 'object') {
      return res.status(400).json({ error: 'Invalid preferences payload.' });
    }

    const merged = {
      ...(req.user.preferences || {}),
      ...preferences
    };

    const now = new Date().toISOString();
    db.prepare(`
      UPDATE users SET preferences_json = ?, updated_at = ? WHERE id = ?
    `).run(JSON.stringify(merged), now, req.user.id);

    const updated = db.prepare(`SELECT * FROM users WHERE id = ?`).get(req.user.id);
    return res.json({
      message: 'Preferences updated successfully.',
      user: sanitizeUser(updated)
    });
  } catch (err) {
    console.error('Update preferences error:', err);
    return res.status(500).json({ error: 'Failed to update preferences.' });
  }
});

export default router;
