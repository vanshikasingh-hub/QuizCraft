import React, { useState, useEffect } from 'react';
import { useQuiz } from '../../context/QuizContext';
import { apiRequest } from '../../api/client';
import { AuthBrandPanel, RequiredMark, OtpDigitInput } from './AuthShared';
import {
  User,
  Mail,
  Phone,
  Lock,
  Eye,
  EyeOff,
  AlertCircle,
  CheckCircle2,
  UserPlus,
  KeyRound,
  Pencil
} from 'lucide-react';
import './AuthPage.css';

export const SignupPage = () => {
  const { setCurrentPage, completeLoginSession, showToast } = useQuiz();

  const [step, setStep] = useState('form'); // 'form' | 'verify'
  const [formData, setFormData] = useState({
    name: '',
    email: '',
    mobile: '',
    password: '',
    confirmPassword: ''
  });
  const [showPassword, setShowPassword] = useState(false);
  const [showConfirmPassword, setShowConfirmPassword] = useState(false);
  const [fieldErrors, setFieldErrors] = useState({});
  const [serverError, setServerError] = useState('');
  const [loading, setLoading] = useState(false);

  const [verificationState, setVerificationState] = useState(null);
  const [emailOtp, setEmailOtp] = useState('');
  const [mobileOtp, setMobileOtp] = useState('');
  const [verifyingChannel, setVerifyingChannel] = useState('');
  const [resendingChannel, setResendingChannel] = useState('');
  const [resendCooldown, setResendCooldown] = useState({ email: 0, mobile: 0 });

  // Edit contact inline state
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

  const validateForm = () => {
    const errs = {};
    if (!formData.name.trim() || formData.name.trim().length < 2) {
      errs.name = 'Full name is required (minimum 2 characters).';
    }
    if (!formData.email.trim()) {
      errs.email = 'Email address is required.';
    } else if (!/^[^\s@]+@[^\s@]+\.[^\s@]{2,}$/.test(formData.email.trim())) {
      errs.email = 'Please enter a valid email address.';
    }
    const cleanPhone = formData.mobile.replace(/[\s()-]/g, '');
    const digits = cleanPhone.replace(/^\+/, '');
    if (!digits) {
      errs.mobile = 'Mobile number is required.';
    } else if (!/^\d{10,15}$/.test(digits)) {
      errs.mobile = 'Please enter a valid 10-digit Indian mobile number (with or without +91).';
    } else if (digits.length === 10 && !/^[6-9]\d{9}$/.test(digits)) {
      errs.mobile = 'Indian 10-digit mobile numbers must start with 6, 7, 8, or 9.';
    }
    if (!formData.password) {
      errs.password = 'Password is required.';
    } else if (formData.password.length < 8 || !/[A-Za-z]/.test(formData.password) || !/\d/.test(formData.password)) {
      errs.password = 'Password must be 8+ characters with at least 1 letter and 1 number.';
    }
    if (!formData.confirmPassword) {
      errs.confirmPassword = 'Please confirm your password.';
    } else if (formData.password !== formData.confirmPassword) {
      errs.confirmPassword = 'Passwords do not match.';
    }

    setFieldErrors(errs);
    return Object.keys(errs).length === 0;
  };

  const handleSignupSubmit = async (e) => {
    e.preventDefault();
    setServerError('');
    if (!validateForm()) return;

    setLoading(true);
    try {
      const res = await apiRequest('/auth/signup', {
        method: 'POST',
        body: JSON.stringify({
          name: formData.name.trim(),
          email: formData.email.trim(),
          mobile: formData.mobile.trim(),
          password: formData.password,
          confirmPassword: formData.confirmPassword
        })
      });

      setVerificationState({
        userId: res.userId,
        email: res.email,
        mobile: res.mobile,
        maskedEmail: res.maskedEmail || res.email,
        maskedMobile: res.maskedMobile || res.mobile,
        emailVerified: false,
        mobileVerified: false,
        otpDelivery: res.otpDelivery || {}
      });
      setStep('verify');
      setResendCooldown({
        email: res.otpDelivery?.email?.sent ? (res.otpDelivery.email.cooldownSeconds || 60) : 0,
        mobile: res.otpDelivery?.mobile?.sent ? (res.otpDelivery.mobile.cooldownSeconds || 60) : 0
      });
      showToast(res.message, 'success');
    } catch (err) {
      if (err.data?.userId && err.data?.otpDelivery) {
        setVerificationState({
          userId: err.data.userId,
          email: err.data.email,
          mobile: err.data.mobile,
          maskedEmail: err.data.maskedEmail || err.data.email,
          maskedMobile: err.data.maskedMobile || err.data.mobile,
          emailVerified: false,
          mobileVerified: false,
          otpDelivery: err.data.otpDelivery
        });
        setStep('verify');
      }
      setServerError(err.message || 'Could not create account.');
    } finally {
      setLoading(false);
    }
  };

  const handleVerifyChannelOtp = async (channel) => {
    if (!verificationState) return;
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
          userId: verificationState.userId,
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

      setVerificationState(prev => ({
        ...prev,
        emailVerified: res.emailVerified,
        mobileVerified: res.mobileVerified
      }));
      showToast(res.message, 'success');
    } catch (err) {
      setServerError(err.message || 'Invalid OTP code.');
    } finally {
      setVerifyingChannel('');
    }
  };

  const handleResendOtp = async (channel) => {
    if (!verificationState || resendCooldown[channel] > 0) return;
    setServerError('');
    setResendingChannel(channel);
    try {
      const res = await apiRequest('/auth/send-otp', {
        method: 'POST',
        body: JSON.stringify({
          userId: verificationState.userId,
          channel,
          purpose: channel === 'email' ? 'signup_email' : 'signup_mobile'
        })
      });

      setVerificationState(prev => ({
        ...prev,
        otpDelivery: {
          ...prev.otpDelivery,
          [channel]: {
            sent: true,
            channel: res.deliveryChannel,
            cooldownSeconds: res.cooldownSeconds
          }
        }
      }));
      setResendCooldown(prev => ({ ...prev, [channel]: res.cooldownSeconds || 60 }));
      showToast(res.message, 'success');
    } catch (err) {
      if (err.data?.retryAfterSeconds) {
        setResendCooldown(prev => ({ ...prev, [channel]: err.data.retryAfterSeconds }));
      }
      setServerError(err.message || 'Failed to resend OTP.');
    } finally {
      setResendingChannel('');
    }
  };

  const handleSaveEditedContact = async (channel) => {
    if (!verificationState || !editContactValue.trim()) return;
    setServerError('');
    setSavingContact(true);
    try {
      const res = await apiRequest('/auth/update-pending-contact', {
        method: 'POST',
        body: JSON.stringify({
          userId: verificationState.userId,
          channel,
          value: editContactValue.trim()
        })
      });

      setVerificationState(prev => ({
        ...prev,
        ...(channel === 'email'
          ? { email: res.email, maskedEmail: res.maskedEmail, emailVerified: false }
          : { mobile: res.mobile, maskedMobile: res.maskedMobile, mobileVerified: false }),
        otpDelivery: {
          ...prev.otpDelivery,
          [channel]: { sent: true, channel: res.deliveryChannel }
        }
      }));
      setFormData(prev => ({ ...prev, [channel]: channel === 'email' ? res.email : res.mobile }));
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
          headline="Create your verified student account."
          subline="Track quiz mastery, inspect detailed explanations, and retain all your practice history securely."
        />

        <div className="auth-form-panel">
          {step === 'form' ? (
            <>
              <div className="auth-form-header">
                <h1 className="auth-heading">Create Student Account</h1>
                <p className="auth-subheading">
                  Complete the fields below. Fields marked with <RequiredMark /> are mandatory.
                </p>
              </div>

              {serverError && (
                <div className="auth-error-banner" role="alert">
                  <AlertCircle size={18} style={{ flexShrink: 0, marginTop: '1px' }} />
                  <span>{serverError}</span>
                </div>
              )}

              <form onSubmit={handleSignupSubmit} className="auth-form-body" noValidate>
                <div className="form-group-field">
                  <label className="input-label" htmlFor="signup-name">
                    Full Name<RequiredMark />
                  </label>
                  <div className="input-with-icon">
                    <User size={18} className="field-icon" />
                    <input
                      id="signup-name"
                      type="text"
                      className={`form-control field-input ${fieldErrors.name ? 'input-error' : ''}`}
                      placeholder="Enter your full name"
                      value={formData.name}
                      onChange={(e) => {
                        setFormData({ ...formData, name: e.target.value });
                        setFieldErrors(prev => ({ ...prev, name: '' }));
                      }}
                      required
                    />
                  </div>
                  {fieldErrors.name && <span className="field-error-text">{fieldErrors.name}</span>}
                </div>

                <div className="auth-two-col">
                  <div className="form-group-field">
                    <label className="input-label" htmlFor="signup-email">
                      Email Address<RequiredMark />
                    </label>
                    <div className="input-with-icon">
                      <Mail size={18} className="field-icon" />
                      <input
                        id="signup-email"
                        type="email"
                        className={`form-control field-input ${fieldErrors.email ? 'input-error' : ''}`}
                        placeholder="you@example.com"
                        value={formData.email}
                        onChange={(e) => {
                          setFormData({ ...formData, email: e.target.value });
                          setFieldErrors(prev => ({ ...prev, email: '' }));
                        }}
                        required
                      />
                    </div>
                    {fieldErrors.email && <span className="field-error-text">{fieldErrors.email}</span>}
                  </div>

                  <div className="form-group-field">
                    <label className="input-label" htmlFor="signup-mobile">
                      Mobile Number (+91)<RequiredMark />
                    </label>
                    <div className="input-with-icon">
                      <Phone size={18} className="field-icon" />
                      <input
                        id="signup-mobile"
                        type="tel"
                        className={`form-control field-input ${fieldErrors.mobile ? 'input-error' : ''}`}
                        placeholder="10-digit mobile (e.g. 9876543210)"
                        value={formData.mobile}
                        onChange={(e) => {
                          setFormData({ ...formData, mobile: e.target.value });
                          setFieldErrors(prev => ({ ...prev, mobile: '' }));
                        }}
                        required
                      />
                    </div>
                    {fieldErrors.mobile && <span className="field-error-text">{fieldErrors.mobile}</span>}
                  </div>
                </div>

                <div className="form-group-field">
                  <label className="input-label" htmlFor="signup-password">
                    Password<RequiredMark />
                  </label>
                  <div className="input-with-icon">
                    <Lock size={18} className="field-icon" />
                    <input
                      id="signup-password"
                      type={showPassword ? 'text' : 'password'}
                      className={`form-control field-input password-input ${fieldErrors.password ? 'input-error' : ''}`}
                      placeholder="Min 8 chars (letters & numbers)"
                      value={formData.password}
                      onChange={(e) => {
                        setFormData({ ...formData, password: e.target.value });
                        setFieldErrors(prev => ({ ...prev, password: '' }));
                      }}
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
                  {fieldErrors.password && <span className="field-error-text">{fieldErrors.password}</span>}
                </div>

                <div className="form-group-field">
                  <label className="input-label" htmlFor="signup-confirm-password">
                    Confirm Password<RequiredMark />
                  </label>
                  <div className="input-with-icon">
                    <Lock size={18} className="field-icon" />
                    <input
                      id="signup-confirm-password"
                      type={showConfirmPassword ? 'text' : 'password'}
                      className={`form-control field-input password-input ${fieldErrors.confirmPassword ? 'input-error' : ''}`}
                      placeholder="Re-enter your password"
                      value={formData.confirmPassword}
                      onChange={(e) => {
                        setFormData({ ...formData, confirmPassword: e.target.value });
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
                  disabled={loading}
                >
                  <UserPlus size={17} />
                  <span>{loading ? 'Sending Verification OTPs...' : 'Sign Up & Send Verification OTPs'}</span>
                </button>
              </form>

              <div className="auth-switch-footer">
                Already have an account?
                <button
                  type="button"
                  className="auth-switch-link"
                  onClick={() => setCurrentPage('login')}
                >
                  Log In
                </button>
              </div>
            </>
          ) : (
            <>
              <div className="auth-form-header">
                <h1 className="auth-heading">Verify Email &amp; Mobile</h1>
                <p className="auth-subheading">
                  Enter the 6-digit OTPs sent to your registered email address and mobile number (valid for 5 minutes).
                </p>
              </div>

              {serverError && (
                <div className="auth-error-banner" role="alert">
                  <AlertCircle size={18} style={{ flexShrink: 0, marginTop: '1px' }} />
                  <span>{serverError}</span>
                </div>
              )}

              <div className="otp-verification-stack">
                {/* Email OTP Card */}
                <div className={`otp-channel-card ${verificationState?.emailVerified ? 'otp-verified' : ''}`}>
                  <div className="otp-channel-header">
                    <div className="otp-channel-title">
                      <Mail size={16} />
                      <span>Email OTP Verification<RequiredMark /></span>
                    </div>
                    <span className={`badge ${verificationState?.emailVerified ? 'badge-verified' : 'badge-pending'}`}>
                      {verificationState?.emailVerified ? 'Verified' : 'Pending'}
                    </span>
                  </div>

                  <div className="otp-target-hint" style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', gap: '8px' }}>
                    <span>Destination: <strong>{verificationState?.maskedEmail || verificationState?.email}</strong></span>
                    {!verificationState?.emailVerified && editingChannel !== 'email' && (
                      <button
                        type="button"
                        className="forgot-link-btn"
                        style={{ display: 'inline-flex', alignItems: 'center', gap: '4px', fontSize: '12px' }}
                        onClick={() => {
                          setEditingChannel('email');
                          setEditContactValue(verificationState?.email || '');
                        }}
                      >
                        <Pencil size={12} /> Change Email
                      </button>
                    )}
                  </div>

                  {editingChannel === 'email' && !verificationState?.emailVerified && (
                    <div className="otp-edit-contact-row">
                      <input
                        type="email"
                        className="form-control"
                        value={editContactValue}
                        onChange={(e) => setEditContactValue(e.target.value)}
                        placeholder="Enter corrected email"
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

                  {!verificationState?.emailVerified && (
                    <>
                      {verificationState?.otpDelivery?.email?.sent === false && (
                        <div className="otp-delivery-error" role="alert">
                          {verificationState.otpDelivery.email.error}
                        </div>
                      )}
                      <div className="otp-input-row">
                        <OtpDigitInput
                          idPrefix="signup-email-otp"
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
                            onClick={() => handleResendOtp('email')}
                          >
                            {resendingChannel === 'email'
                              ? 'Sending...'
                              : resendCooldown.email > 0
                              ? `Resend Email OTP in ${resendCooldown.email}s`
                              : 'Resend Email OTP'}
                          </button>
                          <button
                            type="button"
                            className="btn btn-primary btn-sm"
                            disabled={verifyingChannel === 'email' || emailOtp.length !== 6}
                            onClick={() => handleVerifyChannelOtp('email')}
                          >
                            <KeyRound size={14} />
                            <span>{verifyingChannel === 'email' ? 'Verifying...' : 'Verify Email'}</span>
                          </button>
                        </div>
                      </div>
                    </>
                  )}
                </div>

                {/* Mobile OTP Card */}
                <div className={`otp-channel-card ${verificationState?.mobileVerified ? 'otp-verified' : ''}`}>
                  <div className="otp-channel-header">
                    <div className="otp-channel-title">
                      <Phone size={16} />
                      <span>Mobile OTP Verification<RequiredMark /></span>
                    </div>
                    <span className={`badge ${verificationState?.mobileVerified ? 'badge-verified' : 'badge-pending'}`}>
                      {verificationState?.mobileVerified ? 'Verified' : 'Pending'}
                    </span>
                  </div>

                  <div className="otp-target-hint" style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', gap: '8px' }}>
                    <span>Destination: <strong>{verificationState?.maskedMobile || verificationState?.mobile}</strong></span>
                    {!verificationState?.mobileVerified && editingChannel !== 'mobile' && (
                      <button
                        type="button"
                        className="forgot-link-btn"
                        style={{ display: 'inline-flex', alignItems: 'center', gap: '4px', fontSize: '12px' }}
                        onClick={() => {
                          setEditingChannel('mobile');
                          setEditContactValue(verificationState?.mobile || '');
                        }}
                      >
                        <Pencil size={12} /> Change Mobile
                      </button>
                    )}
                  </div>

                  {editingChannel === 'mobile' && !verificationState?.mobileVerified && (
                    <div className="otp-edit-contact-row">
                      <input
                        type="tel"
                        className="form-control"
                        value={editContactValue}
                        onChange={(e) => setEditContactValue(e.target.value)}
                        placeholder="Enter corrected mobile (+91...)"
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

                  {!verificationState?.mobileVerified && (
                    <>
                      {verificationState?.otpDelivery?.mobile?.sent === false && (
                        <div className="otp-delivery-error" role="alert">
                          {verificationState.otpDelivery.mobile.error}
                        </div>
                      )}
                      <div className="otp-input-row">
                        <OtpDigitInput
                          idPrefix="signup-mobile-otp"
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
                            onClick={() => handleResendOtp('mobile')}
                          >
                            {resendingChannel === 'mobile'
                              ? 'Sending...'
                              : resendCooldown.mobile > 0
                              ? `Resend SMS OTP in ${resendCooldown.mobile}s`
                              : 'Resend SMS OTP'}
                          </button>
                          <button
                            type="button"
                            className="btn btn-primary btn-sm"
                            disabled={verifyingChannel === 'mobile' || mobileOtp.length !== 6}
                            onClick={() => handleVerifyChannelOtp('mobile')}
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
                Need to edit account details?
                <button
                  type="button"
                  className="auth-switch-link"
                  onClick={() => setStep('form')}
                >
                  Back to Signup Form
                </button>
              </div>
            </>
          )}
        </div>
      </div>
    </div>
  );
};
