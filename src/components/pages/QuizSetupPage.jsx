import React, { useState, useMemo, useEffect } from 'react';
import { useQuiz } from '../../context/QuizContext';
import { Play, AlertTriangle } from 'lucide-react';
import { getEligibleQuestions } from '../../utils/scoring';
import './QuizSetupPage.css';

export const QuizSetupPage = () => {
  const { topics, questions, sources, user, startQuiz, showToast } = useQuiz();

  const defaultMode = user?.preferences?.defaultQuizMode || 'Practice';
  const [selectedTopicId, setSelectedTopicId] = useState('all');
  const [difficulty, setDifficulty] = useState('All');
  const [selectedSource, setSelectedSource] = useState('ALL');
  const [questionCount, setQuestionCount] = useState(5);
  const [mode, setMode] = useState(defaultMode);
  const [validationError, setValidationError] = useState('');
  const [starting, setStarting] = useState(false);

  const eligibleQuestions = useMemo(() => {
    return getEligibleQuestions(questions, selectedTopicId, difficulty, selectedSource);
  }, [questions, selectedTopicId, difficulty, selectedSource]);

  const availableCount = eligibleQuestions.length;

  // Dynamically generate question count options starting from 1 (no minimum-5 restriction)
  const countOptions = useMemo(() => {
    if (availableCount <= 0) return [];
    const options = [];
    // Always include 1..min(5, availableCount) so 1, 2, 3, 4 question quizzes work seamlessly
    for (let i = 1; i <= Math.min(5, availableCount); i++) {
      options.push(i);
    }
    for (const preset of [10, 15, 20, 25, 30]) {
      if (preset <= availableCount) {
        options.push(preset);
      }
    }
    if (!options.includes(availableCount)) {
      options.push(availableCount);
      options.sort((a, b) => a - b);
    }
    return options;
  }, [availableCount]);

  // Dynamically adjust selected questionCount whenever availableCount changes
  useEffect(() => {
    if (availableCount === 0) {
      setQuestionCount(0);
      return;
    }
    setQuestionCount((prev) => {
      if (prev <= 0) return Math.min(5, availableCount);
      if (prev > availableCount) return availableCount;
      return prev;
    });
  }, [availableCount]);

  const currentTopicName = useMemo(() => {
    if (selectedTopicId === 'all') return 'All Topics';
    return topics.find(t => t.id === selectedTopicId)?.name || 'Selected Topic';
  }, [selectedTopicId, topics]);

  const handleStart = async (e) => {
    e.preventDefault();
    setValidationError('');

    if (availableCount === 0) {
      const msg = `No verified questions available for ${currentTopicName} (${difficulty}). Try selecting another topic, source, or difficulty.`;
      setValidationError(msg);
      showToast(msg, 'warning');
      return;
    }

    const safeCount = Math.min(Math.max(1, Number(questionCount) || 1), availableCount);

    setStarting(true);
    try {
      const result = await startQuiz({
        topicId: selectedTopicId,
        difficulty,
        source: selectedSource,
        questionCount: safeCount,
        mode
      });

      if (!result?.success && result?.availableCount === 0) {
        setValidationError('No eligible questions found for this selection.');
      }
    } finally {
      setStarting(false);
    }
  };

  return (
    <div className="quiz-setup-layout">
      <div className="qc-card setup-form-card">
        <div className="setup-form-header">
          <h2 className="setup-title">Configure Your Quiz</h2>
          <p className="setup-subtitle">
            Choose a topic, difficulty, source, and exact question count. Fields marked <span className="required-asterisk">*</span> are mandatory.
          </p>
        </div>

        {validationError && (
          <div className="setup-warning-banner" role="alert">
            <AlertTriangle size={18} className="warning-icon" />
            <div className="warning-text-wrap">
              <span className="warning-title">Unavailable Selection</span>
              <p className="warning-message">{validationError}</p>
            </div>
          </div>
        )}

        <form onSubmit={handleStart} className="setup-form-body">
          {/* 1. Topic Selection */}
          <div className="setup-form-group">
            <label className="input-label" htmlFor="setup-topic-select">
              Select Topic <span className="required-asterisk">*</span>
            </label>
            <select
              id="setup-topic-select"
              className="form-control setup-select"
              value={selectedTopicId}
              onChange={(e) => {
                setSelectedTopicId(e.target.value);
                setValidationError('');
              }}
              required
            >
              <option value="all">All Topics (Comprehensive Practice)</option>
              {topics.map((t) => (
                <option key={t.id} value={t.id}>
                  {t.name} ({t.category})
                </option>
              ))}
            </select>
          </div>

          {/* 2. Question Source Filter */}
          <div className="setup-form-group">
            <label className="input-label" htmlFor="setup-source-select">
              Question Bank Source
            </label>
            <select
              id="setup-source-select"
              className="form-control setup-select"
              value={selectedSource}
              onChange={(e) => {
                setSelectedSource(e.target.value);
                setValidationError('');
              }}
            >
              <option value="ALL">All Verified Sources</option>
              {sources.map((src) => {
                const shortKey = src.shortName || src.name.split(' ')[0];
                return (
                  <option key={src.id} value={shortKey}>
                    {src.name}
                  </option>
                );
              })}
            </select>
          </div>

          {/* 3. Difficulty Level */}
          <div className="setup-form-group">
            <label className="input-label">
              Difficulty Level <span className="required-asterisk">*</span>
            </label>
            <div className="radio-pills-group" style={{ gridTemplateColumns: 'repeat(4, 1fr)' }}>
              {['All', 'Easy', 'Medium', 'Hard'].map((diff) => (
                <label
                  key={diff}
                  className={`radio-pill-option ${difficulty === diff ? 'pill-active' : ''}`}
                >
                  <input
                    type="radio"
                    name="difficulty"
                    value={diff}
                    checked={difficulty === diff}
                    onChange={() => {
                      setDifficulty(diff);
                      setValidationError('');
                    }}
                  />
                  <span>{diff === 'All' ? 'All / Mixed' : diff}</span>
                </label>
              ))}
            </div>
          </div>

          {/* 4. Number of Questions (Dynamic from 1 to availableCount) */}
          <div className="setup-form-group">
            <div className="label-with-hint">
              <label className="input-label" htmlFor="setup-count-select">
                Number of Questions <span className="required-asterisk">*</span>
              </label>
              <span className={`available-count-hint ${availableCount === 0 ? 'hint-empty' : ''}`}>
                {availableCount} verified available
              </span>
            </div>

            {availableCount === 0 ? (
              <div className="empty-filter-notice">
                No verified questions match this combination. Please adjust your topic, source, or difficulty filter.
              </div>
            ) : (
              <select
                id="setup-count-select"
                className="form-control setup-select"
                value={questionCount}
                onChange={(e) => {
                  setQuestionCount(Number(e.target.value));
                  setValidationError('');
                }}
                required
              >
                {countOptions.map(cnt => (
                  <option key={cnt} value={cnt}>
                    {cnt} {cnt === 1 ? 'Question' : 'Questions'}
                    {cnt === availableCount && availableCount < 5
                      ? ' (All Available)'
                      : cnt === 5
                      ? ' (Quick Review)'
                      : cnt === 10
                      ? ' (Standard Quiz)'
                      : cnt === 15
                      ? ' (Deep Assessment)'
                      : cnt >= 20
                      ? ' (Mock Exam Simulation)'
                      : ''}
                  </option>
                ))}
              </select>
            )}
          </div>

          {/* 5. Quiz Mode */}
          <div className="setup-form-group">
            <label className="input-label">
              Assessment Mode <span className="required-asterisk">*</span>
            </label>
            <div className="mode-options-grid">
              <label className={`mode-card-option ${mode === 'Practice' ? 'mode-active' : ''}`}>
                <input
                  type="radio"
                  name="quizMode"
                  value="Practice"
                  checked={mode === 'Practice'}
                  onChange={() => setMode('Practice')}
                />
                <div className="mode-radio-circle"></div>
                <div className="mode-card-text">
                  <div className="mode-card-title">Practice</div>
                  <div className="mode-card-desc">
                    Instant answer feedback and detailed explanations after every question
                  </div>
                </div>
              </label>

              <label className={`mode-card-option ${mode === 'Timed Mock Test' ? 'mode-active' : ''}`}>
                <input
                  type="radio"
                  name="quizMode"
                  value="Timed Mock Test"
                  checked={mode === 'Timed Mock Test'}
                  onChange={() => setMode('Timed Mock Test')}
                />
                <div className="mode-radio-circle"></div>
                <div className="mode-card-text">
                  <div className="mode-card-title">Timed Mock Test</div>
                  <div className="mode-card-desc">
                    Countdown timer, question review flags, and post-test score evaluation
                  </div>
                </div>
              </label>
            </div>
          </div>

          <button
            type="submit"
            className="btn btn-primary btn-block setup-submit-btn"
            disabled={availableCount === 0 || starting}
          >
            <Play size={18} fill="currentColor" />
            <span>
              {starting
                ? 'Starting Quiz...'
                : availableCount > 0
                ? `Start Quiz (${questionCount} ${questionCount === 1 ? 'Question' : 'Questions'})`
                : 'No Questions Available'}
            </span>
          </button>
        </form>
      </div>
    </div>
  );
};
