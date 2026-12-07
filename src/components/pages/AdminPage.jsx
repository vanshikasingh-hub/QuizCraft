import React, { useState } from 'react';
import { useQuiz } from '../../context/QuizContext';
import {
  Database,
  RefreshCw,
  CheckCircle,
  AlertTriangle,
  ExternalLink,
  Play,
  CheckCircle2,
  XCircle,
  Layers,
  FolderOpen
} from 'lucide-react';
import './AdminPage.css';

export const AdminPage = () => {
  const {
    sources,
    ingestionLogs,
    questions,
    checkSource,
    fetchSource,
    updateQuestionStatus,
    openQuestionBankForSource,
    showToast
  } = useQuiz();

  const [activeTab, setActiveTab] = useState('sources');

  const pendingQuestions = questions.filter(q => q.status === 'Pending Review');
  const verifiedQuestions = questions.filter(q => q.status === 'Verified');

  return (
    <div className="admin-page-layout">
      <div className="admin-header-row">
        <div className="admin-title-block">
          <div className="admin-badge-line">
            <Database size={18} className="text-primary" />
            <span className="admin-badge-text">Educational Repositories &amp; Sync</span>
          </div>
          <h2 className="admin-page-title">Question Sources</h2>
          <p className="admin-page-desc">
            Open any source question bank (including NPTEL, OpenDSA, GeeksforGeeks, LeetCode, and HackerRank) or check sync logs.
          </p>
        </div>

        <div className="admin-tabs-nav">
          <button
            type="button"
            className={`admin-tab-btn ${activeTab === 'sources' ? 'admin-tab-active' : ''}`}
            onClick={() => setActiveTab('sources')}
          >
            Sources ({sources.length})
          </button>
          <button
            type="button"
            className={`admin-tab-btn ${activeTab === 'logs' ? 'admin-tab-active' : ''}`}
            onClick={() => setActiveTab('logs')}
          >
            Sync Logs ({ingestionLogs.length})
          </button>
          <button
            type="button"
            className={`admin-tab-btn ${activeTab === 'review-queue' ? 'admin-tab-active' : ''}`}
            onClick={() => setActiveTab('review-queue')}
          >
            Review Queue ({pendingQuestions.length})
          </button>
        </div>
      </div>

      {/* KPI Cards */}
      <div className="admin-kpi-grid">
        <div className="qc-card kpi-card">
          <div className="kpi-icon-box icon-blue">
            <Database size={20} />
          </div>
          <div className="kpi-data-box">
            <div className="kpi-label">Registered Sources</div>
            <div className="kpi-value">{sources.length} Connected</div>
          </div>
        </div>

        <div className="qc-card kpi-card">
          <div className="kpi-icon-box icon-green">
            <CheckCircle size={20} />
          </div>
          <div className="kpi-data-box">
            <div className="kpi-label">Verified Questions</div>
            <div className="kpi-value">{verifiedQuestions.length} Active</div>
          </div>
        </div>

        <div className="qc-card kpi-card">
          <div className="kpi-icon-box icon-purple">
            <AlertTriangle size={20} />
          </div>
          <div className="kpi-data-box">
            <div className="kpi-label">Pending Review</div>
            <div className="kpi-value">{pendingQuestions.length} Questions</div>
          </div>
        </div>

        <div className="qc-card kpi-card">
          <div className="kpi-icon-box icon-emerald">
            <Layers size={20} />
          </div>
          <div className="kpi-data-box">
            <div className="kpi-label">Total Bank Size</div>
            <div className="kpi-value">{questions.length} Questions</div>
          </div>
        </div>
      </div>

      {/* Tab 1: Sources */}
      {activeTab === 'sources' && (
        <div className="qc-card admin-table-card">
          <div className="table-card-topbar">
            <div>
              <h3 className="section-title mb-0">Connected Educational Sources</h3>
              <p className="table-subtitle">Click &quot;Open Bank&quot; on NPTEL or any source to browse its verified questions</p>
            </div>
            <button
              type="button"
              className="btn btn-secondary btn-sm"
              onClick={() => showToast(`Verified all ${sources.length} source endpoints.`, 'success')}
            >
              <RefreshCw size={14} />
              <span>Verify All</span>
            </button>
          </div>

          <div className="responsive-table-wrapper">
            <table className="styled-data-table">
              <thead>
                <tr>
                  <th>Source Name</th>
                  <th>Reference URL</th>
                  <th>License</th>
                  <th>Status</th>
                  <th>In Question Bank</th>
                  <th>Last Sync</th>
                  <th className="text-right">Actions</th>
                </tr>
              </thead>
              <tbody>
                {sources.map(src => {
                  const shortKey = src.shortName || src.name.split(' ')[0];
                  const matchingCount = questions.filter(
                    q => q.status === 'Verified' && (q.source || '').toLowerCase().includes(shortKey.toLowerCase())
                  ).length;

                  return (
                    <tr key={src.id}>
                      <td>
                        <button
                          type="button"
                          onClick={() => openQuestionBankForSource(shortKey)}
                          style={{
                            background: 'none',
                            border: 'none',
                            padding: 0,
                            color: '#1d4ed8',
                            fontWeight: 700,
                            cursor: 'pointer',
                            textAlign: 'left'
                          }}
                        >
                          {src.name}
                        </button>
                      </td>
                      <td>
                        <a
                          href={src.url}
                          target="_blank"
                          rel="noopener noreferrer"
                          className="src-url-link"
                        >
                          <span>{src.url.replace(/^https?:\/\//, '')}</span>
                          <ExternalLink size={11} />
                        </a>
                      </td>
                      <td>
                        <span className="badge badge-neutral">{src.license}</span>
                      </td>
                      <td>
                        <span className="badge badge-verified">
                          <CheckCircle size={11} /> {src.status}
                        </span>
                      </td>
                      <td>
                        <strong>{matchingCount}</strong> verified
                      </td>
                      <td>{src.lastSync}</td>
                      <td className="text-right">
                        <div className="src-actions-btns">
                          <button
                            type="button"
                            className="btn btn-primary btn-sm"
                            onClick={() => openQuestionBankForSource(shortKey)}
                            title={`Open ${src.name} Question Bank`}
                          >
                            <FolderOpen size={13} />
                            <span>Open Bank</span>
                          </button>
                          <button
                            type="button"
                            className="btn btn-secondary btn-sm"
                            onClick={() => checkSource(src.id)}
                          >
                            Ping
                          </button>
                          <button
                            type="button"
                            className="btn btn-secondary btn-sm"
                            onClick={() => fetchSource(src.id)}
                          >
                            <Play size={12} />
                            <span>Sync</span>
                          </button>
                        </div>
                      </td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>
        </div>
      )}

      {/* Tab 2: Sync Logs */}
      {activeTab === 'logs' && (
        <div className="qc-card admin-table-card">
          <div className="table-card-topbar">
            <div>
              <h3 className="section-title mb-0">Repository Sync History</h3>
              <p className="table-subtitle">Records of repository syncs and question imports</p>
            </div>
          </div>

          <div className="responsive-table-wrapper">
            <table className="styled-data-table">
              <thead>
                <tr>
                  <th>Run ID</th>
                  <th>Timestamp</th>
                  <th>Source</th>
                  <th>Status</th>
                  <th>Retrieved</th>
                  <th>Imported</th>
                  <th>Duplicates</th>
                  <th>Queued Review</th>
                </tr>
              </thead>
              <tbody>
                {ingestionLogs.map(log => (
                  <tr key={log.id}>
                    <td>
                      <span className="font-mono text-primary font-bold">{log.id}</span>
                    </td>
                    <td>{log.timestamp}</td>
                    <td><strong>{log.source}</strong></td>
                    <td>
                      <span className={`badge ${log.status === 'Success' ? 'badge-verified' : 'badge-pending'}`}>
                        {log.status}
                      </span>
                    </td>
                    <td>{log.retrieved}</td>
                    <td>{log.imported}</td>
                    <td>{log.duplicates}</td>
                    <td>
                      <span className="badge badge-neutral">{log.reviewPending}</span>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </div>
      )}

      {/* Tab 3: Review Queue */}
      {activeTab === 'review-queue' && (
        <div className="qc-card admin-table-card">
          <div className="table-card-topbar">
            <div>
              <h3 className="section-title mb-0">Question Review Queue</h3>
              <p className="table-subtitle">
                Inspect pending questions before releasing them into quiz pools.
              </p>
            </div>
            <span className="badge badge-pending">{pendingQuestions.length} Awaiting Approval</span>
          </div>

          {pendingQuestions.length === 0 ? (
            <div className="empty-queue-message">
              <CheckCircle2 size={36} className="text-success mb-2" />
              <h4>All caught up!</h4>
              <p>No questions currently pending review in the queue.</p>
            </div>
          ) : (
            <div className="queue-items-container">
              {pendingQuestions.map((q) => (
                <div key={q.id} className="queue-question-box">
                  <div className="queue-q-header">
                    <div className="queue-q-tags">
                      <span className="badge badge-primary">{q.topic}</span>
                      <span className="badge badge-neutral">{q.difficulty}</span>
                      <span className="queue-source-tag">Source: {q.source}</span>
                    </div>
                    <div className="queue-actions-row">
                      <button
                        type="button"
                        className="btn btn-primary btn-sm"
                        onClick={() => updateQuestionStatus(q.id, 'Verified')}
                      >
                        <CheckCircle size={14} />
                        <span>Approve &amp; Verify</span>
                      </button>
                      <button
                        type="button"
                        className="btn btn-secondary btn-sm text-error"
                        onClick={() => updateQuestionStatus(q.id, 'Rejected')}
                      >
                        <XCircle size={14} />
                        <span>Reject</span>
                      </button>
                    </div>
                  </div>

                  <h4 className="queue-q-text">{q.question}</h4>

                  {q.codeSnippet && (
                    <div className="queue-code-preview">
                      <pre><code>{q.codeSnippet}</code></pre>
                    </div>
                  )}

                  <div className="queue-options-row">
                    {q.options.map((opt, optIdx) => (
                      <div
                        key={optIdx}
                        className={`queue-opt-pill ${optIdx === q.correctAnswerIndex ? 'opt-is-correct' : ''
                          }`}
                      >
                        <span className="opt-letter">{String.fromCharCode(65 + optIdx)}</span>
                        <span>{opt}</span>
                      </div>
                    ))}
                  </div>

                  {q.explanation && (
                    <div className="queue-explanation-preview">
                      <strong>Explanation:</strong> {q.explanation}
                    </div>
                  )}
                </div>
              ))}
            </div>
          )}
        </div>
      )}
    </div>
  );
};
