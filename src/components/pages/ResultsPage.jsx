import React, { useState } from 'react';
import { useQuiz } from '../../context/QuizContext';
import {
  CheckCircle,
  XCircle,
  Clock,
  RotateCcw,
  BookOpen,
  Award,
  ChevronDown,
  ChevronUp,
  ExternalLink,
  HelpCircle,
  Sparkles
} from 'lucide-react';
import './ResultsPage.css';

export const ResultsPage = () => {
  const { lastResult, retakeQuiz, setCurrentPage } = useQuiz();
  const [showDetailedReview, setShowDetailedReview] = useState(true);
  const [expandedQuestionId, setExpandedQuestionId] = useState(null);

  const detailedReview = lastResult?.detailedReview || [];
  const topic = lastResult?.topic || '';

  // Compute genuine topic breakdown unconditionally at top
  const quizTopicBreakdown = React.useMemo(() => {
    if (!lastResult) return [];
    const map = {};
    for (const q of detailedReview) {
      const tName = q.topic || topic || 'General C';
      if (!map[tName]) {
        map[tName] = { name: tName, total: 0, correct: 0, attempted: 0 };
      }
      map[tName].total++;
      if (q.isAnswered) {
        map[tName].attempted++;
        if (q.isCorrect) map[tName].correct++;
      }
    }
    return Object.values(map).map(item => ({
      ...item,
      scorePct: item.total > 0 ? Math.round((item.correct / item.total) * 100) : 0,
      accuracyPct: item.attempted > 0 ? Math.round((item.correct / item.attempted) * 100) : 0
    }));
  }, [detailedReview, topic, lastResult]);

  if (!lastResult) {
    return (
      <div className="no-result-wrap">
        <div className="qc-card no-result-card">
          <Award size={36} className="text-primary mb-2" />
          <h3>No quiz results available to display</h3>
          <p>Complete a practice session or mock test to view detailed performance metrics.</p>
          <button className="btn btn-primary mt-3" onClick={() => setCurrentPage('setup')}>
            Start a Quiz
          </button>
        </div>
      </div>
    );
  }

  const {
    mode,
    score,
    scorePercentage = score,
    accuracy = 0,
    totalQuestions,
    attemptedCount = (lastResult.correctCount || 0) + (lastResult.incorrectCount || 0),
    correctCount,
    incorrectCount,
    unansweredCount = totalQuestions - attemptedCount,
    timeTakenSeconds
  } = lastResult;

  const formatTime = (secs = 0) => {
    const mins = Math.floor(secs / 60);
    const remainder = secs % 60;
    return `${mins.toString().padStart(2, '0')}:${remainder.toString().padStart(2, '0')}`;
  };

  const toggleExpand = (id) => {
    setExpandedQuestionId(prev => (prev === id ? null : id));
  };

  return (
    <div className="results-page-layout">
      {/* Page Header */}
      <div className="results-header-block">
        <h2 className="results-main-title">Quiz Results</h2>
        <p className="results-main-desc">
          Here's how you performed in your <strong>{topic}</strong> {mode}.
        </p>
      </div>

      {/* Top 3 Metric Cards */}
      <div className="results-top-metric-grid">
        {/* Card 1: Circular Score Card */}
        <div className="qc-card score-circle-card">
          <div className="score-ring-wrapper">
            <svg viewBox="0 0 100 100" className="score-ring-svg">
              <circle
                cx="50"
                cy="50"
                r="40"
                className="score-ring-bg"
                strokeWidth="8"
              />
              <circle
                cx="50"
                cy="50"
                r="40"
                className="score-ring-fill"
                strokeWidth="8"
                strokeDasharray={`${(scorePercentage / 100) * 251.2} 251.2`}
              />
            </svg>
            <div className="score-ring-center">
              <div className="score-percent-num">{scorePercentage}%</div>
              <div className="score-label-text">Score Percentage</div>
            </div>
          </div>
        </div>

        {/* Card 2: Question Breakdown */}
        <div className="qc-card breakdown-metric-card">
          <div className="breakdown-metric-row">
            <div className="metric-icon-wrap icon-green">
              <CheckCircle size={18} />
            </div>
            <div className="metric-text-group">
              <span className="metric-label">Correct Answers</span>
              <span className="metric-value text-success">{correctCount} / {totalQuestions}</span>
            </div>
          </div>

          <div className="breakdown-metric-row">
            <div className="metric-icon-wrap icon-red">
              <XCircle size={18} />
            </div>
            <div className="metric-text-group">
              <span className="metric-label">Incorrect Answers</span>
              <span className="metric-value text-error">{incorrectCount} / {totalQuestions}</span>
            </div>
          </div>

          {unansweredCount > 0 && (
            <div className="breakdown-metric-row">
              <div className="metric-icon-wrap icon-amber" style={{ backgroundColor: '#fffbeb', color: '#d97706', border: '1px solid #fde68a' }}>
                <HelpCircle size={18} />
              </div>
              <div className="metric-text-group">
                <span className="metric-label">Unanswered</span>
                <span className="metric-value" style={{ color: '#d97706' }}>{unansweredCount} / {totalQuestions}</span>
              </div>
            </div>
          )}

          <div className="breakdown-metric-row">
            <div className="metric-icon-wrap icon-purple" style={{ backgroundColor: '#f5f3ff', color: '#7c3aed', border: '1px solid #ddd6fe' }}>
              <Award size={18} />
            </div>
            <div className="metric-text-group">
              <span className="metric-label">Accuracy (on attempted)</span>
              <span className="metric-value" style={{ color: '#7c3aed' }}>
                {attemptedCount > 0 ? `${accuracy}%` : 'N/A (0 attempted)'}
              </span>
            </div>
          </div>

          <div className="breakdown-metric-row">
            <div className="metric-icon-wrap icon-blue">
              <Clock size={18} />
            </div>
            <div className="metric-text-group">
              <span className="metric-label">Time Taken</span>
              <span className="metric-value">{formatTime(timeTakenSeconds)}</span>
            </div>
          </div>
        </div>

        {/* Card 3: Key Takeaways */}
        <div className="qc-card takeaways-metric-card">
          <div className="takeaways-header">
            <Sparkles size={18} className="text-primary" />
            <span className="takeaways-title">Key Takeaways</span>
          </div>
          <p className="takeaways-body-text">
            {scorePercentage >= 80
              ? `Outstanding performance! You scored ${scorePercentage}% with ${accuracy}% accuracy in ${topic}. Ready to challenge Hard difficulty!`
              : scorePercentage >= 50
                ? `Good foundation in ${topic} (${scorePercentage}% score, ${accuracy}% accuracy). Review the questions you missed below to master pointer nuances.`
                : `Keep practicing! You scored ${scorePercentage}% in ${topic}. Review the detailed source explanations below to reinforce fundamental C concepts.`}
          </p>
          <div className="takeaways-footer-tag">
            <Award size={14} />
            <span>Verified Question Bank Standard</span>
          </div>
        </div>
      </div>

      {/* Action Buttons Row */}
      <div className="results-actions-bar">
        <button
          type="button"
          className="btn btn-secondary btn-lg"
          onClick={() => setShowDetailedReview(!showDetailedReview)}
        >
          <BookOpen size={18} />
          <span>{showDetailedReview ? 'Hide Answer Review' : 'Review Answers'}</span>
        </button>

        <button
          type="button"
          className="btn btn-primary btn-lg"
          onClick={() => retakeQuiz(lastResult)}
        >
          <RotateCcw size={18} />
          <span>Try Again</span>
        </button>
      </div>

      {/* Topic-wise Performance Bars */}
      <div className="qc-card topic-performance-card">
        <div className="topic-perf-header">
          <h3 className="section-title mb-0">Topic Performance (This Quiz)</h3>
          <span className="badge badge-primary">{topic}</span>
        </div>

        <div className="topic-perf-list">
          {quizTopicBreakdown.map((item, idx) => (
            <div key={idx} className="topic-perf-row">
              <div className="perf-info-line">
                <span className="perf-name">{item.name}</span>
                <span className="perf-pct">
                  Score: {item.scorePct}% ({item.correct}/{item.total} correct)
                  {item.attempted > 0 && item.attempted !== item.total && (
                    <span style={{ color: '#7c3aed', marginLeft: '8px' }}>
                      • Accuracy: {item.accuracyPct}%
                    </span>
                  )}
                </span>
              </div>
              <div className="perf-progress-track">
                <div
                  className="perf-progress-fill"
                  style={{ width: `${item.scorePct}%` }}
                />
              </div>
            </div>
          ))}
        </div>
      </div>

      {/* Detailed Question-by-Question Review */}
      {showDetailedReview && detailedReview.length > 0 && (
        <div className="detailed-review-section">
          <h3 className="section-title">Question by Question Review</h3>
          <div className="review-questions-list">
            {detailedReview.map((item, idx) => {
              const isCorrect = item.isCorrect;
              const isUnanswered = !item.isAnswered;
              const isExpanded = expandedQuestionId === item.id || detailedReview.length <= 5;

              return (
                <div
                  key={item.id}
                  className={`qc-card review-question-item ${isCorrect ? 'item-correct' : isUnanswered ? 'item-unanswered' : 'item-incorrect'
                    }`}
                >
                  <div
                    className="review-item-header"
                    onClick={() => toggleExpand(item.id)}
                    role="button"
                    tabIndex={0}
                  >
                    <div className="review-header-left">
                      <span className="review-q-num">Q{idx + 1}</span>
                      <span className="review-q-text">{item.question}</span>
                    </div>
                    <div className="review-header-right">
                      {isCorrect && (
                        <span className="badge badge-verified">
                          <CheckCircle size={12} /> Correct
                        </span>
                      )}
                      {!isCorrect && !isUnanswered && (
                        <span className="badge badge-rejected">
                          <XCircle size={12} /> Incorrect
                        </span>
                      )}
                      {isUnanswered && (
                        <span className="badge badge-pending">Unanswered</span>
                      )}
                      {isExpanded ? <ChevronUp size={18} /> : <ChevronDown size={18} />}
                    </div>
                  </div>

                  {isExpanded && (
                    <div className="review-item-body">
                      {item.codeSnippet && (
                        <div className="review-code-box">
                          <pre><code>{item.codeSnippet}</code></pre>
                        </div>
                      )}

                      <div className="review-options-grid">
                        {item.options.map((opt, optIdx) => {
                          const isUserAnswer = item.userAnswerIndex === optIdx;
                          const isCorrectAnswer = item.correctAnswerIndex === optIdx;

                          let optClass = '';
                          if (isCorrectAnswer) optClass = 'opt-is-correct';
                          else if (isUserAnswer && !isCorrectAnswer) optClass = 'opt-is-wrong';

                          return (
                            <div key={optIdx} className={`review-option-pill ${optClass}`}>
                              <span className="opt-letter">{String.fromCharCode(65 + optIdx)}</span>
                              <span className="opt-text">{opt}</span>
                              {isCorrectAnswer && (
                                <span className="opt-badge-tag text-success">✓ Correct Answer</span>
                              )}
                              {isUserAnswer && !isCorrectAnswer && (
                                <span className="opt-badge-tag text-error">✗ Your Choice</span>
                              )}
                            </div>
                          );
                        })}
                      </div>

                      {item.explanation && (
                        <div className="review-explanation-card">
                          <div className="explanation-title">
                            <HelpCircle size={15} />
                            <span>Explanation & Official Solution</span>
                          </div>
                          <p className="explanation-text">{item.explanation}</p>
                          <div className="source-attribution-row">
                            <span>Source: <strong>{item.source}</strong></span>
                            {item.sourceUrl && (
                              <a
                                href={item.sourceUrl}
                                target="_blank"
                                rel="noopener noreferrer"
                                className="source-ext-link"
                              >
                                <span>Verify at Source</span>
                                <ExternalLink size={12} />
                              </a>
                            )}
                          </div>
                        </div>
                      )}
                    </div>
                  )}
                </div>
              );
            })}
          </div>
        </div>
      )}
    </div>
  );
};
