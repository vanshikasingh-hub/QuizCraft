import React, { useState, useEffect } from 'react';
import { useQuiz } from '../../context/QuizContext';
import {
  Clock,
  ChevronLeft,
  ChevronRight,
  Flag,
  CheckCircle,
  XCircle,
  HelpCircle,
  ExternalLink,
  RotateCcw
} from 'lucide-react';
import './ActiveQuizPage.css';

export const ActiveQuizPage = () => {
  const {
    activeQuiz,
    setActiveQuiz,
    selectAnswer,
    toggleMarkForReview,
    goToQuestion,
    submitQuiz,
    setCurrentPage,
    showToast
  } = useQuiz();

  const [showConfirmModal, setShowConfirmModal] = useState(false);

  // Countdown Timer
  useEffect(() => {
    if (!activeQuiz) return;

    const timer = setInterval(() => {
      setActiveQuiz((prev) => {
        if (!prev) return null;
        if (prev.timeRemaining <= 1) {
          clearInterval(timer);
          showToast('Time expired! Submitting your test automatically.', 'warning');
          submitQuiz();
          return { ...prev, timeRemaining: 0 };
        }
        return {
          ...prev,
          timeRemaining: prev.timeRemaining - 1
        };
      });
    }, 1000);

    return () => clearInterval(timer);
  }, [activeQuiz ? true : false, setActiveQuiz, showToast, submitQuiz]);

  // If no active quiz, redirect to setup
  if (!activeQuiz) {
    return (
      <div className="no-active-quiz-wrap">
        <div className="qc-card no-quiz-card">
          <h3>No active quiz session found</h3>
          <p>Please select a topic and start a new quiz to begin practicing.</p>
          <button
            className="btn btn-primary"
            onClick={() => setCurrentPage('setup')}
          >
            Go to Quiz Setup
          </button>
        </div>
      </div>
    );
  }

  const {
    questions,
    currentIndex,
    answers,
    markedForReview,
    timeRemaining,
    topic,
    mode
  } = activeQuiz;

  const currentQ = questions[currentIndex] || questions[0];
  const selectedOptionIndex = answers[currentQ.id];
  const isMarked = markedForReview[currentQ.id];
  const isPracticeMode = mode === 'Practice';
  const hasAnsweredCurrent = selectedOptionIndex !== undefined;

  // Format time remaining MM:SS
  const formatTime = (secs) => {
    const m = Math.floor(secs / 60);
    const s = secs % 60;
    return `${m.toString().padStart(2, '0')}:${s.toString().padStart(2, '0')}`;
  };

  const handleClearAnswer = () => {
    setActiveQuiz((prev) => {
      const newAnswers = { ...prev.answers };
      delete newAnswers[currentQ.id];
      return { ...prev, answers: newAnswers };
    });
  };

  const answeredCount = Object.keys(answers).length;
  const isLastQuestion = currentIndex === questions.length - 1;

  return (
    <div className="active-quiz-page-container">
      {/* Top Header Bar */}
      <header className="active-quiz-topbar">
        <div className="topbar-left-meta">
          <h2 className="quiz-session-title">
            {topic} {mode === 'Timed Mock Test' ? 'Mock Test' : 'Quiz'}
          </h2>
          <div className="quiz-session-subline">
            <span className="topic-tag">Topic: {topic}</span>
            <span className="dot-divider">•</span>
            <span className="mode-tag">{mode}</span>
          </div>
        </div>

        <div className="topbar-center-progress">
          <span className="progress-text-label">
            Question {currentIndex + 1} of {questions.length}
          </span>
          <div className="topbar-progress-track">
            <div
              className="topbar-progress-bar"
              style={{ width: `${((currentIndex + 1) / questions.length) * 100}%` }}
            />
          </div>
        </div>

        <div className="topbar-right-timer">
          <div className={`timer-pill ${timeRemaining < 120 ? 'timer-warning' : ''}`}>
            <Clock size={16} />
            <span className="timer-countdown">{formatTime(timeRemaining)}</span>
          </div>
        </div>
      </header>

      {/* Main Two-Column Content */}
      <div className="active-quiz-main-grid">
        {/* Left Column: Question Area */}
        <div className="question-workspace-area">
          <div className="qc-card question-detail-card">
            {/* Question Header & Title */}
            <div className="question-card-header">
              <div className="question-number-badge">
                Q{currentIndex + 1}
              </div>
              <div className="question-card-meta">
                <span className="badge badge-neutral">{currentQ.difficulty || 'Medium'}</span>
                {isMarked && (
                  <span className="badge badge-pending">
                    <Flag size={11} fill="currentColor" /> Marked for Review
                  </span>
                )}
              </div>
            </div>

            {/* Question Text */}
            <h3 className="question-prompt-text">{currentQ.question}</h3>

            {/* Code Snippet Box */}
            {currentQ.codeSnippet && (
              <div className="code-snippet-box">
                <div className="code-snippet-header">
                  <span className="code-lang-label">C Language</span>
                  <span className="code-dot-group">
                    <span className="code-dot dot-red"></span>
                    <span className="code-dot dot-yellow"></span>
                    <span className="code-dot dot-green"></span>
                  </span>
                </div>
                <pre className="code-snippet-content">
                  <code>{currentQ.codeSnippet}</code>
                </pre>
              </div>
            )}

            {/* Multiple Choice Options */}
            <div className="options-selection-group">
              {currentQ.options.map((optionText, optIdx) => {
                const isSelected = selectedOptionIndex === optIdx;
                let optionStyleClass = '';

                // Practice mode instant feedback
                if (isPracticeMode && hasAnsweredCurrent) {
                  if (optIdx === currentQ.correctAnswerIndex) {
                    optionStyleClass = 'option-correct';
                  } else if (isSelected && optIdx !== currentQ.correctAnswerIndex) {
                    optionStyleClass = 'option-incorrect';
                  }
                } else if (isSelected) {
                  optionStyleClass = 'option-selected';
                }

                return (
                  <button
                    key={optIdx}
                    type="button"
                    className={`option-choice-btn ${optionStyleClass}`}
                    onClick={() => selectAnswer(currentQ.id, optIdx)}
                  >
                    <div className="option-radio-indicator">
                      {String.fromCharCode(65 + optIdx)}
                    </div>
                    <span className="option-choice-text">{optionText}</span>
                    {isPracticeMode && hasAnsweredCurrent && (
                      <span className="option-feedback-icon">
                        {optIdx === currentQ.correctAnswerIndex && (
                          <CheckCircle size={18} className="text-success" />
                        )}
                        {isSelected && optIdx !== currentQ.correctAnswerIndex && (
                          <XCircle size={18} className="text-error" />
                        )}
                      </span>
                    )}
                  </button>
                );
              })}
            </div>

            {/* Practice Mode Instant Explanation */}
            {isPracticeMode && hasAnsweredCurrent && (
              <div className="practice-explanation-card">
                <div className="explanation-title">
                  <HelpCircle size={16} />
                  <span>Explanation & Source Attribution</span>
                </div>
                <p className="explanation-text">
                  {currentQ.explanation || 'No explanation provided by source.'}
                </p>
                <div className="source-attribution-row">
                  <span className="source-tag-name">
                    Source: {currentQ.source}
                  </span>
                  {currentQ.sourceUrl && currentQ.sourceUrl !== '#' && (
                    <a
                      href={currentQ.sourceUrl}
                      target="_blank"
                      rel="noopener noreferrer"
                      className="source-ext-link"
                    >
                      <span>Original Link</span>
                      <ExternalLink size={12} />
                    </a>
                  )}
                </div>
              </div>
            )}

            {/* Bottom Controls */}
            <div className="question-actions-bar">
              <div className="actions-left-group">
                <button
                  type="button"
                  className="btn btn-secondary btn-sm"
                  onClick={() => goToQuestion(currentIndex - 1)}
                  disabled={currentIndex === 0}
                >
                  <ChevronLeft size={16} />
                  <span>Previous</span>
                </button>

                <button
                  type="button"
                  className={`btn btn-sm ${isMarked ? 'btn-primary' : 'btn-secondary'}`}
                  onClick={() => toggleMarkForReview(currentQ.id)}
                >
                  <Flag size={14} fill={isMarked ? 'currentColor' : 'none'} />
                  <span>{isMarked ? 'Marked' : 'Mark for Review'}</span>
                </button>

                {hasAnsweredCurrent && !isPracticeMode && (
                  <button
                    type="button"
                    className="btn btn-secondary btn-sm text-muted"
                    onClick={handleClearAnswer}
                    title="Clear selected option"
                  >
                    <RotateCcw size={13} />
                    <span>Clear</span>
                  </button>
                )}
              </div>

              <div className="actions-right-group">
                {isLastQuestion ? (
                  <button
                    type="button"
                    className="btn btn-primary"
                    onClick={() => setShowConfirmModal(true)}
                  >
                    <span>Submit Quiz</span>
                    <CheckCircle size={16} />
                  </button>
                ) : (
                  <button
                    type="button"
                    className="btn btn-primary"
                    onClick={() => goToQuestion(currentIndex + 1)}
                  >
                    <span>Next</span>
                    <ChevronRight size={16} />
                  </button>
                )}
              </div>
            </div>
          </div>
        </div>

        {/* Right Column: Question Navigator */}
        <aside className="question-navigator-sidebar" aria-label="Question Navigator">
          <div className="qc-card navigator-card">
            <div className="navigator-card-header">
              <h4 className="navigator-title">Question Navigator</h4>
              <span className="navigator-count-badge">
                {answeredCount}/{questions.length} Answered
              </span>
            </div>

            {/* Question numbers grid */}
            <div className="navigator-number-grid">
              {questions.map((q, idx) => {
                const isAnswered = answers[q.id] !== undefined;
                const isCur = idx === currentIndex;
                const isMkd = markedForReview[q.id];

                let pillClass = 'nav-pill-unanswered';
                if (isCur) pillClass = 'nav-pill-current';
                else if (isMkd) pillClass = 'nav-pill-marked';
                else if (isAnswered) pillClass = 'nav-pill-answered';

                return (
                  <button
                    key={q.id}
                    type="button"
                    className={`navigator-pill ${pillClass}`}
                    onClick={() => goToQuestion(idx)}
                    aria-label={`Go to question ${idx + 1}`}
                  >
                    {idx + 1}
                  </button>
                );
              })}
            </div>

            {/* Legend */}
            <div className="navigator-legend-list">
              <div className="legend-item">
                <span className="legend-dot dot-answered"></span>
                <span className="legend-label">Answered</span>
              </div>
              <div className="legend-item">
                <span className="legend-dot dot-current"></span>
                <span className="legend-label">Current</span>
              </div>
              <div className="legend-item">
                <span className="legend-dot dot-marked"></span>
                <span className="legend-label">Marked for Review</span>
              </div>
              <div className="legend-item">
                <span className="legend-dot dot-unanswered"></span>
                <span className="legend-label">Unanswered</span>
              </div>
            </div>

            {/* Navigator Finish Button */}
            <button
              type="button"
              className="btn btn-primary btn-block finish-quiz-btn"
              onClick={() => setShowConfirmModal(true)}
            >
              Finish & Submit Test
            </button>
          </div>
        </aside>
      </div>

      {/* Review Before Submit Modal */}
      {showConfirmModal && (
        <div className="modal-overlay" role="dialog" aria-modal="true" aria-labelledby="review-submit-heading">
          <div className="qc-card modal-content-box" style={{ maxWidth: '540px', width: '92%' }}>
            <h3 id="review-submit-heading" className="modal-heading">Review Before Submitting</h3>
            <p className="modal-body-text">
              You have answered <strong>{answeredCount}</strong> out of <strong>{questions.length}</strong> questions.
              {questions.length - answeredCount > 0 && (
                <span className="unanswered-warning-text">
                  {' '}({questions.length - answeredCount} unanswered)
                </span>
              )}
            </p>

            <div style={{ margin: '14px 0 18px', maxHeight: '220px', overflowY: 'auto', display: 'grid', gridTemplateColumns: 'repeat(auto-fill, minmax(96px, 1fr))', gap: '8px' }}>
              {questions.map((q, idx) => {
                const isAns = answers[q.id] !== undefined;
                const isMkd = Boolean(markedForReview[q.id]);
                const statusLabel = isMkd ? 'Marked' : isAns ? 'Answered' : 'Skipped';
                const statusBg = isMkd ? '#fffbeb' : isAns ? '#f0fdf4' : '#fef2f2';
                const statusBorder = isMkd ? '#fde68a' : isAns ? '#bbf7d0' : '#fecaca';
                const statusColor = isMkd ? '#b45309' : isAns ? '#15803d' : '#b91c1c';

                return (
                  <button
                    key={q.id}
                    type="button"
                    onClick={() => {
                      setShowConfirmModal(false);
                      goToQuestion(idx);
                    }}
                    style={{
                      padding: '8px',
                      borderRadius: '8px',
                      border: `1px solid ${statusBorder}`,
                      backgroundColor: statusBg,
                      color: statusColor,
                      fontSize: '12px',
                      fontWeight: 600,
                      cursor: 'pointer',
                      textAlign: 'center'
                    }}
                    title={`Jump to Question ${idx + 1}`}
                  >
                    <div>Q{idx + 1}</div>
                    <div style={{ fontSize: '11px', fontWeight: 500 }}>{statusLabel}</div>
                  </button>
                );
              })}
            </div>

            <div className="modal-actions-row">
              <button
                type="button"
                className="btn btn-secondary"
                onClick={() => setShowConfirmModal(false)}
              >
                Back to Quiz
              </button>
              <button
                type="button"
                className="btn btn-primary"
                onClick={() => {
                  setShowConfirmModal(false);
                  submitQuiz();
                }}
              >
                Confirm &amp; Submit
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
};
