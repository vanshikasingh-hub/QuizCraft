import React from 'react';
import { useQuiz } from '../../context/QuizContext';
import {
  FileText,
  TrendingUp,
  Layers,
  Clock,
  Play,
  Timer,
  BarChart2,
  ChevronRight,
  CheckCircle2,
  Sparkles,
  BookOpen,
  Target,
  Database
} from 'lucide-react';
import './DashboardPage.css';

export const DashboardPage = () => {
  const {
    user,
    questions,
    setCurrentPage,
    analytics,
    startQuiz,
    setLastResult
  } = useQuiz();

  const {
    completedQuizzes,
    averageScore,
    totalPracticeTimeMinutes,
    topicsCovered,
    topicPerformance,
    recentQuizzes,
    hasHistory
  } = analytics;

  const fullName = (user?.name || 'Student').trim();

  const handleQuickQuiz = (topicId = 'arrays', mode = 'Practice') => {
    const available = questions.filter(
      q => q.status === 'Verified' && (topicId === 'all' || q.topicId === topicId)
    ).length;

    startQuiz({
      topicId,
      difficulty: 'All',
      questionCount: Math.min(5, Math.max(1, available)),
      mode
    });
  };

  const handleReviewPastQuiz = (quizAttempt) => {
    setLastResult(quizAttempt);
    setCurrentPage('results');
  };

  const suggestedTopic = (() => {
    const attemptedTopics = topicPerformance.filter(t => t.hasData);
    if (attemptedTopics.length > 0) {
      const weakest = [...attemptedTopics].sort((a, b) => (a.accuracy || 0) - (b.accuracy || 0))[0];
      return {
        id: weakest.id,
        name: weakest.name,
        desc: `Your accuracy on ${weakest.name} is ${weakest.accuracy}%. Take a focused practice session to strengthen this topic.`,
        actionText: `Practice ${weakest.name}`
      };
    }
    return {
      id: 'arrays',
      name: 'Arrays',
      desc: 'Begin your practice with foundational array indexing, traversal, and pointer arithmetic in C.',
      actionText: 'Practice Arrays'
    };
  })();

  return (
    <div className="dashboard-content-layout">
      {/* Welcome Banner Card */}
      <section className="welcome-hero-card" aria-label="Welcome Banner">
        <div className="hero-card-left">
          <div className="challenge-icon-circle">
            <Sparkles size={22} className="sparkle-icon" />
          </div>
          <div className="hero-text-block">
            <h2 className="hero-title">
              {hasHistory
                ? `Welcome back, ${fullName}! Ready for your next challenge?`
                : `Welcome, ${fullName}! Let's get started.`}
            </h2>
            <p className="hero-desc">
              {hasHistory
                ? 'Customize a topic quiz, take a timed mock test, or inspect your progress across Data Structures.'
                : 'Complete your first practice quiz or mock test to start building your performance profile.'}
            </p>
            <button
              type="button"
              className="btn btn-primary hero-cta-btn"
              onClick={() => setCurrentPage('setup')}
            >
              <Play size={15} fill="currentColor" />
              <span>Start Quiz</span>
            </button>
          </div>
        </div>

        <div className="hero-card-right">
          <svg viewBox="0 0 200 130" className="hero-student-illustration" fill="none" aria-hidden="true">
            <ellipse cx="100" cy="115" rx="80" ry="10" fill="#E2E8F0" />
            <rect x="35" y="85" width="130" height="8" rx="3" fill="#3B82F6" opacity="0.6" />
            <rect x="45" y="93" width="8" height="22" rx="2" fill="#2563EB" opacity="0.5" />
            <rect x="147" y="93" width="8" height="22" rx="2" fill="#2563EB" opacity="0.5" />
            <rect x="75" y="60" width="55" height="35" rx="4" fill="#1E293B" />
            <rect x="78" y="63" width="49" height="28" rx="2" fill="#EFF6FF" />
            <rect x="85" y="70" width="25" height="3" rx="1.5" fill="#3B82F6" />
            <rect x="85" y="76" width="35" height="3" rx="1.5" fill="#93C5FD" />
            <path d="M68 95 H138 L132 92 H74 Z" fill="#94A3B8" />
            <circle cx="102" cy="30" r="15" fill="#FED7AA" />
            <path d="M88 28 C88 12, 116 12, 116 28 C116 35, 114 40, 109 43 C102 43, 90 40, 88 28 Z" fill="#1E293B" />
            <path d="M87 46 C87 43, 117 43, 117 46 L123 85 H81 Z" fill="#2563EB" />
          </svg>
        </div>
      </section>

      {/* 4 KPI Stat Cards */}
      <section className="stats-metric-grid" aria-label="Key Performance Indicators">
        <div className="qc-card stat-card">
          <div className="stat-card-icon-wrap icon-blue">
            <FileText size={20} />
          </div>
          <div className="stat-card-data">
            <div className="stat-card-label">Completed Quizzes</div>
            <div className="stat-card-value">{completedQuizzes}</div>
          </div>
        </div>

        <div className="qc-card stat-card">
          <div className="stat-card-icon-wrap icon-green">
            <TrendingUp size={20} />
          </div>
          <div className="stat-card-data">
            <div className="stat-card-label">Average Score</div>
            <div className="stat-card-value">
              {averageScore !== null ? `${averageScore}%` : '—'}
            </div>
          </div>
        </div>

        <div className="qc-card stat-card">
          <div className="stat-card-icon-wrap icon-purple">
            <Layers size={20} />
          </div>
          <div className="stat-card-data">
            <div className="stat-card-label">Topics Covered</div>
            <div className="stat-card-value">
              {topicsCovered > 0 ? `${topicsCovered} Active` : 'None yet'}
            </div>
          </div>
        </div>

        <div className="qc-card stat-card">
          <div className="stat-card-icon-wrap icon-emerald">
            <Clock size={20} />
          </div>
          <div className="stat-card-data">
            <div className="stat-card-label">Practice Time</div>
            <div className="stat-card-value">{totalPracticeTimeMinutes} min</div>
          </div>
        </div>
      </section>

      {/* Quick Actions */}
      <section className="quick-actions-section" aria-label="Quick Actions">
        <h2 className="section-title">Quick Actions</h2>
        <div className="quick-actions-grid">
          <div
            className="qc-card quick-action-card"
            onClick={() => handleQuickQuiz('all', 'Timed Mock Test')}
            role="button"
            tabIndex={0}
          >
            <div className="qa-icon-wrap qa-purple">
              <Timer size={22} />
            </div>
            <div className="qa-info">
              <div className="qa-title">Take a Timed Mock Test</div>
              <div className="qa-desc">Simulate exam conditions across all topics</div>
            </div>
            <ChevronRight size={18} className="qa-arrow" />
          </div>

          <div
            className="qc-card quick-action-card"
            onClick={() => setCurrentPage('analytics')}
            role="button"
            tabIndex={0}
          >
            <div className="qa-icon-wrap qa-emerald">
              <BarChart2 size={22} />
            </div>
            <div className="qa-info">
              <div className="qa-title">View Performance</div>
              <div className="qa-desc">Topic-wise, time-wise &amp; attempt breakdowns</div>
            </div>
            <ChevronRight size={18} className="qa-arrow" />
          </div>

          <div
            className="qc-card quick-action-card"
            onClick={() => setCurrentPage('question-bank')}
            role="button"
            tabIndex={0}
          >
            <div className="qa-icon-wrap qa-blue">
              <Database size={22} />
            </div>
            <div className="qa-info">
              <div className="qa-title">Browse Question Bank</div>
              <div className="qa-desc">Explore NPTEL, OpenDSA &amp; curated questions</div>
            </div>
            <ChevronRight size={18} className="qa-arrow" />
          </div>
        </div>
      </section>

      {/* Lower Triplet Grid */}
      <section className="dashboard-bottom-grid">
        {/* Card 1: Recent Quizzes */}
        <div className="qc-card bottom-column-card">
          <div className="column-card-header">
            <h3 className="column-card-title">Recent Attempts</h3>
            {recentQuizzes.length > 0 && (
              <button
                type="button"
                className="card-text-link"
                onClick={() => setCurrentPage('analytics')}
              >
                View all
              </button>
            )}
          </div>

          <div className="column-card-body">
            {!hasHistory || recentQuizzes.length === 0 ? (
              <div className="empty-state-card">
                <BookOpen size={32} className="empty-state-icon" />
                <div className="empty-state-title">No attempts yet</div>
                <div className="empty-state-text">
                  Complete your first quiz to see your score history and answer reviews here.
                </div>
              </div>
            ) : (
              <div className="recent-quizzes-compact-list">
                {recentQuizzes.slice(0, 3).map((item) => (
                  <div key={item.id} className="recent-quiz-row">
                    <div className="recent-quiz-info">
                      <div className="quiz-topic-line">
                        <span className="quiz-topic-name">{item.topic}</span>
                        <span className={`badge ${item.scorePercentage >= 70 ? 'badge-verified' : 'badge-pending'}`}>
                          {item.scorePercentage}%
                        </span>
                      </div>
                      <div className="quiz-meta-line">
                        <span>{item.mode}</span>
                        <span>•</span>
                        <span>{item.totalQuestions} Qs</span>
                        <span>•</span>
                        <span>{item.date}</span>
                      </div>
                    </div>
                    <button
                      type="button"
                      className="btn btn-secondary btn-sm"
                      onClick={() => handleReviewPastQuiz(item)}
                    >
                      Review
                    </button>
                  </div>
                ))}
              </div>
            )}
          </div>
        </div>

        {/* Card 2: Topic Mastery */}
        <div className="qc-card bottom-column-card">
          <div className="column-card-header">
            <h3 className="column-card-title">Topic Mastery</h3>
            <span className="badge badge-primary">Accuracy</span>
          </div>

          <div className="column-card-body">
            {!hasHistory ? (
              <div className="empty-state-card">
                <Target size={32} className="empty-state-icon" />
                <div className="empty-state-title">No topic mastery data yet</div>
                <div className="empty-state-text">
                  Complete topic-wise quizzes to discover your strengths and focus areas.
                </div>
              </div>
            ) : (
              <div className="topic-mastery-list">
                {topicPerformance.slice(0, 5).map((topic) => (
                  <div key={topic.id} className="mastery-item">
                    <div className="mastery-header">
                      <span className="mastery-name">{topic.name}</span>
                      <span className="mastery-pct">
                        {topic.hasData ? `${topic.accuracy}%` : 'Not attempted'}
                      </span>
                    </div>
                    <div className="mastery-progress-bar">
                      <div
                        className="mastery-progress-fill"
                        style={{
                          width: topic.hasData ? `${topic.accuracy}%` : '0%',
                          opacity: topic.hasData ? 1 : 0.3
                        }}
                      />
                    </div>
                  </div>
                ))}
              </div>
            )}
          </div>
        </div>

        {/* Card 3: Next Step Recommendation */}
        <div className="qc-card bottom-column-card next-step-card">
          <div className="column-card-header">
            <h3 className="column-card-title">Recommended Next Step</h3>
          </div>

          <div className="column-card-body next-step-content">
            <div className="next-step-badge-wrap">
              <CheckCircle2 size={34} className="next-step-icon" />
            </div>
            <div className="next-step-title">{suggestedTopic.name}</div>
            <p className="next-step-desc">{suggestedTopic.desc}</p>
            <button
              type="button"
              className="btn btn-primary btn-block next-step-cta"
              onClick={() => handleQuickQuiz(suggestedTopic.id, 'Practice')}
            >
              {suggestedTopic.actionText}
            </button>
          </div>
        </div>
      </section>
    </div>
  );
};
