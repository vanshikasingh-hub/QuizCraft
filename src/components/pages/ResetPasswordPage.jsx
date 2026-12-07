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
  Send
} from 'lucide-react';
import './AuthPage.css';

export const ResetPasswordPage = () => {
  const { setCurrentPage, showToast } = useQuiz();

  const [step, setStep] = useState('request'); // 'request' | 'confirm'
  const [identifier, setIdentifier] = useState('');
  const [channel, setChannel] = useState('email'); // 'email' | 'mobile'
  const [maskedTarget, setMaskedTarget] = useState('');
  const [cooldown, setCooldown] = useState(0);

  const [otpCode, setOtpCode] = useState('');
  const [newPassword, setNewPassword] = useState('');
  const [confirmPassword, setConfirmPassword] = useState('');
  const [showNewPassword, setShowNewPassword] = useState(false);
  const [showConfirmPassword, setShowConfirmPassword] = useState(false);

  const [fieldErrors, setFieldErrors] = useState({});
  const [serverError, setServerError] = useState('');
  const [loading, setLoading] = useState(false);

  useEffect(() => {
    if (cooldown <= 0) return;
    const timer = setInterval(() => {
      setCooldown(prev => Math.max(0, prev - 1));
    }, 1000);
    return () => clearInterval(timer);
  }, [cooldown]);

  const sendResetOtpRequest = async () => {
    setServerError('');
    const cleanId = identifier.trim();
    if (!cleanId) {
      setFieldErrors({ identifier: 'Please enter your registered email address or mobile number.' });
      return;
    }

    setLoading(true);
    try {
      const res = await apiRequest('/auth/forgot-password', {
        method: 'POST',
        body: JSON.stringify({ identifier: cleanId, channel })
      });
      setMaskedTarget(res.maskedTarget || cleanId);
      setChannel(res.channel || channel);
      setCooldown(res.cooldownSeconds || 60);
      setStep('confirm');
      showToast(res.message, 'success');
    } catch (err) {
      if (err.data?.retryAfterSeconds) {
        setCooldown(err.data.retryAfterSeconds);
      }
      setServerError(err.message || 'Could not send reset OTP.');
    } finally {
      setLoading(false);
    }
  };

  const handleRequestOtp = async (e) => {
    e.preventDefault();
    await sendResetOtpRequest();
  };

  const handleResetSubmit = async (e) => {
    e.preventDefault();
    setServerError('');
    const errs = {};
    if (!/^\d{6}$/.test(otpCode.trim())) {
      errs.otpCode = 'Please enter all 6 digits of your verification OTP.';
    }
    if (!newPassword || newPassword.length < 8 || !/[A-Za-z]/.test(newPassword) || !/\d/.test(newPassword)) {
      errs.newPassword = 'Password must be 8+ characters with at least 1 letter and 1 number.';
    }
    if (!confirmPassword) {
      errs.confirmPassword = 'Please confirm your new password.';
    } else if (newPassword !== confirmPassword) {
      errs.confirmPassword = 'Passwords do not match.';
    }
    setFieldErrors(errs);
    if (Object.keys(errs).length > 0) return;

    setLoading(true);
    try {
      const res = await apiRequest('/auth/reset-password', {
        method: 'POST',
        body: JSON.stringify({
          identifier: identifier.trim(),
          channel,
          code: otpCode.trim(),
          newPassword,
          confirmPassword
        })
      });
      showToast(res.message || 'Password reset successfully!', 'success');
      setCurrentPage('login');
    } catch (err) {
      setServerError(err.message || 'Password reset failed.');
    } finally {
      setLoading(false);
    }
  };

  return (
    <div className="auth-page-container">
      <div className="auth-card-wrapper">
        <AuthBrandPanel
          headline="Recover access to your student account."
          subline="Verify your identity via email or mobile OTP to securely set a new password."
        />

        <div className="auth-form-panel">
          <div className="auth-form-header">
            <h1 className="auth-heading">Reset Password</h1>
            <p className="auth-subheading">
              {step === 'request'
                ? 'Enter your registered email address or mobile number to receive a reset OTP.'
                : `Enter the 6-digit OTP sent to ${maskedTarget} (expires in 5 minutes) and choose a new password.`}
            </p>
          </div>

          {serverError && (
            <div className="auth-error-banner" role="alert">
              <AlertCircle size={18} style={{ flexShrink: 0, marginTop: '1px' }} />
              <span>{serverError}</span>
            </div>
          )}

          {step === 'request' ? (
            <form onSubmit={handleRequestOtp} className="auth-form-body" noValidate>
              <div className="form-group-field">
                <label className="input-label" htmlFor="reset-identifier">
                  Registered Email or Mobile Number<RequiredMark />
                </label>
                <div className="input-with-icon">
                  {channel === 'mobile' ? <Phone size={18} className="field-icon" /> : <Mail size={18} className="field-icon" />}
                  <input
                    id="reset-identifier"
                    type="text"
                    className={`form-control field-input ${fieldErrors.identifier ? 'input-error' : ''}`}
                    placeholder="Enter email or mobile number"
                    value={identifier}
                    onChange={(e) => {
                      const val = e.target.value;
                      setIdentifier(val);
                      if (!val.includes('@') && /^\+?\d{3,}/.test(val.trim())) {
                        setChannel('mobile');
                      } else if (val.includes('@')) {
                        setChannel('email');
                      }
                      setFieldErrors({});
                    }}
                    required
                  />
                </div>
                {fieldErrors.identifier && <span className="field-error-text">{fieldErrors.identifier}</span>}
              </div>

              <div className="form-group-field">
                <label className="input-label">
                  Send OTP via<RequiredMark />
                </label>
                <div className="auth-two-col">
                  <button
                    type="button"
                    className={`btn ${channel === 'email' ? 'btn-primary' : 'btn-secondary'}`}
                    onClick={() => setChannel('email')}
                  >
                    <Mail size={16} />
                    <span>Email OTP</span>
                  </button>
                  <button
                    type="button"
                    className={`btn ${channel === 'mobile' ? 'btn-primary' : 'btn-secondary'}`}
                    onClick={() => setChannel('mobile')}
                  >
                    <Phone size={16} />
                    <span>Mobile SMS OTP</span>
                  </button>
                </div>
              </div>

              <button
                type="submit"
                className="btn btn-primary btn-block auth-submit-btn"
                disabled={loading}
              >
                <Send size={16} />
                <span>{loading ? 'Sending OTP...' : 'Send Reset OTP'}</span>
              </button>
            </form>
          ) : (
            <form onSubmit={handleResetSubmit} className="auth-form-body" noValidate>
              <div className="form-group-field">
                <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: '6px' }}>
                  <label className="input-label" style={{ marginBottom: 0 }}>
                    Verification OTP<RequiredMark />
                  </label>
                  <button
                    type="button"
                    className="forgot-link-btn"
                    disabled={cooldown > 0 || loading}
                    onClick={sendResetOtpRequest}
                    style={{ fontSize: '12px' }}
                  >
                    {cooldown > 0 ? `Resend in ${cooldown}s` : 'Resend OTP'}
                  </button>
                </div>
                <OtpDigitInput
                  idPrefix="reset-otp"
                  value={otpCode}
                  onChange={(val) => {
                    setOtpCode(val);
                    setFieldErrors(prev => ({ ...prev, otpCode: '' }));
                  }}
                  disabled={loading}
                  ariaLabel="Password reset OTP"
                />
                {fieldErrors.otpCode && <span className="field-error-text">{fieldErrors.otpCode}</span>}
              </div>

              <div className="form-group-field">
                <label className="input-label" htmlFor="reset-new-password">
                  New Password<RequiredMark />
                </label>
                <div className="input-with-icon">
                  <Lock size={18} className="field-icon" />
                  <input
                    id="reset-new-password"
                    type={showNewPassword ? 'text' : 'password'}
                    className={`form-control field-input password-input ${fieldErrors.newPassword ? 'input-error' : ''}`}
                    placeholder="Min 8 chars (letters & numbers)"
                    value={newPassword}
                    onChange={(e) => {
                      setNewPassword(e.target.value);
                      setFieldErrors(prev => ({ ...prev, newPassword: '' }));
                    }}
                    required
                  />
                  <button
                    type="button"
                    className="toggle-password-btn"
                    onClick={() => setShowNewPassword(prev => !prev)}
                    aria-label={showNewPassword ? 'Hide password' : 'Show password'}
                  >
                    {showNewPassword ? <EyeOff size={18} /> : <Eye size={18} />}
                  </button>
                </div>
                {fieldErrors.newPassword && <span className="field-error-text">{fieldErrors.newPassword}</span>}
              </div>

              <div className="form-group-field">
                <label className="input-label" htmlFor="reset-confirm-password">
                  Confirm New Password<RequiredMark />
                </label>
                <div className="input-with-icon">
                  <Lock size={18} className="field-icon" />
                  <input
                    id="reset-confirm-password"
                    type={showConfirmPassword ? 'text' : 'password'}
                    className={`form-control field-input password-input ${fieldErrors.confirmPassword ? 'input-error' : ''}`}
                    placeholder="Confirm new password"
                    value={confirmPassword}
                    onChange={(e) => {
                      setConfirmPassword(e.target.value);
                      setFieldErrors(prev => ({ ...prev, confirmPassword: '' }));
                    }}
                    required
                  />
                  <button
                    type="button"
                    className="toggle-password-btn"
                    onClick={() => setShowConfirmPassword(prev => !prev)}
                    aria-label={showConfirmPassword ? 'Hide confirm password' : 'Show confirm password'}
                  >
                    {showConfirmPassword ? <EyeOff size={18} /> : <Eye size={18} />}
                  </button>
                </div>
                {fieldErrors.confirmPassword && (
                  <span className="field-error-text">{fieldErrors.confirmPassword}</span>
                )}
              </div>

              <button
                type="submit"
                className="btn btn-primary btn-block auth-submit-btn"
                disabled={loading || otpCode.length !== 6}
              >
                <CheckCircle2 size={17} />
                <span>{loading ? 'Updating Password...' : 'Reset Password'}</span>
              </button>

              <button
                type="button"
                className="btn btn-secondary btn-block"
                onClick={() => setStep('request')}
              >
                Change Email / Mobile or Delivery Channel
              </button>
            </form>
          )}

          <div className="auth-switch-footer">
            Remembered your password?
            <button
              type="button"
              className="auth-switch-link"
              onClick={() => setCurrentPage('login')}
            >
              Back to Login
            </button>
          </div>
        </div>
      </div>
    </div>
  );
};
