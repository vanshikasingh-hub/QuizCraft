import React from 'react';
import { useQuiz } from '../../context/QuizContext';
import {
  GraduationCap,
  Play,
  CheckCircle2,
  Clock,
  BookOpen,
  ArrowRight,
  BarChart2,
  Database,
  ShieldCheck,
  Sparkles,
  ExternalLink
} from 'lucide-react';
import './LandingPage.css';

export const LandingPage = () => {
  const {
    isAuthenticated,
    topics,
    questions,
    sources,
    setCurrentPage,
    startQuiz,
    openQuestionBankForSource
  } = useQuiz();

  const verifiedCount = questions.filter(q => q.status === 'Verified').length;

  const handlePrimaryCta = () => {
    if (isAuthenticated) {
      setCurrentPage('setup');
    } else {
      setCurrentPage('signup');
    }
  };

  const handleLaunchTopic = (topicId) => {
    if (!isAuthenticated) {
      setCurrentPage('login');
      return;
    }
    const available = questions.filter(
      q => q.status === 'Verified' && q.topicId === topicId
    ).length;
    startQuiz({
      topicId,
      difficulty: 'All',
      questionCount: Math.min(5, Math.max(1, available)),
      mode: 'Practice'
    });
  };

  return (
    <div className="landing-page-container">
      {/* Navigation Bar */}
      <header className="landing-navbar">
        <div className="landing-nav-inner">
          <div className="landing-brand-logo" onClick={() => setCurrentPage('landing')} role="button" tabIndex={0}>
            <div className="brand-logo-badge">
              <GraduationCap size={22} />
            </div>
            <div className="brand-name-group">
              <span className="brand-main-text">QuizCraft</span>
              <span className="brand-sub-badge">Smart Practice &amp; Mock Tests</span>
            </div>
          </div>

          <nav className="landing-links" aria-label="Homepage sections">
            <a href="#topics" className="landing-nav-link">Topics</a>
            <a href="#modes" className="landing-nav-link">Learning Modes</a>
            <a href="#features" className="landing-nav-link">Why QuizCraft</a>
            <a href="#sources" className="landing-nav-link">Question Banks</a>
          </nav>

          <div className="landing-auth-actions">
            {isAuthenticated ? (
              <button
                type="button"
                className="btn btn-primary btn-sm"
                onClick={() => setCurrentPage('dashboard')}
              >
                <span>Go to Dashboard</span>
                <ArrowRight size={14} />
              </button>
            ) : (
              <>
                <button
                  type="button"
                  className="btn btn-secondary btn-sm"
                  onClick={() => setCurrentPage('login')}
                >
                  Login
                </button>
                <button
                  type="button"
                  className="btn btn-primary btn-sm"
                  onClick={() => setCurrentPage('signup')}
                >
                  <span>Sign Up</span>
                  <ArrowRight size={14} />
                </button>
              </>
            )}
          </div>
        </div>
      </header>

      {/* Hero Section */}
      <section className="landing-hero-section">
        <div className="landing-hero-content">
          <div className="hero-pill-badge">
            <Sparkles size={14} className="text-primary" />
            <span>Built for Computer Science &amp; Engineering Students</span>
          </div>

          <h1 className="landing-hero-heading">
            Master <span className="highlight-text">Data Structures Using C</span> with Verified Practice &amp; Real Analytics
          </h1>

          <p className="landing-hero-subtitle">
            Practice curated multiple-choice questions with real C code snippets, take timed mock exams, and track topic-wise and time-wise progress from one unified student workspace.
          </p>

          <div className="hero-buttons-row">
            <button
              type="button"
              className="btn btn-primary btn-lg"
              onClick={handlePrimaryCta}
            >
              <Play size={18} fill="currentColor" />
              <span>{isAuthenticated ? 'Start a Quiz' : 'Get Started Free'}</span>
            </button>
            <button
              type="button"
              className="btn btn-secondary btn-lg"
              onClick={() => setCurrentPage(isAuthenticated ? 'question-bank' : 'login')}
            >
              <Database size={18} />
              <span>Explore Question Bank</span>
            </button>
          </div>

          {/* Real Question Bank Metrics */}
          <div className="hero-stats-bar">
            <div className="hero-stat-item">
              <span className="stat-number">{verifiedCount}</span>
              <span className="stat-caption">Verified Questions</span>
            </div>
            <div className="hero-stat-sep"></div>
            <div className="hero-stat-item">
              <span className="stat-number">{topics.length}</span>
              <span className="stat-caption">Core DSA Topics</span>
            </div>
            <div className="hero-stat-sep"></div>
            <div className="hero-stat-item">
              <span className="stat-number">{sources.length}</span>
              <span className="stat-caption">Curated Sources</span>
            </div>
            <div className="hero-stat-sep"></div>
            <div className="hero-stat-item">
              <span className="stat-number">100%</span>
              <span className="stat-caption">Verified Solutions</span>
            </div>
          </div>
        </div>
      </section>

      {/* Key Platform Highlights */}
      <section id="features" className="landing-section landing-highlights-section">
        <div className="section-container">
          <div className="highlights-three-grid">
            <div className="qc-card highlight-feature-card">
              <div className="feature-icon-box icon-blue">
                <BookOpen size={22} />
              </div>
              <h3 className="feature-card-title">Topic-Focused Question Bank</h3>
              <p className="feature-card-desc">
                Practice across Arrays, Pointers, Linked Lists, Stacks, Queues, Trees, Graphs, and Complexity with detailed explanations.
              </p>
            </div>
            <div className="qc-card highlight-feature-card">
              <div className="feature-icon-box icon-purple">
                <BarChart2 size={22} />
              </div>
              <h3 className="feature-card-title">Actionable Performance Tracking</h3>
              <p className="feature-card-desc">
                Separate views for topic accuracy, score trends over time, and chronological attempt history powered by your real quiz submissions.
              </p>
            </div>
            <div className="qc-card highlight-feature-card">
              <div className="feature-icon-box icon-emerald">
                <ShieldCheck size={22} />
              </div>
              <h3 className="feature-card-title">Verified &amp; Persistent Accounts</h3>
              <p className="feature-card-desc">
                Email and mobile OTP verification keeps your profile, scores, and saved attempts securely stored across every login session.
              </p>
            </div>
          </div>
        </div>
      </section>

      {/* Subject & Topics Grid Section */}
      <section id="topics" className="landing-section">
        <div className="section-container">
          <div className="section-intro-center">
            <span className="badge badge-primary">Curriculum</span>
            <h2 className="section-heading-lg">Core Topics Covered</h2>
            <p className="section-desc-center">
              Select any topic below to start a focused practice session with C code snippets and step-by-step explanations.
            </p>
          </div>

          <div className="topics-cards-grid">
            {topics.map((t) => {
              const count = questions.filter(q => q.topicId === t.id && q.status === 'Verified').length;
              return (
                <div key={t.id} className="qc-card landing-topic-card">
                  <div className="topic-card-top">
                    <span className="badge badge-neutral">{t.difficulty}</span>
                    <span className="topic-question-count">{count} Questions</span>
                  </div>
                  <h3 className="topic-card-title">{t.name}</h3>
                  <p className="topic-card-desc">{t.description}</p>
                  <button
                    type="button"
                    className="btn btn-subtle btn-sm topic-start-btn"
                    onClick={() => handleLaunchTopic(t.id)}
                  >
                    <span>Practice Topic</span>
                    <ArrowRight size={13} />
                  </button>
                </div>
              );
            })}
          </div>
        </div>
      </section>

      {/* Modes Section */}
      <section id="modes" className="landing-section modes-section">
        <div className="section-container">
          <div className="section-intro-center">
            <span className="badge badge-primary">Assessment Modes</span>
            <h2 className="section-heading-lg">Practice &amp; Timed Exam Simulation</h2>
            <p className="section-desc-center">
              Switch effortlessly between guided learning and realistic timed assessments.
            </p>
          </div>

          <div className="modes-comparison-grid">
            <div className="qc-card mode-comparison-card">
              <div className="mode-card-icon icon-blue">
                <BookOpen size={24} />
              </div>
              <h3 className="mode-title">Practice Mode</h3>
              <p className="mode-desc">
                Learn at your own pace with immediate answer feedback, solution explanations, and source references after every question.
              </p>
              <ul className="mode-features-list">
                <li><CheckCircle2 size={16} className="text-success" /> Instant correct and incorrect feedback</li>
                <li><CheckCircle2 size={16} className="text-success" /> Detailed explanations for every option</li>
                <li><CheckCircle2 size={16} className="text-success" /> Flexible question counts from 1 upward</li>
              </ul>
            </div>

            <div className="qc-card mode-comparison-card">
              <div className="mode-card-icon icon-purple">
                <Clock size={24} />
              </div>
              <h3 className="mode-title">Timed Mock Test Mode</h3>
              <p className="mode-desc">
                Simulate real exam conditions with a live countdown timer, question review flags, and complete post-test diagnostic scoring.
              </p>
              <ul className="mode-features-list">
                <li><CheckCircle2 size={16} className="text-success" /> Countdown timer with automatic submission</li>
                <li><CheckCircle2 size={16} className="text-success" /> Question navigator and review markers</li>
                <li><CheckCircle2 size={16} className="text-success" /> Full post-test breakdown and history</li>
              </ul>
            </div>
          </div>
        </div>
      </section>

      {/* Curated Question Sources Section */}
      <section id="sources" className="landing-section">
        <div className="section-container">
          <div className="section-intro-center">
            <span className="badge badge-primary">Verified Repositories</span>
            <h2 className="section-heading-lg">Open Question Banks</h2>
            <p className="section-desc-center">
              Explore curated questions attributed to trusted computer science learning repositories. Click any source to open its question bank.
            </p>
          </div>

          <div className="sources-badges-row">
            {sources.map((src) => {
              const shortKey = src.shortName || src.name.split(' ')[0];
              const matchingCount = questions.filter(
                q => q.status === 'Verified' && (q.source || '').toLowerCase().includes(shortKey.toLowerCase())
              ).length;

              return (
                <div
                  key={src.id}
                  className="source-pill-card source-pill-clickable"
                  onClick={() => openQuestionBankForSource(shortKey)}
                  role="button"
                  tabIndex={0}
                >
                  <div className="source-pill-top">
                    <span className="source-pill-name">{src.name}</span>
                    <ExternalLink size={14} className="text-primary" />
                  </div>
                  <div className="source-pill-meta">
                    <span>{matchingCount} Verified Questions</span>
                    <span className="dot">•</span>
                    <span className="text-success font-semibold">{src.status}</span>
                  </div>
                </div>
              );
            })}
          </div>
        </div>
      </section>

      {/* Footer */}
      <footer className="landing-footer">
        <div className="footer-inner">
          <div className="footer-left">
            <div className="footer-logo">
              <GraduationCap size={20} className="text-primary" />
              <span>QuizCraft</span>
            </div>
            <p className="footer-desc">
              Smart student quiz and mock test platform for mastering Data Structures Using C.
            </p>
          </div>
          <div className="footer-right">
            <div className="footer-copyright">
              © 2026 QuizCraft. Built for students.
            </div>
          </div>
        </div>
      </footer>
    </div>
  );
};
