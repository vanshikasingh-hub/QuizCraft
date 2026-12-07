import React, { useState, useEffect } from 'react';
import { useQuiz } from '../../context/QuizContext';
import {
  Save,
  Eye,
  EyeOff,
  AlertCircle,
  CheckCircle2
} from 'lucide-react';
import './SettingsPage.css';

export const SettingsPage = () => {
  const { user, updateProfile, updatePreferences, showToast } = useQuiz();
  const [activeTab, setActiveTab] = useState('profile');

  const [profileForm, setProfileForm] = useState({
    name: user?.name || '',
    email: user?.email || '',
    mobile: user?.mobile || '',
    currentPassword: '',
    newPassword: '',
    confirmPassword: ''
  });

  const [preferences, setPreferences] = useState({
    defaultDifficulty: user?.preferences?.defaultDifficulty || 'Medium',
    defaultQuizMode: user?.preferences?.defaultQuizMode || 'Practice',
    autoSubmitOnTimeout: user?.preferences?.autoSubmitOnTimeout ?? true,
    instantAnswerFeedback: user?.preferences?.instantAnswerFeedback ?? true
  });

  const [showPasswords, setShowPasswords] = useState({
    current: false,
    next: false,
    confirm: false
  });
  const [savingProfile, setSavingProfile] = useState(false);
  const [savingPrefs, setSavingPrefs] = useState(false);
  const [profileError, setProfileError] = useState('');
  const [profileSavedMsg, setProfileSavedMsg] = useState('');

  // Keep form synchronized with latest persistent user state from database
  useEffect(() => {
    if (!user) return;
    setProfileForm(prev => ({
      ...prev,
      name: user.name || '',
      email: user.email || '',
      mobile: user.mobile || ''
    }));
    setPreferences({
      defaultDifficulty: user.preferences?.defaultDifficulty || 'Medium',
      defaultQuizMode: user.preferences?.defaultQuizMode || 'Practice',
      autoSubmitOnTimeout: user.preferences?.autoSubmitOnTimeout ?? true,
      instantAnswerFeedback: user.preferences?.instantAnswerFeedback ?? true
    });
  }, [user]);

  const handleSaveProfile = async (e) => {
    e.preventDefault();
    setProfileError('');
    setProfileSavedMsg('');

    const cleanName = profileForm.name.trim();
    const cleanEmail = profileForm.email.trim();
    const cleanMobile = profileForm.mobile.trim();

    if (!cleanName || cleanName.length < 2) {
      setProfileError('Full Name is required (minimum 2 characters).');
      return;
    }
    if (!cleanEmail || !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(cleanEmail)) {
      setProfileError('Please enter a valid Email Address.');
      return;
    }
    const mobileDigits = cleanMobile.replace(/[^\d]/g, '');
    if (!mobileDigits || mobileDigits.length < 10 || mobileDigits.length > 15) {
      setProfileError('Please enter a valid 10 to 15 digit Mobile Number.');
      return;
    }

    const wantsPasswordChange = Boolean(
      profileForm.currentPassword || profileForm.newPassword || profileForm.confirmPassword
    );
    if (wantsPasswordChange) {
      if (!profileForm.currentPassword || !profileForm.newPassword || !profileForm.confirmPassword) {
        setProfileError('To change your password, fill Current Password, New Password, and Confirm New Password.');
        return;
      }
      if (profileForm.newPassword.length < 8 || !/[A-Za-z]/.test(profileForm.newPassword) || !/\d/.test(profileForm.newPassword)) {
        setProfileError('New Password must be 8+ characters with at least 1 letter and 1 number.');
        return;
      }
      if (profileForm.newPassword !== profileForm.confirmPassword) {
        setProfileError('New Password and Confirm New Password do not match.');
        return;
      }
    }

    setSavingProfile(true);
    try {
      const updatedUser = await updateProfile({
        name: cleanName,
        email: cleanEmail,
        mobile: cleanMobile,
        currentPassword: profileForm.currentPassword || undefined,
        newPassword: profileForm.newPassword || undefined,
        confirmPassword: profileForm.confirmPassword || undefined
      });

      setProfileForm({
        name: updatedUser.name,
        email: updatedUser.email,
        mobile: updatedUser.mobile,
        currentPassword: '',
        newPassword: '',
        confirmPassword: ''
      });
      setProfileSavedMsg('Your profile changes have been saved to your account.');
    } catch (err) {
      setProfileError(err.message || 'Failed to save profile changes.');
      showToast(err.message || 'Failed to save profile changes.', 'warning');
    } finally {
      setSavingProfile(false);
    }
  };

  const handleSavePreferences = async (e) => {
    e.preventDefault();
    setSavingPrefs(true);
    try {
      await updatePreferences(preferences);
    } catch (err) {
      showToast(err.message || 'Failed to save preferences.', 'warning');
    } finally {
      setSavingPrefs(false);
    }
  };

  const initials = (profileForm.name || user?.name || 'S')
    .trim()
    .split(/\s+/)
    .filter(Boolean)
    .slice(0, 2)
    .map(n => n[0].toUpperCase())
    .join('') || 'S';

  return (
    <div className="settings-page-layout">
      {/* Page Title & Tabs */}
      <div className="settings-header-block">
        <h2 className="settings-page-title">Settings</h2>
        <div className="settings-tabs-row">
          <button
            type="button"
            className={`settings-tab-btn ${activeTab === 'profile' ? 'tab-active' : ''}`}
            onClick={() => setActiveTab('profile')}
          >
            Profile Information
          </button>
          <button
            type="button"
            className={`settings-tab-btn ${activeTab === 'preferences' ? 'tab-active' : ''}`}
            onClick={() => setActiveTab('preferences')}
          >
            Quiz Preferences
          </button>
        </div>
      </div>

      {/* Tab 1: Profile */}
      {activeTab === 'profile' && (
        <div className="qc-card settings-card">
          <form onSubmit={handleSaveProfile} className="settings-form" noValidate>
            <div className="section-block-header">
              <h3 className="section-title mb-1">Profile Information</h3>
              <p className="section-subtitle">
                Manage your personal student account details. Fields marked <span className="required-asterisk">*</span> are mandatory.
              </p>
            </div>

            {/* Avatar Banner */}
            <div className="avatar-edit-banner">
              <div className="avatar-big-circle">{initials}</div>
              <div className="avatar-text-side">
                <div className="avatar-name">{profileForm.name || user?.name}</div>
                <div className="avatar-email">{profileForm.email || user?.email}</div>
                <div className="avatar-email">{profileForm.mobile || user?.mobile}</div>
              </div>
              <span className="badge badge-verified">
                <CheckCircle2 size={13} /> Verified Student
              </span>
            </div>

            {profileError && (
              <div className="settings-alert settings-alert-error" role="alert">
                <AlertCircle size={17} />
                <span>{profileError}</span>
              </div>
            )}

            {profileSavedMsg && (
              <div className="settings-alert settings-alert-success" role="status">
                <CheckCircle2 size={17} />
                <span>{profileSavedMsg}</span>
              </div>
            )}

            <div className="settings-inputs-grid">
              <div className="form-group-field">
                <label className="input-label" htmlFor="user-fullname">
                  Full Name <span className="required-asterisk">*</span>
                </label>
                <input
                  id="user-fullname"
                  type="text"
                  className="form-control"
                  value={profileForm.name}
                  onChange={(e) => setProfileForm({ ...profileForm, name: e.target.value })}
                  required
                />
              </div>

              <div className="form-group-field">
                <label className="input-label" htmlFor="user-email">
                  Email Address <span className="required-asterisk">*</span>
                </label>
                <input
                  id="user-email"
                  type="email"
                  className="form-control"
                  value={profileForm.email}
                  onChange={(e) => setProfileForm({ ...profileForm, email: e.target.value })}
                  required
                />
              </div>

              <div className="form-group-field">
                <label className="input-label" htmlFor="user-mobile">
                  Mobile Number <span className="required-asterisk">*</span>
                </label>
                <input
                  id="user-mobile"
                  type="tel"
                  className="form-control"
                  value={profileForm.mobile}
                  onChange={(e) => setProfileForm({ ...profileForm, mobile: e.target.value })}
                  required
                />
              </div>
            </div>

            {/* Change Password Block */}
            <div className="section-block-header mt-4">
              <h3 className="section-title mb-1">Change Password</h3>
              <p className="section-subtitle">
                Leave blank unless you want to update your current password.
              </p>
            </div>

            <div className="settings-inputs-grid">
              <div className="form-group-field">
                <label className="input-label" htmlFor="curr-password">Current Password</label>
                <div className="password-field-wrap">
                  <input
                    id="curr-password"
                    type={showPasswords.current ? 'text' : 'password'}
                    className="form-control password-control"
                    placeholder="Enter current password"
                    value={profileForm.currentPassword}
                    onChange={(e) => setProfileForm({ ...profileForm, currentPassword: e.target.value })}
                  />
                  <button
                    type="button"
                    className="settings-eye-btn"
                    onClick={() => setShowPasswords(p => ({ ...p, current: !p.current }))}
                    aria-label={showPasswords.current ? 'Hide current password' : 'Show current password'}
                  >
                    {showPasswords.current ? <EyeOff size={17} /> : <Eye size={17} />}
                  </button>
                </div>
              </div>

              <div className="form-group-field">
                <label className="input-label" htmlFor="new-password">New Password</label>
                <div className="password-field-wrap">
                  <input
                    id="new-password"
                    type={showPasswords.next ? 'text' : 'password'}
                    className="form-control password-control"
                    placeholder="Enter new password"
                    value={profileForm.newPassword}
                    onChange={(e) => setProfileForm({ ...profileForm, newPassword: e.target.value })}
                  />
                  <button
                    type="button"
                    className="settings-eye-btn"
                    onClick={() => setShowPasswords(p => ({ ...p, next: !p.next }))}
                    aria-label={showPasswords.next ? 'Hide new password' : 'Show new password'}
                  >
                    {showPasswords.next ? <EyeOff size={17} /> : <Eye size={17} />}
                  </button>
                </div>
              </div>

              <div className="form-group-field">
                <label className="input-label" htmlFor="confirm-password">Confirm New Password</label>
                <div className="password-field-wrap">
                  <input
                    id="confirm-password"
                    type={showPasswords.confirm ? 'text' : 'password'}
                    className="form-control password-control"
                    placeholder="Confirm new password"
                    value={profileForm.confirmPassword}
                    onChange={(e) => setProfileForm({ ...profileForm, confirmPassword: e.target.value })}
                  />
                  <button
                    type="button"
                    className="settings-eye-btn"
                    onClick={() => setShowPasswords(p => ({ ...p, confirm: !p.confirm }))}
                    aria-label={showPasswords.confirm ? 'Hide confirm password' : 'Show confirm password'}
                  >
                    {showPasswords.confirm ? <EyeOff size={17} /> : <Eye size={17} />}
                  </button>
                </div>
              </div>
            </div>

            <div className="form-submit-row">
              <button type="submit" className="btn btn-primary" disabled={savingProfile}>
                <Save size={16} />
                <span>{savingProfile ? 'Saving...' : 'Save Changes'}</span>
              </button>
            </div>
          </form>
        </div>
      )}

      {/* Tab 2: Preferences */}
      {activeTab === 'preferences' && (
        <div className="qc-card settings-card">
          <form onSubmit={handleSavePreferences} className="settings-form">
            <div className="section-block-header">
              <h3 className="section-title mb-1">Quiz &amp; Assessment Preferences</h3>
              <p className="section-subtitle">
                Personalize your default quiz settings. Changes are saved to your account.
              </p>
            </div>

            <div className="preferences-list">
              <div className="pref-item-row">
                <div className="pref-text-wrap">
                  <div className="pref-name">Instant Answer Feedback</div>
                  <div className="pref-sub">
                    Show solution and explanation immediately after choosing an answer in Practice mode.
                  </div>
                </div>
                <input
                  type="checkbox"
                  checked={preferences.instantAnswerFeedback}
                  onChange={(e) => setPreferences({ ...preferences, instantAnswerFeedback: e.target.checked })}
                  className="pref-toggle-checkbox"
                />
              </div>

              <div className="pref-item-row">
                <div className="pref-text-wrap">
                  <div className="pref-name">Auto-Submit on Timeout</div>
                  <div className="pref-sub">
                    Automatically submit test and evaluate score when countdown timer reaches 00:00.
                  </div>
                </div>
                <input
                  type="checkbox"
                  checked={preferences.autoSubmitOnTimeout}
                  onChange={(e) => setPreferences({ ...preferences, autoSubmitOnTimeout: e.target.checked })}
                  className="pref-toggle-checkbox"
                />
              </div>

              <div className="pref-item-row">
                <div className="pref-text-wrap">
                  <div className="pref-name">Default Quiz Mode</div>
                  <div className="pref-sub">Initial mode selected on the Quiz Setup screen.</div>
                </div>
                <select
                  className="form-control pref-select"
                  value={preferences.defaultQuizMode}
                  onChange={(e) => setPreferences({ ...preferences, defaultQuizMode: e.target.value })}
                >
                  <option value="Practice">Practice Mode</option>
                  <option value="Timed Mock Test">Timed Mock Test</option>
                </select>
              </div>
            </div>

            <div className="form-submit-row">
              <button type="submit" className="btn btn-primary" disabled={savingPrefs}>
                <Save size={16} />
                <span>{savingPrefs ? 'Saving...' : 'Save Preferences'}</span>
              </button>
            </div>
          </form>
        </div>
      )}
    </div>
  );
};
