import React, { useState, useEffect } from 'react';
import { useQuiz } from '../../context/QuizContext';
import { apiRequest } from '../../api/client';
import { AuthBrandPanel, RequiredMark, OtpDigitInput } from './AuthShared';
import {
  Mail,
  Phone,
  Lock,
  Eye,
  EyeOff,
  AlertCircle,
  CheckCircle2,
  KeyRound,
  LogIn,
  Pencil
} from 'lucide-react';
import './AuthPage.css';

export const LoginPage = () => {
  const { setCurrentPage, completeLoginSession, showToast } = useQuiz();

  const [identifier, setIdentifier] = useState('');
  const [password, setPassword] = useState('');
  const [showPassword, setShowPassword] = useState(false);
  const [fieldErrors, setFieldErrors] = useState({});
  const [serverError, setServerError] = useState('');
  const [loading, setLoading] = useState(false);

  const [pendingVerify, setPendingVerify] = useState(null);
  const [emailOtp, setEmailOtp] = useState('');
  const [mobileOtp, setMobileOtp] = useState('');
  const [verifyingChannel, setVerifyingChannel] = useState('');
  const [resendingChannel, setResendingChannel] = useState('');
  const [resendCooldown, setResendCooldown] = useState({ email: 0, mobile: 0 });
  const [editingChannel, setEditingChannel] = useState('');
  const [editContactValue, setEditContactValue] = useState('');
  const [savingContact, setSavingContact] = useState(false);

  useEffect(() => {
    if (resendCooldown.email <= 0 && resendCooldown.mobile <= 0) return;
    const timer = setInterval(() => {
      setResendCooldown(prev => ({
        email: Math.max(0, prev.email - 1),
        mobile: Math.max(0, prev.mobile - 1)
      }));
    }, 1000);
    return () => clearInterval(timer);
  }, [resendCooldown.email, resendCooldown.mobile]);

  const validate = () => {
    const errs = {};
    const cleanId = identifier.trim();
    if (!cleanId) {
      errs.identifier = 'Email address or mobile number is required.';
    } else if (cleanId.includes('@')) {
      if (!/^[^\s@]+@[^\s@]+\.[^\s@]{2,}$/.test(cleanId)) {
        errs.identifier = 'Please enter a valid email address.';
      }
    } else if (!/^\+?\d{10,15}$/.test(cleanId.replace(/[\s()-]/g, ''))) {
      errs.identifier = 'Please enter a valid email address or 10–15 digit mobile number.';
    }

    if (!password) {
      errs.password = 'Password is required.';
    }

    setFieldErrors(errs);
    return Object.keys(errs).length === 0;
  };

  const handleLoginSubmit = async (e) => {
    e.preventDefault();
    setServerError('');
    if (!validate()) return;

    setLoading(true);
    try {
      const res = await apiRequest('/auth/login', {
        method: 'POST',
        body: JSON.stringify({
          identifier: identifier.trim(),
          password
        })
      });

      await completeLoginSession({
        token: res.token,
        user: res.user,
        redirectTo: 'dashboard'
      });
    } catch (err) {
      if (err.status === 403 && err.data?.requiresVerification) {
        setPendingVerify({
          userId: err.data.userId,
          email: err.data.email,
          mobile: err.data.mobile,
          maskedEmail: err.data.maskedEmail || err.data.email,
          maskedMobile: err.data.maskedMobile || err.data.mobile,
          emailVerified: err.data.emailVerified,
          mobileVerified: err.data.mobileVerified,
          otpDelivery: err.data.otpDelivery || {}
        });
        setResendCooldown({
          email: err.data.otpDelivery?.email?.sent ? (err.data.otpDelivery.email.cooldownSeconds || 60) : 0,
          mobile: err.data.otpDelivery?.mobile?.sent ? (err.data.otpDelivery.mobile.cooldownSeconds || 60) : 0
        });
        showToast('Please verify your email and mobile OTP codes to complete login.', 'warning');
      } else {
        setServerError(err.message || 'Invalid credentials.');
      }
    } finally {
      setLoading(false);
    }
  };

  const handleVerifyPendingOtp = async (channel) => {
    if (!pendingVerify) return;
    const code = channel === 'email' ? emailOtp.trim() : mobileOtp.trim();
    if (!/^\d{6}$/.test(code)) {
      setServerError(`Please enter all 6 digits of the ${channel} OTP code.`);
      return;
    }

    setServerError('');
    setVerifyingChannel(channel);
    try {
      const res = await apiRequest('/auth/verify-otp', {
        method: 'POST',
        body: JSON.stringify({
          userId: pendingVerify.userId,
          channel,
          code,
          purpose: channel === 'email' ? 'signup_email' : 'signup_mobile'
        })
      });

      if (res.fullyVerified && res.token) {
        await completeLoginSession({
          token: res.token,
          user: res.user,
          redirectTo: 'dashboard'
        });
        return;
      }

      setPendingVerify(prev => ({
        ...prev,
        emailVerified: res.emailVerified,
        mobileVerified: res.mobileVerified
      }));
      showToast(res.message, 'success');
    } catch (err) {
      setServerError(err.message || 'OTP verification failed.');
    } finally {
      setVerifyingChannel('');
    }
  };

  const handleResendPendingOtp = async (channel) => {
    if (!pendingVerify || resendCooldown[channel] > 0) return;
    setServerError('');
    setResendingChannel(channel);
    try {
      const res = await apiRequest('/auth/send-otp', {
        method: 'POST',
        body: JSON.stringify({
          userId: pendingVerify.userId,
          channel,
          purpose: channel === 'email' ? 'signup_email' : 'signup_mobile'
        })
      });
      setPendingVerify(prev => ({
        ...prev,
        otpDelivery: {
          ...prev.otpDelivery,
          [channel]: { sent: true, channel: res.deliveryChannel }
        }
      }));
      setResendCooldown(prev => ({ ...prev, [channel]: res.cooldownSeconds || 60 }));
      showToast(res.message, 'success');
    } catch (err) {
      if (err.data?.retryAfterSeconds) {
        setResendCooldown(prev => ({ ...prev, [channel]: err.data.retryAfterSeconds }));
      }
      setServerError(err.message || 'Could not resend OTP.');
    } finally {
      setResendingChannel('');
    }
  };

  const handleSaveEditedContact = async (channel) => {
    if (!pendingVerify || !editContactValue.trim()) return;
    setServerError('');
    setSavingContact(true);
    try {
      const res = await apiRequest('/auth/update-pending-contact', {
        method: 'POST',
        body: JSON.stringify({
          userId: pendingVerify.userId,
          channel,
          value: editContactValue.trim()
        })
      });
      setPendingVerify(prev => ({
        ...prev,
        ...(channel === 'email'
          ? { email: res.email, maskedEmail: res.maskedEmail, emailVerified: false }
          : { mobile: res.mobile, maskedMobile: res.maskedMobile, mobileVerified: false }),
        otpDelivery: {
          ...prev.otpDelivery,
          [channel]: { sent: true, channel: res.deliveryChannel }
        }
      }));
      setResendCooldown(prev => ({ ...prev, [channel]: res.cooldownSeconds || 60 }));
      setEditingChannel('');
      setEditContactValue('');
      if (channel === 'email') setEmailOtp('');
      else setMobileOtp('');
      showToast(res.message, 'success');
    } catch (err) {
      setServerError(err.message || `Could not update ${channel}.`);
    } finally {
      setSavingContact(false);
    }
  };

  return (
    <div className="auth-page-container">
      <div className="auth-card-wrapper">
        <AuthBrandPanel
          headline="Sign in to continue your DSA & C practice."
          subline="Access topic-wise quizzes, timed mock tests, and detailed performance tracking."
        />

        <div className="auth-form-panel">
          {!pendingVerify ? (
            <>
              <div className="auth-form-header">
                <h1 className="auth-heading">Student Login</h1>
                <p className="auth-subheading">
                  Log in with your registered email address or mobile number.
                </p>
              </div>

              {serverError && (
                <div className="auth-error-banner" role="alert">
                  <AlertCircle size={18} style={{ flexShrink: 0, marginTop: '1px' }} />
                  <span>{serverError}</span>
                </div>
              )}

              <form onSubmit={handleLoginSubmit} className="auth-form-body" noValidate>
                <div className="form-group-field">
                  <label className="input-label" htmlFor="login-identifier">
                    Email Address or Mobile Number<RequiredMark />
                  </label>
                  <div className="input-with-icon">
                    {identifier.trim() && !identifier.includes('@') && /^\+?\d/.test(identifier.trim()) ? (
                      <Phone size={18} className="field-icon" />
                    ) : (
                      <Mail size={18} className="field-icon" />
                    )}
                    <input
                      id="login-identifier"
                      type="text"
                      className={`form-control field-input ${fieldErrors.identifier ? 'input-error' : ''}`}
                      placeholder="Enter email or mobile number"
                      value={identifier}
                      onChange={(e) => {
                        setIdentifier(e.target.value);
                        setFieldErrors(prev => ({ ...prev, identifier: '' }));
                      }}
                      autoComplete="username"
                      required
                    />
                  </div>
                  {fieldErrors.identifier && (
                    <span className="field-error-text">{fieldErrors.identifier}</span>
                  )}
                </div>

                <div className="form-group-field">
                  <label className="input-label" htmlFor="login-password">
                    Password<RequiredMark />
                  </label>
                  <div className="input-with-icon">
                    <Lock size={18} className="field-icon" />
                    <input
                      id="login-password"
                      type={showPassword ? 'text' : 'password'}
                      className={`form-control field-input password-input ${fieldErrors.password ? 'input-error' : ''}`}
                      placeholder="Enter your password"
                      value={password}
                      onChange={(e) => {
                        setPassword(e.target.value);
                        setFieldErrors(prev => ({ ...prev, password: '' }));
                      }}
                      autoComplete="current-password"
                      required
                    />
                    <button
                      type="button"
                      className="toggle-password-btn"
                      onClick={() => setShowPassword(prev => !prev)}
                      aria-label={showPassword ? 'Hide password' : 'Show password'}
                    >
                      {showPassword ? <EyeOff size={18} /> : <Eye size={18} />}
                    </button>
                  </div>
                  {fieldErrors.password && (
                    <span className="field-error-text">{fieldErrors.password}</span>
                  )}
                </div>

                <div className="auth-options-row">
                  <span style={{ fontSize: '12px', color: '#64748b' }}>
                    <RequiredMark /> Mandatory fields
                  </span>
                  <button
                    type="button"
                    className="forgot-link-btn"
                    onClick={() => setCurrentPage('reset-password')}
                  >
                    Forgot password?
                  </button>
                </div>

                <button
                  type="submit"
                  className="btn btn-primary btn-block auth-submit-btn"
                  disabled={loading}
                >
                  <LogIn size={17} />
                  <span>{loading ? 'Verifying...' : 'Login'}</span>
                </button>
              </form>

              <div className="auth-switch-footer">
                Don&apos;t have a student account?
                <button
                  type="button"
                  className="auth-switch-link"
                  onClick={() => setCurrentPage('signup')}
                >
                  Create Account
                </button>
              </div>
            </>
          ) : (
            <>
              <div className="auth-form-header">
                <h1 className="auth-heading">Complete Verification</h1>
                <p className="auth-subheading">
                  Verify both your email address and mobile number to activate your login (codes expire in 5 minutes).
                </p>
              </div>

              {serverError && (
                <div className="auth-error-banner" role="alert">
                  <AlertCircle size={18} style={{ flexShrink: 0, marginTop: '1px' }} />
                  <span>{serverError}</span>
                </div>
              )}

              <div className="otp-verification-stack">
                <div className={`otp-channel-card ${pendingVerify.emailVerified ? 'otp-verified' : ''}`}>
                  <div className="otp-channel-header">
                    <div className="otp-channel-title">
                      <Mail size={16} />
                      <span>Email Verification<RequiredMark /></span>
                    </div>
                    <span className={`badge ${pendingVerify.emailVerified ? 'badge-verified' : 'badge-pending'}`}>
                      {pendingVerify.emailVerified ? 'Verified' : 'Pending'}
                    </span>
                  </div>
                  <div className="otp-target-hint" style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center' }}>
                    <span>Destination: <strong>{pendingVerify.maskedEmail}</strong></span>
                    {!pendingVerify.emailVerified && editingChannel !== 'email' && (
                      <button
                        type="button"
                        className="forgot-link-btn"
                        style={{ display: 'inline-flex', alignItems: 'center', gap: '4px', fontSize: '12px' }}
                        onClick={() => {
                          setEditingChannel('email');
                          setEditContactValue(pendingVerify.email || '');
                        }}
                      >
                        <Pencil size={12} /> Change Email
                      </button>
                    )}
                  </div>

                  {editingChannel === 'email' && !pendingVerify.emailVerified && (
                    <div className="otp-edit-contact-row">
                      <input
                        type="email"
                        className="form-control"
                        value={editContactValue}
                        onChange={(e) => setEditContactValue(e.target.value)}
                      />
                      <button
                        type="button"
                        className="btn btn-primary btn-sm"
                        disabled={savingContact}
                        onClick={() => handleSaveEditedContact('email')}
                      >
                        {savingContact ? 'Saving...' : 'Update & Send'}
                      </button>
                      <button
                        type="button"
                        className="btn btn-secondary btn-sm"
                        onClick={() => setEditingChannel('')}
                      >
                        Cancel
                      </button>
                    </div>
                  )}

                  {!pendingVerify.emailVerified && (
                    <>
                      {pendingVerify.otpDelivery?.email?.sent === false && (
                        <div className="otp-delivery-error" role="alert">
                          {pendingVerify.otpDelivery.email.error}
                        </div>
                      )}
                      <div className="otp-input-row">
                        <OtpDigitInput
                          idPrefix="login-email-otp"
                          value={emailOtp}
                          onChange={setEmailOtp}
                          disabled={verifyingChannel === 'email'}
                          ariaLabel="Email verification code"
                        />
                        <div className="otp-actions-footer">
                          <button
                            type="button"
                            className="forgot-link-btn"
                            disabled={resendCooldown.email > 0 || resendingChannel === 'email'}
                            onClick={() => handleResendPendingOtp('email')}
                          >
                            {resendingChannel === 'email'
                              ? 'Sending...'
                              : resendCooldown.email > 0
                              ? `Resend in ${resendCooldown.email}s`
                              : 'Resend Email OTP'}
                          </button>
                          <button
                            type="button"
                            className="btn btn-primary btn-sm"
                            disabled={verifyingChannel === 'email' || emailOtp.length !== 6}
                            onClick={() => handleVerifyPendingOtp('email')}
                          >
                            <KeyRound size={14} />
                            <span>{verifyingChannel === 'email' ? 'Verifying...' : 'Verify Email'}</span>
                          </button>
                        </div>
                      </div>
                    </>
                  )}
                </div>

                <div className={`otp-channel-card ${pendingVerify.mobileVerified ? 'otp-verified' : ''}`}>
                  <div className="otp-channel-header">
                    <div className="otp-channel-title">
                      <Phone size={16} />
                      <span>Mobile Verification<RequiredMark /></span>
                    </div>
                    <span className={`badge ${pendingVerify.mobileVerified ? 'badge-verified' : 'badge-pending'}`}>
                      {pendingVerify.mobileVerified ? 'Verified' : 'Pending'}
                    </span>
                  </div>
                  <div className="otp-target-hint" style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center' }}>
                    <span>Destination: <strong>{pendingVerify.maskedMobile}</strong></span>
                    {!pendingVerify.mobileVerified && editingChannel !== 'mobile' && (
                      <button
                        type="button"
                        className="forgot-link-btn"
                        style={{ display: 'inline-flex', alignItems: 'center', gap: '4px', fontSize: '12px' }}
                        onClick={() => {
                          setEditingChannel('mobile');
                          setEditContactValue(pendingVerify.mobile || '');
                        }}
                      >
                        <Pencil size={12} /> Change Mobile
                      </button>
                    )}
                  </div>

                  {editingChannel === 'mobile' && !pendingVerify.mobileVerified && (
                    <div className="otp-edit-contact-row">
                      <input
                        type="tel"
                        className="form-control"
                        value={editContactValue}
                        onChange={(e) => setEditContactValue(e.target.value)}
                      />
                      <button
                        type="button"
                        className="btn btn-primary btn-sm"
                        disabled={savingContact}
                        onClick={() => handleSaveEditedContact('mobile')}
                      >
                        {savingContact ? 'Saving...' : 'Update & Send'}
                      </button>
                      <button
                        type="button"
                        className="btn btn-secondary btn-sm"
                        onClick={() => setEditingChannel('')}
                      >
                        Cancel
                      </button>
                    </div>
                  )}

                  {!pendingVerify.mobileVerified && (
                    <>
                      {pendingVerify.otpDelivery?.mobile?.sent === false && (
                        <div className="otp-delivery-error" role="alert">
                          {pendingVerify.otpDelivery.mobile.error}
                        </div>
                      )}
                      <div className="otp-input-row">
                        <OtpDigitInput
                          idPrefix="login-mobile-otp"
                          value={mobileOtp}
                          onChange={setMobileOtp}
                          disabled={verifyingChannel === 'mobile'}
                          ariaLabel="Mobile verification code"
                        />
                        <div className="otp-actions-footer">
                          <button
                            type="button"
                            className="forgot-link-btn"
                            disabled={resendCooldown.mobile > 0 || resendingChannel === 'mobile'}
                            onClick={() => handleResendPendingOtp('mobile')}
                          >
                            {resendingChannel === 'mobile'
                              ? 'Sending...'
                              : resendCooldown.mobile > 0
                              ? `Resend in ${resendCooldown.mobile}s`
                              : 'Resend Mobile OTP'}
                          </button>
                          <button
                            type="button"
                            className="btn btn-primary btn-sm"
                            disabled={verifyingChannel === 'mobile' || mobileOtp.length !== 6}
                            onClick={() => handleVerifyPendingOtp('mobile')}
                          >
                            <CheckCircle2 size={14} />
                            <span>{verifyingChannel === 'mobile' ? 'Verifying...' : 'Verify Mobile'}</span>
                          </button>
                        </div>
                      </div>
                    </>
                  )}
                </div>
              </div>

              <div className="auth-switch-footer">
                <button
                  type="button"
                  className="auth-switch-link"
                  onClick={() => setPendingVerify(null)}
                >
                  Back to Login
                </button>
              </div>
            </>
          )}
        </div>
      </div>
    </div>
  );
};
