import React, { useRef } from 'react';
import { GraduationCap, ShieldCheck, CheckCircle2, ArrowLeft } from 'lucide-react';
import { useQuiz } from '../../context/QuizContext';

export const RequiredMark = () => (
  <span className="required-asterisk" aria-hidden="true"> *</span>
);

export const OtpDigitInput = ({
  idPrefix = 'otp',
  value = '',
  onChange,
  disabled = false,
  ariaLabel = '6-digit verification code'
}) => {
  const inputRefs = useRef([]);
  const digits = Array.from({ length: 6 }, (_, i) => value[i] || '');

  const updateAt = (index, char) => {
    const next = [...digits];
    next[index] = char;
    onChange(next.join(''));
  };

  const handleChange = (index, e) => {
    const raw = e.target.value.replace(/\D/g, '');
    if (!raw) {
      updateAt(index, '');
      return;
    }

    if (raw.length > 1) {
      const pasted = raw.slice(0, 6);
      onChange(pasted);
      const targetIdx = Math.min(5, pasted.length - 1);
      inputRefs.current[targetIdx]?.focus();
      return;
    }

    updateAt(index, raw);
    if (index < 5) {
      inputRefs.current[index + 1]?.focus();
    }
  };

  const handleKeyDown = (index, e) => {
    if (e.key === 'Backspace') {
      if (digits[index]) {
        updateAt(index, '');
      } else if (index > 0) {
        updateAt(index - 1, '');
        inputRefs.current[index - 1]?.focus();
      }
      e.preventDefault();
    } else if (e.key === 'ArrowLeft' && index > 0) {
      inputRefs.current[index - 1]?.focus();
    } else if (e.key === 'ArrowRight' && index < 5) {
      inputRefs.current[index + 1]?.focus();
    }
  };

  const handlePaste = (e) => {
    e.preventDefault();
    const pasted = (e.clipboardData.getData('text') || '').replace(/\D/g, '').slice(0, 6);
    if (!pasted) return;
    onChange(pasted);
    const targetIdx = Math.min(5, pasted.length - 1);
    inputRefs.current[targetIdx]?.focus();
  };

  return (
    <div className="otp-boxes-group" role="group" aria-label={ariaLabel}>
      {digits.map((digit, idx) => (
        <input
          key={idx}
          id={`${idPrefix}-${idx}`}
          ref={(el) => {
            inputRefs.current[idx] = el;
          }}
          type="text"
          inputMode="numeric"
          autoComplete={idx === 0 ? 'one-time-code' : 'off'}
          maxLength={6}
          disabled={disabled}
          value={digit}
          onChange={(e) => handleChange(idx, e)}
          onKeyDown={(e) => handleKeyDown(idx, e)}
          onPaste={handlePaste}
          aria-label={`${ariaLabel} digit ${idx + 1}`}
          className="form-control otp-digit-box"
        />
      ))}
    </div>
  );
};

export const AuthBrandPanel = ({ headline, subline }) => {
  const { setCurrentPage } = useQuiz();

  return (
    <div className="auth-brand-panel">
      <div>
        <div
          className="brand-header-auth"
          onClick={() => setCurrentPage('landing')}
          role="button"
          tabIndex={0}
          style={{ cursor: 'pointer' }}
        >
          <div className="brand-logo-badge">
            <GraduationCap size={26} />
          </div>
          <div className="brand-title-auth">QuizCraft</div>
        </div>

        <h2 className="brand-hero-tagline">{headline}</h2>
        <p className="brand-hero-subcopy">{subline}</p>
      </div>

      <div className="auth-highlights-list">
        <div className="auth-highlight-item">
          <CheckCircle2 size={18} className="highlight-check-icon" />
          <span>130+ verified MCQs across Data Structures &amp; C</span>
        </div>
        <div className="auth-highlight-item">
          <CheckCircle2 size={18} className="highlight-check-icon" />
          <span>Topic-wise, time-wise &amp; attempt-level analytics</span>
        </div>
        <div className="auth-highlight-item">
          <ShieldCheck size={18} className="highlight-check-icon" />
          <span>Verified student accounts with persistent progress</span>
        </div>
      </div>

      <button
        type="button"
        className="auth-back-home-btn"
        onClick={() => setCurrentPage('landing')}
      >
        <ArrowLeft size={15} />
        <span>Back to Home</span>
      </button>
    </div>
  );
};
