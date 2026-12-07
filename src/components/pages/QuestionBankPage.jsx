import React, { useState, useMemo } from 'react';
import { useQuiz } from '../../context/QuizContext';
import {
  Search,
  Plus,
  Eye,
  CheckCircle,
  XCircle,
  ExternalLink,
  Code,
  Trash2,
  X,
  Play
} from 'lucide-react';
import './QuestionBankPage.css';

export const QuestionBankPage = () => {
  const {
    questions,
    topics,
    sources,
    addQuestion,
    updateQuestionStatus,
    deleteQuestion,
    setCurrentPage,
    questionBankSourceFilter,
    setQuestionBankSourceFilter,
    startQuiz,
    showToast
  } = useQuiz();

  const [searchQuery, setSearchQuery] = useState('');
  const [topicFilter, setTopicFilter] = useState('ALL');
  const [difficultyFilter, setDifficultyFilter] = useState('ALL');
  const [statusFilter, setStatusFilter] = useState('ALL');
  const [selectedQuestion, setSelectedQuestion] = useState(null);
  const [showAddModal, setShowAddModal] = useState(false);

  const sourceFilter = questionBankSourceFilter || 'ALL';

  const [newQuestionForm, setNewQuestionForm] = useState({
    topicId: 'arrays',
    topic: 'Arrays',
    title: '',
    question: '',
    codeSnippet: '',
    options: ['', '', '', ''],
    correctAnswerIndex: 0,
    explanation: '',
    source: 'Student Curated Bank',
    sourceUrl: '',
    difficulty: 'Medium'
  });

  const sourceChips = useMemo(() => {
    const chips = [
      { key: 'ALL', label: 'All Sources', count: questions.length }
    ];
    for (const src of sources) {
      const shortKey = src.shortName || src.name.split(' ')[0];
      const count = questions.filter(q =>
        (q.source || '').toLowerCase().includes(shortKey.toLowerCase())
      ).length;
      chips.push({ key: shortKey, label: shortKey, count });
    }
    return chips;
  }, [sources, questions]);

  const filteredQuestions = useMemo(() => {
    return questions.filter((q) => {
      const matchesSearch =
        (q.question || '').toLowerCase().includes(searchQuery.toLowerCase()) ||
        (q.topic || '').toLowerCase().includes(searchQuery.toLowerCase()) ||
        (q.source || '').toLowerCase().includes(searchQuery.toLowerCase()) ||
        (q.title || '').toLowerCase().includes(searchQuery.toLowerCase());

      const matchesTopic = topicFilter === 'ALL' || q.topicId === topicFilter;
      const matchesDifficulty =
        difficultyFilter === 'ALL' ||
        (q.difficulty || '').toLowerCase() === difficultyFilter.toLowerCase();
      const matchesSource =
        sourceFilter === 'ALL' ||
        (q.source || '').toLowerCase().includes(sourceFilter.toLowerCase());
      const matchesStatus = statusFilter === 'ALL' || q.status === statusFilter;

      return matchesSearch && matchesTopic && matchesDifficulty && matchesSource && matchesStatus;
    });
  }, [questions, searchQuery, topicFilter, difficultyFilter, sourceFilter, statusFilter]);

  const verifiedFilteredCount = useMemo(() => {
    return filteredQuestions.filter(q => q.status === 'Verified').length;
  }, [filteredQuestions]);

  const handlePracticeFiltered = () => {
    if (verifiedFilteredCount === 0) {
      showToast('No verified questions in the current filter to start a quiz.', 'warning');
      return;
    }
    startQuiz({
      topicId: topicFilter === 'ALL' ? 'all' : topicFilter,
      difficulty: difficultyFilter === 'ALL' ? 'All' : difficultyFilter,
      source: sourceFilter,
      questionCount: Math.min(10, verifiedFilteredCount),
      mode: 'Practice'
    });
  };

  const handleCreateQuestion = async (e) => {
    e.preventDefault();
    if (!newQuestionForm.question.trim() || newQuestionForm.options.some(opt => !opt.trim())) {
      showToast('Please fill in all mandatory fields (*) including the question and all 4 options.', 'warning');
      return;
    }

    const topicObj = topics.find(t => t.id === newQuestionForm.topicId) || topics[0];
    try {
      await addQuestion({
        ...newQuestionForm,
        topic: topicObj.name
      });

      setShowAddModal(false);
      setNewQuestionForm({
        topicId: 'arrays',
        topic: 'Arrays',
        title: '',
        question: '',
        codeSnippet: '',
        options: ['', '', '', ''],
        correctAnswerIndex: 0,
        explanation: '',
        source: 'Student Curated Bank',
        sourceUrl: '',
        difficulty: 'Medium'
      });
    } catch {
      // handled in addQuestion toast
    }
  };

  return (
    <div className="question-bank-page-layout">
      {/* Top Header */}
      <div className="qb-header-row">
        <div className="qb-header-title-block">
          <h2 className="qb-page-title">
            {sourceFilter !== 'ALL' ? `${sourceFilter} Question Bank` : 'Question Bank'}
          </h2>
          <p className="qb-page-desc">
            Showing {filteredQuestions.length} question(s) organized by subject, difficulty, and educational source.
          </p>
        </div>

        <div className="qb-header-actions-block">
          {verifiedFilteredCount > 0 && (
            <button
              type="button"
              className="btn btn-subtle"
              onClick={handlePracticeFiltered}
            >
              <Play size={15} />
              <span>Practice {sourceFilter !== 'ALL' ? sourceFilter : 'Filtered'} ({Math.min(10, verifiedFilteredCount)}Q)</span>
            </button>
          )}
          <button
            type="button"
            className="btn btn-secondary"
            onClick={() => setCurrentPage('admin')}
          >
            <span>Manage Sources</span>
          </button>
          <button
            type="button"
            className="btn btn-primary"
            onClick={() => setShowAddModal(true)}
          >
            <Plus size={16} />
            <span>Add Question</span>
          </button>
        </div>
      </div>

      {/* Quick Source Bank Selector Chips */}
      <div className="qb-source-chips-row" role="group" aria-label="Filter by Question Source">
        {sourceChips.map((chip) => (
          <button
            key={chip.key}
            type="button"
            className={`qb-source-chip ${sourceFilter.toLowerCase() === chip.key.toLowerCase() ? 'chip-active' : ''}`}
            onClick={() => setQuestionBankSourceFilter(chip.key)}
          >
            <span>{chip.label}</span>
            <span className="chip-count">{chip.count}</span>
          </button>
        ))}
      </div>

      {/* Search & Filter Toolbar */}
      <div className="qc-card qb-filter-toolbar">
        <div className="qb-search-input-wrap">
          <Search size={18} className="search-icon" />
          <input
            type="text"
            className="form-control qb-search-input"
            placeholder="Search by question, topic, or source (e.g. NPTEL)..."
            value={searchQuery}
            onChange={(e) => setSearchQuery(e.target.value)}
          />
        </div>

        <div className="qb-filters-row">
          <div className="filter-select-wrap">
            <select
              className="form-control qb-select"
              value={topicFilter}
              onChange={(e) => setTopicFilter(e.target.value)}
              aria-label="Filter by topic"
            >
              <option value="ALL">All Topics</option>
              {topics.map(t => (
                <option key={t.id} value={t.id}>{t.name}</option>
              ))}
            </select>
          </div>

          <div className="filter-select-wrap">
            <select
              className="form-control qb-select"
              value={difficultyFilter}
              onChange={(e) => setDifficultyFilter(e.target.value)}
              aria-label="Filter by difficulty"
            >
              <option value="ALL">All Difficulties</option>
              <option value="Easy">Easy</option>
              <option value="Medium">Medium</option>
              <option value="Hard">Hard</option>
            </select>
          </div>

          <div className="filter-select-wrap">
            <select
              className="form-control qb-select"
              value={statusFilter}
              onChange={(e) => setStatusFilter(e.target.value)}
              aria-label="Filter by status"
            >
              <option value="ALL">All Statuses</option>
              <option value="Verified">Verified</option>
              <option value="Pending Review">Pending Review</option>
              <option value="Rejected">Rejected</option>
            </select>
          </div>
        </div>
      </div>

      {/* Main Table */}
      <div className="qc-card qb-table-card">
        <div className="responsive-table-wrapper">
          <table className="styled-data-table qb-table">
            <thead>
              <tr>
                <th style={{ width: '40px' }}>#</th>
                <th>Question</th>
                <th>Topic</th>
                <th>Difficulty</th>
                <th>Source</th>
                <th>Status</th>
                <th className="text-right">Action</th>
              </tr>
            </thead>
            <tbody>
              {filteredQuestions.length === 0 ? (
                <tr>
                  <td colSpan="7" className="empty-table-cell">
                    No questions matched your search criteria.
                  </td>
                </tr>
              ) : (
                filteredQuestions.map((q, idx) => {
                  let statusBadgeClass = 'badge-verified';
                  if (q.status === 'Pending Review') statusBadgeClass = 'badge-pending';
                  else if (q.status === 'Rejected') statusBadgeClass = 'badge-rejected';

                  return (
                    <tr key={q.id}>
                      <td className="row-index">{idx + 1}</td>
                      <td className="question-col-cell">
                        <div className="table-q-text" title={q.question}>
                          {q.question}
                        </div>
                        {q.codeSnippet && (
                          <span className="code-pill-tag">
                            <Code size={11} /> C Code
                          </span>
                        )}
                      </td>
                      <td>
                        <span className="topic-text-cell">{q.topic}</span>
                      </td>
                      <td>
                        <span className="badge badge-neutral">{q.difficulty || 'Medium'}</span>
                      </td>
                      <td>
                        <span className="source-text-cell">{q.source}</span>
                      </td>
                      <td>
                        <span className={`badge ${statusBadgeClass}`}>
                          {q.status}
                        </span>
                      </td>
                      <td className="text-right">
                        <div className="row-actions-group">
                          <button
                            type="button"
                            className="btn btn-secondary btn-sm"
                            onClick={() => setSelectedQuestion(q)}
                            title="View Question Details"
                          >
                            <Eye size={14} />
                            <span>View</span>
                          </button>
                        </div>
                      </td>
                    </tr>
                  );
                })
              )}
            </tbody>
          </table>
        </div>
      </div>

      {/* Question Detail Modal */}
      {selectedQuestion && (
        <div className="modal-overlay" onClick={() => setSelectedQuestion(null)}>
          <div
            className="qc-card qb-detail-modal"
            onClick={(e) => e.stopPropagation()}
          >
            <div className="modal-header-row">
              <div className="modal-title-left">
                <span className="badge badge-primary">{selectedQuestion.topic}</span>
                <span className="badge badge-neutral">{selectedQuestion.difficulty}</span>
                <span className={`badge ${selectedQuestion.status === 'Verified' ? 'badge-verified' : 'badge-pending'}`}>
                  {selectedQuestion.status}
                </span>
              </div>
              <button
                type="button"
                className="close-modal-btn"
                onClick={() => setSelectedQuestion(null)}
              >
                <X size={18} />
              </button>
            </div>

            <h3 className="modal-question-title">{selectedQuestion.question}</h3>

            {selectedQuestion.codeSnippet && (
              <div className="modal-code-block">
                <pre><code>{selectedQuestion.codeSnippet}</code></pre>
              </div>
            )}

            <div className="modal-options-list">
              <div className="options-title-label">Multiple Choice Options:</div>
              {selectedQuestion.options.map((opt, optIdx) => {
                const isCorrect = optIdx === selectedQuestion.correctAnswerIndex;
                return (
                  <div
                    key={optIdx}
                    className={`modal-opt-pill ${isCorrect ? 'opt-correct-highlight' : ''}`}
                  >
                    <span className="opt-idx-char">{String.fromCharCode(65 + optIdx)}</span>
                    <span className="opt-val-text">{opt}</span>
                    {isCorrect && (
                      <span className="badge badge-verified">Correct Answer</span>
                    )}
                  </div>
                );
              })}
            </div>

            {selectedQuestion.explanation && (
              <div className="modal-explanation-box">
                <div className="exp-head">Explanation:</div>
                <p className="exp-text">{selectedQuestion.explanation}</p>
              </div>
            )}

            <div className="modal-source-meta">
              <div>
                <strong>Source:</strong> {selectedQuestion.source}
              </div>
              {selectedQuestion.sourceUrl && (
                <a
                  href={selectedQuestion.sourceUrl}
                  target="_blank"
                  rel="noopener noreferrer"
                  className="source-link-out"
                >
                  <span>Original URL</span>
                  <ExternalLink size={12} />
                </a>
              )}
            </div>

            <div className="modal-review-actions-bar">
              <div className="status-toggle-btns">
                {selectedQuestion.status !== 'Verified' && (
                  <button
                    type="button"
                    className="btn btn-primary btn-sm"
                    onClick={() => {
                      updateQuestionStatus(selectedQuestion.id, 'Verified');
                      setSelectedQuestion(null);
                    }}
                  >
                    <CheckCircle size={14} />
                    <span>Approve &amp; Verify</span>
                  </button>
                )}
                {selectedQuestion.status !== 'Rejected' && (
                  <button
                    type="button"
                    className="btn btn-secondary btn-sm text-error"
                    onClick={() => {
                      updateQuestionStatus(selectedQuestion.id, 'Rejected');
                      setSelectedQuestion(null);
                    }}
                  >
                    <XCircle size={14} />
                    <span>Reject</span>
                  </button>
                )}
              </div>

              <button
                type="button"
                className="btn btn-secondary btn-sm text-error"
                onClick={() => {
                  deleteQuestion(selectedQuestion.id);
                  setSelectedQuestion(null);
                }}
              >
                <Trash2 size={14} />
                <span>Delete</span>
              </button>
            </div>
          </div>
        </div>
      )}

      {/* Add Question Modal */}
      {showAddModal && (
        <div className="modal-overlay" onClick={() => setShowAddModal(false)}>
          <div
            className="qc-card add-question-modal"
            onClick={(e) => e.stopPropagation()}
          >
            <div className="modal-header-row">
              <h3 className="modal-heading">Add Question to Repository</h3>
              <button
                type="button"
                className="close-modal-btn"
                onClick={() => setShowAddModal(false)}
              >
                <X size={18} />
              </button>
            </div>

            <form onSubmit={handleCreateQuestion} className="add-question-form">
              <div className="form-row-grid">
                <div className="form-group-field">
                  <label className="input-label">Topic <span className="required-asterisk">*</span></label>
                  <select
                    className="form-control"
                    value={newQuestionForm.topicId}
                    onChange={(e) => setNewQuestionForm({ ...newQuestionForm, topicId: e.target.value })}
                    required
                  >
                    {topics.map(t => (
                      <option key={t.id} value={t.id}>{t.name}</option>
                    ))}
                  </select>
                </div>

                <div className="form-group-field">
                  <label className="input-label">Difficulty <span className="required-asterisk">*</span></label>
                  <select
                    className="form-control"
                    value={newQuestionForm.difficulty}
                    onChange={(e) => setNewQuestionForm({ ...newQuestionForm, difficulty: e.target.value })}
                    required
                  >
                    <option value="Easy">Easy</option>
                    <option value="Medium">Medium</option>
                    <option value="Hard">Hard</option>
                  </select>
                </div>
              </div>

              <div className="form-group-field">
                <label className="input-label">Question Text <span className="required-asterisk">*</span></label>
                <textarea
                  className="form-control"
                  rows="2"
                  placeholder="Enter the question text..."
                  value={newQuestionForm.question}
                  onChange={(e) => setNewQuestionForm({ ...newQuestionForm, question: e.target.value })}
                  required
                />
              </div>

              <div className="form-group-field">
                <label className="input-label">C Code Snippet (Optional)</label>
                <textarea
                  className="form-control font-mono"
                  rows="3"
                  placeholder="e.g. int *ptr = &x;"
                  value={newQuestionForm.codeSnippet}
                  onChange={(e) => setNewQuestionForm({ ...newQuestionForm, codeSnippet: e.target.value })}
                />
              </div>

              <div className="form-group-field">
                <label className="input-label">Options &amp; Correct Answer <span className="required-asterisk">*</span></label>
                <div className="options-input-list">
                  {newQuestionForm.options.map((opt, idx) => (
                    <div key={idx} className="opt-input-row">
                      <input
                        type="radio"
                        name="correctOpt"
                        checked={newQuestionForm.correctAnswerIndex === idx}
                        onChange={() => setNewQuestionForm({ ...newQuestionForm, correctAnswerIndex: idx })}
                        title="Mark as correct answer"
                      />
                      <span className="opt-prefix">{String.fromCharCode(65 + idx)}</span>
                      <input
                        type="text"
                        className="form-control"
                        placeholder={`Option ${String.fromCharCode(65 + idx)}`}
                        value={opt}
                        onChange={(e) => {
                          const updated = [...newQuestionForm.options];
                          updated[idx] = e.target.value;
                          setNewQuestionForm({ ...newQuestionForm, options: updated });
                        }}
                        required
                      />
                    </div>
                  ))}
                </div>
              </div>

              <div className="form-group-field">
                <label className="input-label">Explanation &amp; Solution</label>
                <textarea
                  className="form-control"
                  rows="2"
                  placeholder="Explain why the chosen option is correct..."
                  value={newQuestionForm.explanation}
                  onChange={(e) => setNewQuestionForm({ ...newQuestionForm, explanation: e.target.value })}
                />
              </div>

              <div className="form-row-grid">
                <div className="form-group-field">
                  <label className="input-label">Source Citation</label>
                  <input
                    type="text"
                    className="form-control"
                    placeholder="e.g. OpenDSA / NPTEL"
                    value={newQuestionForm.source}
                    onChange={(e) => setNewQuestionForm({ ...newQuestionForm, source: e.target.value })}
                  />
                </div>
                <div className="form-group-field">
                  <label className="input-label">Source URL</label>
                  <input
                    type="url"
                    className="form-control"
                    placeholder="https://..."
                    value={newQuestionForm.sourceUrl}
                    onChange={(e) => setNewQuestionForm({ ...newQuestionForm, sourceUrl: e.target.value })}
                  />
                </div>
              </div>

              <div className="modal-actions-row mt-3">
                <button
                  type="button"
                  className="btn btn-secondary"
                  onClick={() => setShowAddModal(false)}
                >
                  Cancel
                </button>
                <button type="submit" className="btn btn-primary">
                  Save to Question Bank
                </button>
              </div>
            </form>
          </div>
        </div>
      )}
    </div>
  );
};
