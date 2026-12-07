import React, { useState, useEffect } from 'react';
import { useQuiz } from '../../context/QuizContext';
import { apiRequest } from '../../api/client';
import {
  BarChart2,
  Clock,
  Sparkles,
  BookOpen,
  Zap,
  Calendar
} from 'lucide-react';
import './AnalyticsPage.css';

const TOPIC_COLORS = [
  '#2563eb',
  '#3b82f6',
  '#10b981',
  '#6366f1',
  '#f59e0b',
  '#8b5cf6',
  '#ec4899',
  '#06b6d4'
];

export const AnalyticsPage = () => {
  const { setLastResult, setCurrentPage, startQuiz, questions } = useQuiz();
  const [activeTab, setActiveTab] = useState('topic-wise'); // 'topic-wise' | 'time-wise' | 'recent-attempts'
  const [timePeriod, setTimePeriod] = useState('daily'); // 'daily' | 'weekly' | 'monthly'

  const [topicData, setTopicData] = useState(null);
  const [timeData, setTimeData] = useState(null);
  const [recentData, setRecentData] = useState(null);
  const [loadingTab, setLoadingTab] = useState(false);

  // Fetch ONLY the active tab's independent backend endpoint
  useEffect(() => {
    let cancelled = false;

    const fetchActiveTab = async () => {
      setLoadingTab(true);
      try {
        if (activeTab === 'topic-wise') {
          const res = await apiRequest('/analytics/topic-wise');
          if (!cancelled) setTopicData(res);
        } else if (activeTab === 'time-wise') {
          const res = await apiRequest('/analytics/time-wise');
          if (!cancelled) setTimeData(res);
        } else if (activeTab === 'recent-attempts') {
          const res = await apiRequest('/analytics/recent-attempts');
          if (!cancelled) setRecentData(res);
        }
      } catch (err) {
        console.error(`Failed to load ${activeTab} analytics:`, err);
      } finally {
        if (!cancelled) setLoadingTab(false);
      }
    };

    fetchActiveTab();
    return () => {
      cancelled = true;
    };
  }, [activeTab]);

  const handleReviewAttempt = (attempt) => {
    setLastResult(attempt);
    setCurrentPage('results');
  };

  const handlePracticeWeakTopic = () => {
    const targetTopicId = topicData?.weakestTopic?.id || 'arrays';
    const available = questions.filter(
      q => q.status === 'Verified' && q.topicId === targetTopicId
    ).length;

    startQuiz({
      topicId: targetTopicId,
      difficulty: 'All',
      questionCount: Math.min(5, Math.max(1, available)),
      mode: 'Practice'
    });
  };

  const handleStartTimedTest = () => {
    const available = questions.filter(q => q.status === 'Verified').length;
    startQuiz({
      topicId: 'all',
      difficulty: 'All',
      questionCount: Math.min(10, Math.max(1, available)),
      mode: 'Timed Mock Test'
    });
  };

  // Helper to build SVG polyline points for Time-wise chart
  const buildTimelineChart = (timeline = []) => {
    if (!timeline || timeline.length === 0) return null;
    const width = 620;
    const height = 210;
    const padLeft = 42;
    const padRight = 24;
    const padTop = 18;
    const padBottom = 34;
    const plotW = width - padLeft - padRight;
    const plotH = height - padTop - padBottom;

    const count = timeline.length;
    const coords = timeline.map((pt, idx) => {
      const x = count === 1 ? padLeft + plotW / 2 : padLeft + (idx / (count - 1)) * plotW;
      const yScore = padTop + plotH - (Math.min(100, Math.max(0, pt.scorePercentage)) / 100) * plotH;
      const yAcc = padTop + plotH - (Math.min(100, Math.max(0, pt.accuracy)) / 100) * plotH;
      return { ...pt, x, yScore, yAcc };
    });

    const scorePoints = coords.map(c => `${c.x},${c.yScore}`).join(' ');
    const accPoints = coords.map(c => `${c.x},${c.yAcc}`).join(' ');

    return { width, height, padLeft, padRight, padTop, plotW, plotH, coords, scorePoints, accPoints };
  };

  return (
    <div className="analytics-page-layout">
      {/* Header & Tabs */}
      <div className="analytics-header-section">
        <div className="analytics-title-group">
          <h2 className="analytics-page-title">My Performance</h2>
          <p className="analytics-page-desc">
            Analyze your topic-wise mastery, score trends over time, and chronological quiz history.
          </p>
        </div>

        <div className="analytics-tabs-bar" role="tablist" aria-label="Performance Sections">
          <button
            type="button"
            role="tab"
            aria-selected={activeTab === 'topic-wise'}
            className={`analytics-tab-btn ${activeTab === 'topic-wise' ? 'tab-active' : ''}`}
            onClick={() => setActiveTab('topic-wise')}
          >
            Topic-wise Performance
          </button>
          <button
            type="button"
            role="tab"
            aria-selected={activeTab === 'time-wise'}
            className={`analytics-tab-btn ${activeTab === 'time-wise' ? 'tab-active' : ''}`}
            onClick={() => setActiveTab('time-wise')}
          >
            Time-wise Performance
          </button>
          <button
            type="button"
            role="tab"
            aria-selected={activeTab === 'recent-attempts'}
            className={`analytics-tab-btn ${activeTab === 'recent-attempts' ? 'tab-active' : ''}`}
            onClick={() => setActiveTab('recent-attempts')}
          >
            Recent Attempts
          </button>
        </div>
      </div>

      {/* ====================================================================
          TAB 1: TOPIC-WISE PERFORMANCE (Independent query & topic calculations)
         ==================================================================== */}
      {activeTab === 'topic-wise' && (
        <div className="analytics-section-stack">
          <div className="analytics-chart-row">
            <div className="qc-card chart-container-card">
              <div className="chart-card-header">
                <h3 className="chart-title">Subject &amp; Topic Accuracy</h3>
                <span className="badge badge-primary">
                  {topicData?.topicsCovered || 0} Topics Attempted
                </span>
              </div>

              {loadingTab && !topicData ? (
                <div className="empty-chart-state" style={{ padding: '48px 20px', textAlign: 'center', color: '#64748b' }}>
                  Loading topic-wise performance...
                </div>
              ) : !topicData?.hasData ? (
                <div className="empty-chart-state" style={{ padding: '56px 20px', textAlign: 'center' }}>
                  <BarChart2 size={40} className="text-muted" style={{ margin: '0 auto 12px' }} />
                  <h4 style={{ fontSize: '15px', color: '#172554', marginBottom: '6px' }}>
                    No topic performance data yet
                  </h4>
                  <p style={{ fontSize: '13px', color: '#64748b', maxWidth: '380px', margin: '0 auto 16px' }}>
                    Complete quizzes across different Data Structures topics to see per-topic accuracy and answer breakdowns.
                  </p>
                  <button type="button" className="btn btn-primary btn-sm" onClick={() => setCurrentPage('setup')}>
                    Start First Quiz
                  </button>
                </div>
              ) : (
                <div className="svg-bar-chart-wrapper">
                  <div className="chart-grid-guidelines">
                    <div className="guideline-row"><span className="guideline-label">100%</span><div className="guideline-line"></div></div>
                    <div className="guideline-row"><span className="guideline-label">75%</span><div className="guideline-line"></div></div>
                    <div className="guideline-row"><span className="guideline-label">50%</span><div className="guideline-line"></div></div>
                    <div className="guideline-row"><span className="guideline-label">25%</span><div className="guideline-line"></div></div>
                    <div className="guideline-row"><span className="guideline-label">0%</span><div className="guideline-line"></div></div>
                  </div>

                  <div className="chart-bars-container">
                    {topicData.topicBreakdown.map((t, idx) => {
                      const color = TOPIC_COLORS[idx % TOPIC_COLORS.length];
                      const heightPct = t.hasData ? t.accuracy : 0;
                      return (
                        <div key={t.id} className="chart-bar-column">
                          <div className="bar-track">
                            <div
                              className="bar-fill"
                              style={{
                                height: `${heightPct}%`,
                                backgroundColor: color,
                                opacity: t.hasData ? 1 : 0.2
                              }}
                              title={`${t.name}: ${t.hasData ? `${t.accuracy}% (${t.correctCount}/${t.attemptedCount})` : 'Not attempted'}`}
                            >
                              <span className="bar-tooltip-pct">
                                {t.hasData ? `${t.accuracy}%` : 'N/A'}
                              </span>
                            </div>
                          </div>
                          <span className="bar-x-label" title={t.name}>
                            {t.name.split(' ')[0]}
                          </span>
                        </div>
                      );
                    })}
                  </div>
                </div>
              )}
            </div>

            <div className="qc-card takeaways-insight-card">
              <div className="takeaway-circle-icon">
                <Sparkles size={24} />
              </div>
              <h4 className="takeaway-card-title">Topic Diagnostic</h4>
              <p className="takeaway-card-desc">
                {!topicData?.hasData ? (
                  'Take a quiz to identify your strongest topics and areas needing improvement.'
                ) : (
                  <>
                    Focus Area: <strong>{topicData.weakestTopic?.name}</strong> ({topicData.weakestTopic?.accuracy}% accuracy).
                    {topicData.strongestTopic && topicData.strongestTopic.id !== topicData.weakestTopic?.id && (
                      <span> Strongest Topic: <strong>{topicData.strongestTopic.name}</strong> ({topicData.strongestTopic.accuracy}%).</span>
                    )}
                  </>
                )}
              </p>
              <button
                type="button"
                className="btn btn-primary btn-block"
                onClick={handlePracticeWeakTopic}
              >
                {topicData?.weakestTopic ? `Practice ${topicData.weakestTopic.name}` : 'Start Practicing'}
              </button>
            </div>
          </div>

          {/* Per-Topic Detailed Breakdown Table */}
          {topicData?.topicBreakdown && (
            <div className="qc-card recent-quizzes-table-card">
              <div className="table-card-header">
                <h3 className="table-title">Topic-wise Question Breakdown</h3>
                <span className="badge badge-neutral">Per Subject Metrics</span>
              </div>
              <div className="responsive-table-wrapper">
                <table className="styled-data-table">
                  <thead>
                    <tr>
                      <th>Subject / Topic</th>
                      <th>Questions Attempted</th>
                      <th>Correct Answers</th>
                      <th>Incorrect Answers</th>
                      <th>Accuracy %</th>
                      <th>Status</th>
                    </tr>
                  </thead>
                  <tbody>
                    {topicData.topicBreakdown.map(t => (
                      <tr key={t.id}>
                        <td>
                          <span className="topic-table-name">{t.name}</span>
                          <div style={{ fontSize: '11.5px', color: '#64748b' }}>{t.category}</div>
                        </td>
                        <td>{t.attemptedCount}</td>
                        <td style={{ color: '#16a34a', fontWeight: 600 }}>{t.correctCount}</td>
                        <td style={{ color: '#dc2626', fontWeight: 600 }}>{t.incorrectCount}</td>
                        <td>
                          {t.hasData ? (
                            <span className={`badge ${t.accuracy >= 70 ? 'badge-verified' : 'badge-pending'}`}>
                              {t.accuracy}%
                            </span>
                          ) : (
                            <span style={{ color: '#94a3b8' }}>—</span>
                          )}
                        </td>
                        <td>
                          {!t.hasData ? (
                            <span className="badge badge-neutral">Not Attempted</span>
                          ) : t.accuracy >= 75 ? (
                            <span className="badge badge-verified">Strong</span>
                          ) : t.accuracy >= 50 ? (
                            <span className="badge badge-pending">Developing</span>
                          ) : (
                            <span className="badge badge-rejected">Needs Focus</span>
                          )}
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            </div>
          )}
        </div>
      )}

      {/* ====================================================================
          TAB 2: TIME-WISE PERFORMANCE (Date/Time trends ONLY, no topic breakdown)
         ==================================================================== */}
      {activeTab === 'time-wise' && (
        <div className="analytics-section-stack">
          <div className="analytics-chart-row">
            <div className="qc-card chart-container-card">
              <div className="chart-card-header">
                <h3 className="chart-title">Score &amp; Accuracy Trend Over Time</h3>
                <span className="badge badge-primary">Chronological Progress</span>
              </div>

              {loadingTab && !timeData ? (
                <div className="empty-chart-state" style={{ padding: '48px 20px', textAlign: 'center', color: '#64748b' }}>
                  Loading time-wise trends...
                </div>
              ) : !timeData?.hasData ? (
                <div className="empty-chart-state" style={{ padding: '56px 20px', textAlign: 'center' }}>
                  <Clock size={40} className="text-muted" style={{ margin: '0 auto 12px' }} />
                  <h4 style={{ fontSize: '15px', color: '#172554', marginBottom: '6px' }}>No time-series data yet</h4>
                  <p style={{ fontSize: '13px', color: '#64748b', maxWidth: '380px', margin: '0 auto 16px' }}>
                    Complete quizzes across sessions to visualize your score improvement and time efficiency over dates.
                  </p>
                  <button type="button" className="btn btn-primary btn-sm" onClick={() => setCurrentPage('setup')}>
                    Take a Quiz
                  </button>
                </div>
              ) : (
                <>
                  {/* Time KPI summary */}
                  <div className="time-metrics-grid">
                    <div className="time-kpi-box">
                      <div className="time-kpi-label">Total Practice Time</div>
                      <div className="time-kpi-val">{timeData.totalPracticeTimeMinutes} mins</div>
                    </div>
                    <div className="time-kpi-box">
                      <div className="time-kpi-label">Avg Time / Quiz</div>
                      <div className="time-kpi-val">{timeData.avgTimePerQuizSeconds}s</div>
                    </div>
                    <div className="time-kpi-box">
                      <div className="time-kpi-label">Avg Time / Question</div>
                      <div className="time-kpi-val">{timeData.avgSecondsPerQuestion}s</div>
                    </div>
                    <div className="time-kpi-box">
                      <div className="time-kpi-label">Score Progression</div>
                      <div
                        className="time-kpi-val"
                        style={{
                          color: timeData.scoreTrendDelta >= 0 ? '#16a34a' : '#dc2626'
                        }}
                      >
                        {timeData.scoreTrendDelta > 0 ? `+${timeData.scoreTrendDelta}%` : `${timeData.scoreTrendDelta}%`}
                      </div>
                    </div>
                  </div>

                  {/* Interactive SVG Trend Chart */}
                  {(() => {
                    const chart = buildTimelineChart(timeData.sessionTimeline);
                    if (!chart) return null;
                    return (
                      <div className="time-svg-chart-wrap">
                        <div className="chart-legend-inline">
                          <span><i className="legend-swatch swatch-blue"></i> Score %</span>
                          <span><i className="legend-swatch swatch-green"></i> Accuracy %</span>
                        </div>
                        <svg viewBox={`0 0 ${chart.width} ${chart.height}`} className="time-trend-svg">
                          {[0, 25, 50, 75, 100].map((val) => {
                            const y = chart.padTop + chart.plotH - (val / 100) * chart.plotH;
                            return (
                              <g key={val}>
                                <line
                                  x1={chart.padLeft}
                                  x2={chart.width - chart.padRight}
                                  y1={y}
                                  y2={y}
                                  stroke="#e2e8f0"
                                  strokeDasharray="3 3"
                                />
                                <text x={chart.padLeft - 8} y={y + 4} textAnchor="end" fontSize="10" fill="#94a3b8">
                                  {val}%
                                </text>
                              </g>
                            );
                          })}

                          {chart.coords.length > 1 && (
                            <>
                              <polyline
                                fill="none"
                                stroke="#10b981"
                                strokeWidth="2.5"
                                strokeDasharray="5 4"
                                points={chart.accPoints}
                              />
                              <polyline
                                fill="none"
                                stroke="#2563eb"
                                strokeWidth="3"
                                strokeLinecap="round"
                                strokeLinejoin="round"
                                points={chart.scorePoints}
                              />
                            </>
                          )}

                          {chart.coords.map((pt) => (
                            <g key={pt.id}>
                              <circle cx={pt.x} cy={pt.yAcc} r="4.5" fill="#10b981" stroke="#fff" strokeWidth="1.5">
                                <title>{`${pt.date} — Accuracy: ${pt.accuracy}%`}</title>
                              </circle>
                              <circle cx={pt.x} cy={pt.yScore} r="5.5" fill="#2563eb" stroke="#fff" strokeWidth="2">
                                <title>{`${pt.date} — Score: ${pt.scorePercentage}%`}</title>
                              </circle>
                              <text x={pt.x} y={chart.height - 8} textAnchor="middle" fontSize="10" fill="#64748b">
                                #{pt.sessionNumber} ({pt.label})
                              </text>
                            </g>
                          ))}
                        </svg>
                      </div>
                    );
                  })()}
                </>
              )}
            </div>

            <div className="qc-card takeaways-insight-card">
              <div className="takeaway-circle-icon">
                <Zap size={24} />
              </div>
              <h4 className="takeaway-card-title">Pacing Insight</h4>
              <p className="takeaway-card-desc">
                {timeData?.hasData
                  ? `Across ${timeData.totalSessions} session(s), you spend an average of ${timeData.avgSecondsPerQuestion} seconds per question. Aim for 45–60s in timed mock exams.`
                  : 'For technical mock exams, aim for 45–60 seconds per Data Structures question.'}
              </p>
              <button
                type="button"
                className="btn btn-primary btn-block"
                onClick={handleStartTimedTest}
              >
                Start Timed Mock Test
              </button>
            </div>
          </div>

          {/* Period Aggregated Performance Table (Daily / Weekly / Monthly) */}
          {(() => {
            const rowsByPeriod =
              timePeriod === 'weekly'
                ? (timeData?.weeklyTrends || [])
                : timePeriod === 'monthly'
                ? (timeData?.monthlyTrends || [])
                : (timeData?.dailyTrends || []);
            const periodLabel =
              timePeriod === 'weekly' ? 'Week' : timePeriod === 'monthly' ? 'Month' : 'Date';

            if (!timeData?.hasData) return null;

            return (
              <div className="qc-card recent-quizzes-table-card">
                <div className="table-card-header" style={{ flexWrap: 'wrap', gap: '12px' }}>
                  <div style={{ display: 'flex', alignItems: 'center', gap: '10px' }}>
                    <h3 className="table-title">Time Period Breakdown</h3>
                    <span className="badge badge-neutral">
                      <Calendar size={12} /> {rowsByPeriod.length} {periodLabel}(s)
                    </span>
                  </div>

                  <div className="analytics-tabs-bar" role="group" aria-label="Time period filter">
                    {[
                      { id: 'daily', label: 'Daily' },
                      { id: 'weekly', label: 'Weekly' },
                      { id: 'monthly', label: 'Monthly' }
                    ].map(p => (
                      <button
                        key={p.id}
                        type="button"
                        className={`analytics-tab-btn ${timePeriod === p.id ? 'tab-active' : ''}`}
                        onClick={() => setTimePeriod(p.id)}
                      >
                        {p.label}
                      </button>
                    ))}
                  </div>
                </div>

                <div className="responsive-table-wrapper">
                  <table className="styled-data-table">
                    <thead>
                      <tr>
                        <th>{periodLabel}</th>
                        <th>Quizzes Completed</th>
                        <th>Questions Correct / Total</th>
                        <th>Average Score</th>
                        <th>Accuracy</th>
                        <th>Practice Duration</th>
                      </tr>
                    </thead>
                    <tbody>
                      {rowsByPeriod.map((row) => (
                        <tr key={row.periodKey || row.date}>
                          <td className="topic-table-name">{row.label || row.date}</td>
                          <td>{row.attemptsCount}</td>
                          <td>{row.correctQuestions} / {row.totalQuestions}</td>
                          <td>
                            <span className={`badge ${row.averageScore >= 70 ? 'badge-verified' : 'badge-pending'}`}>
                              {row.averageScore}%
                            </span>
                          </td>
                          <td style={{ fontWeight: 600, color: '#2563eb' }}>{row.accuracy}%</td>
                          <td>{row.totalTimeMinutes} min</td>
                        </tr>
                      ))}
                    </tbody>
                  </table>
                </div>
              </div>
            );
          })()}
        </div>
      )}

      {/* ====================================================================
          TAB 3: RECENT ATTEMPTS (Chronological attempts list ONLY)
         ==================================================================== */}
      {activeTab === 'recent-attempts' && (
        <div className="qc-card recent-quizzes-table-card">
          <div className="table-card-header">
            <h3 className="table-title">Recent Quiz Attempts</h3>
            <span className="badge badge-neutral">
              {recentData?.totalCount || 0} Completed Sessions
            </span>
          </div>

          {loadingTab && !recentData ? (
            <div className="empty-table-state">Loading recent attempts...</div>
          ) : !recentData?.attempts || recentData.attempts.length === 0 ? (
            <div className="empty-table-state">
              <BookOpen size={36} className="text-muted mb-2" />
              <h4 style={{ fontSize: '14px', color: '#172554', marginBottom: '4px' }}>
                No completed quiz attempts yet
              </h4>
              <p style={{ fontSize: '13px', color: '#64748b', marginBottom: '12px' }}>
                Completed quizzes will appear here in chronological order with scores and answer reviews.
              </p>
              <button type="button" className="btn btn-primary btn-sm" onClick={() => setCurrentPage('setup')}>
                Start Practicing
              </button>
            </div>
          ) : (
            <div className="responsive-table-wrapper">
              <table className="styled-data-table">
                <thead>
                  <tr>
                    <th>Quiz Name</th>
                    <th>Topic</th>
                    <th>Mode</th>
                    <th>Date &amp; Time</th>
                    <th>Score</th>
                    <th>Accuracy</th>
                    <th>Time Taken</th>
                    <th className="text-right">Action</th>
                  </tr>
                </thead>
                <tbody>
                  {recentData.attempts.map((item) => (
                    <tr key={item.id}>
                      <td>
                        <span className="topic-table-name">
                          {item.quizName || `${item.topic} Quiz`}
                        </span>
                      </td>
                      <td>{item.topic}</td>
                      <td>
                        <span className="badge badge-neutral">{item.mode}</span>
                      </td>
                      <td>
                        <div>{item.date}</div>
                        <div style={{ fontSize: '11px', color: '#64748b' }}>
                          {item.completedTime
                            ? new Date(item.completedTime).toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' })
                            : ''}
                        </div>
                      </td>
                      <td>
                        <span className={`badge ${item.scorePercentage >= 70 ? 'badge-verified' : 'badge-pending'}`}>
                          {item.correctCount}/{item.totalQuestions} ({item.scorePercentage}%)
                        </span>
                      </td>
                      <td style={{ fontWeight: 600, color: '#2563eb' }}>{item.accuracy}%</td>
                      <td>{Math.max(1, Math.round((item.timeTakenSeconds || 0) / 60))} min</td>
                      <td className="text-right">
                        <button
                          type="button"
                          className="btn btn-secondary btn-sm"
                          onClick={() => handleReviewAttempt(item)}
                        >
                          Review
                        </button>
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          )}
        </div>
      )}
    </div>
  );
};
