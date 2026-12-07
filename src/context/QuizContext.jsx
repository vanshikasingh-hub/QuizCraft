import React, { createContext, useContext, useState, useEffect, useMemo, useCallback, useRef } from 'react';
import {
  INITIAL_TOPICS,
  INITIAL_QUESTIONS,
  INITIAL_SOURCES,
  INITIAL_INGESTION_LOGS
} from '../data/initialData';
import {
  getEligibleQuestions,
  selectDistinctQuestions,
  evaluateQuizAttempt,
  calculateUserAnalytics,
  getUserStorageKey
} from '../utils/scoring';
import { apiRequest, getAuthToken, setAuthToken } from '../api/client';

const QuizContext = createContext(null);

const PAGE_TO_PATH = {
  landing: '/',
  login: '/login',
  signup: '/signup',
  'reset-password': '/reset-password',
  dashboard: '/dashboard',
  setup: '/quiz-setup',
  'active-quiz': '/active-quiz',
  results: '/results',
  analytics: '/performance',
  'question-bank': '/question-bank',
  admin: '/sources',
  settings: '/settings'
};

const PATH_TO_PAGE = Object.fromEntries(
  Object.entries(PAGE_TO_PATH).map(([page, path]) => [path, page])
);

function resolveInitialPage() {
  try {
    const pathname = window.location.pathname || '/';
    if (PATH_TO_PAGE[pathname]) {
      return PATH_TO_PAGE[pathname];
    }
    return getAuthToken() ? 'dashboard' : 'landing';
  } catch {
    return 'landing';
  }
}

export const QuizProvider = ({ children }) => {
  const [currentPage, setCurrentPageState] = useState(resolveInitialPage);
  const [authLoading, setAuthLoading] = useState(() => Boolean(getAuthToken()));
  const [isAuthenticated, setIsAuthenticated] = useState(false);
  const [user, setUser] = useState(null);

  const [topics, setTopics] = useState(INITIAL_TOPICS);
  const [questions, setQuestions] = useState(INITIAL_QUESTIONS);
  const [sources, setSources] = useState(INITIAL_SOURCES);
  const [ingestionLogs, setIngestionLogs] = useState(INITIAL_INGESTION_LOGS);

  const [quizHistory, setQuizHistory] = useState([]);
  const [notifications, setNotifications] = useState([]);
  const [activeQuiz, setActiveQuiz] = useState(null);
  const [lastResult, setLastResult] = useState(null);
  const [questionBankSourceFilter, setQuestionBankSourceFilter] = useState('ALL');
  const [isSubmitting, setIsSubmitting] = useState(false);
  const [toast, setToast] = useState(null);

  const syncTimerRef = useRef(null);

  const showToast = useCallback((message, type = 'info') => {
    const id = Date.now();
    setToast({ id, message, type });
    setTimeout(() => {
      setToast(prev => (prev && prev.id === id ? null : prev));
    }, 4500);
  }, []);

  const setCurrentPage = useCallback((page) => {
    setCurrentPageState(page);
    try {
      const targetPath = PAGE_TO_PATH[page] || '/';
      if (window.location.pathname !== targetPath) {
        window.history.pushState({ page }, '', targetPath);
      }
    } catch {
      // ignore history errors
    }
  }, []);

  useEffect(() => {
    const onPopState = () => {
      const page = PATH_TO_PAGE[window.location.pathname] || (isAuthenticated ? 'dashboard' : 'landing');
      setCurrentPageState(page);
    };
    window.addEventListener('popstate', onPopState);
    return () => window.removeEventListener('popstate', onPopState);
  }, [isAuthenticated]);

  const loadPublicCatalog = useCallback(async () => {
    try {
      const [topicsRes, questionsRes, sourcesRes, logsRes] = await Promise.all([
        apiRequest('/topics'),
        apiRequest('/questions'),
        apiRequest('/sources'),
        apiRequest('/ingestion-logs')
      ]);
      if (Array.isArray(topicsRes.topics)) setTopics(topicsRes.topics);
      if (Array.isArray(questionsRes.questions)) setQuestions(questionsRes.questions);
      if (Array.isArray(sourcesRes.sources)) setSources(sourcesRes.sources);
      if (Array.isArray(logsRes.ingestionLogs)) setIngestionLogs(logsRes.ingestionLogs);
    } catch (err) {
      console.error('Failed to load catalog from backend:', err);
    }
  }, []);

  const loadUserAttempts = useCallback(async () => {
    if (!getAuthToken()) return [];
    try {
      const res = await apiRequest('/attempts');
      const list = Array.isArray(res.attempts) ? res.attempts : [];
      setQuizHistory(list);
      return list;
    } catch (err) {
      console.error('Failed to load attempts:', err);
      return [];
    }
  }, []);

  const loadNotifications = useCallback(async () => {
    if (!getAuthToken()) return [];
    try {
      const res = await apiRequest('/notifications');
      const list = Array.isArray(res.notifications) ? res.notifications : [];
      setNotifications(list);
      return list;
    } catch {
      return [];
    }
  }, []);

  const markAllNotificationsRead = useCallback(async () => {
    if (!getAuthToken()) return;
    try {
      await apiRequest('/notifications/read-all', { method: 'PATCH' });
      setNotifications(prev => prev.map(n => ({ ...n, isRead: true })));
    } catch {
      // ignore
    }
  }, []);

  // Initialize catalog & restore authenticated session from JWT
  useEffect(() => {
    loadPublicCatalog();

    const token = getAuthToken();
    if (!token) {
      setAuthLoading(false);
      return;
    }

    let cancelled = false;
    (async () => {
      try {
        const meRes = await apiRequest('/auth/me');
        if (cancelled) return;
        const loadedUser = meRes.user;
        setUser(loadedUser);
        setIsAuthenticated(true);

        const [attempts, , activeRes] = await Promise.all([
          loadUserAttempts(),
          loadNotifications(),
          apiRequest('/active-quiz').catch(() => ({ activeQuiz: null }))
        ]);
        if (cancelled) return;

        if (attempts.length > 0) {
          setLastResult(attempts[0]);
        }

        if (activeRes?.activeQuiz) {
          setActiveQuiz(activeRes.activeQuiz);
        } else {
          try {
            const savedActive = localStorage.getItem(getUserStorageKey(loadedUser.id, 'active_quiz'));
            if (savedActive) {
              setActiveQuiz(JSON.parse(savedActive));
            }
          } catch {
            // ignore
          }
        }

        setCurrentPageState(prev => {
          if (prev === 'login' || prev === 'signup' || prev === 'reset-password') {
            window.history.replaceState({}, '', '/dashboard');
            return 'dashboard';
          }
          return prev;
        });
      } catch {
        if (!cancelled) {
          setAuthToken('');
          setUser(null);
          setIsAuthenticated(false);
          setQuizHistory([]);
          setNotifications([]);
        }
      } finally {
        if (!cancelled) {
          setAuthLoading(false);
        }
      }
    })();

    return () => {
      cancelled = true;
    };
  }, [loadPublicCatalog, loadUserAttempts, loadNotifications]);

  // Persist active quiz to local cache + debounced backend DB sync
  useEffect(() => {
    const uid = user?.id;
    if (!uid) return;

    try {
      const key = getUserStorageKey(uid, 'active_quiz');
      if (activeQuiz) {
        localStorage.setItem(key, JSON.stringify(activeQuiz));
      } else {
        localStorage.removeItem(key);
      }
    } catch {
      // ignore
    }

    if (!getAuthToken()) return;

    if (syncTimerRef.current) clearTimeout(syncTimerRef.current);
    syncTimerRef.current = setTimeout(() => {
      if (activeQuiz) {
        apiRequest('/active-quiz', {
          method: 'PUT',
          body: JSON.stringify({ activeQuiz })
        }).catch(() => {});
      }
    }, 600);

    return () => {
      if (syncTimerRef.current) clearTimeout(syncTimerRef.current);
    };
  }, [user?.id, activeQuiz]);

  const completeLoginSession = useCallback(async ({ token, user: loggedInUser, redirectTo = 'dashboard' }) => {
    setAuthToken(token);
    setUser(loggedInUser);
    setIsAuthenticated(true);
    const [attempts, , activeRes] = await Promise.all([
      loadUserAttempts(),
      loadNotifications(),
      apiRequest('/active-quiz').catch(() => ({ activeQuiz: null }))
    ]);
    setLastResult(attempts.length > 0 ? attempts[0] : null);
    setActiveQuiz(activeRes?.activeQuiz || null);
    setCurrentPage(redirectTo);
    showToast(`Welcome back, ${loggedInUser.name}!`, 'success');
  }, [loadUserAttempts, loadNotifications, setCurrentPage, showToast]);

  const logoutUser = useCallback(async () => {
    try {
      if (getAuthToken()) {
        await apiRequest('/auth/logout', { method: 'POST' });
      }
    } catch {
      // continue local logout even if network call fails
    }

    setAuthToken('');
    setIsAuthenticated(false);
    setUser(null);
    setQuizHistory([]);
    setNotifications([]);
    setActiveQuiz(null);
    setLastResult(null);
    setCurrentPage('login');
    showToast('Logged out successfully. Your quiz history and profile remain safely saved.', 'info');
  }, [setCurrentPage, showToast]);

  const updateProfile = useCallback(async (profilePayload) => {
    const res = await apiRequest('/profile', {
      method: 'PUT',
      body: JSON.stringify(profilePayload)
    });
    setUser(res.user);
    loadNotifications();
    showToast(res.message || 'Profile information saved successfully!', 'success');
    return res.user;
  }, [loadNotifications, showToast]);

  const updatePreferences = useCallback(async (prefs) => {
    const res = await apiRequest('/profile/preferences', {
      method: 'PUT',
      body: JSON.stringify({ preferences: prefs })
    });
    setUser(res.user);
    showToast(res.message || 'Preferences saved successfully!', 'success');
    return res.user;
  }, [showToast]);

  const openQuestionBankForSource = useCallback((sourceKey = 'ALL') => {
    setQuestionBankSourceFilter(sourceKey);
    if (isAuthenticated) {
      setCurrentPage('question-bank');
    } else {
      setCurrentPage('login');
      showToast(`Please log in to browse the ${sourceKey} question bank.`, 'info');
    }
  }, [isAuthenticated, setCurrentPage, showToast]);

  const startQuiz = useCallback(async ({
    topicId = 'all',
    difficulty = 'All',
    source = 'ALL',
    questionCount = 5,
    mode = 'Practice'
  }) => {
    if (!isAuthenticated) {
      setCurrentPage('login');
      showToast('Please log in to start a quiz.', 'info');
      return { success: false };
    }

    let selectedQuestions = null;
    let availableCount = 0;

    try {
      const res = await apiRequest('/quizzes/generate', {
        method: 'POST',
        body: JSON.stringify({ topicId, difficulty, source, questionCount })
      });
      selectedQuestions = res.questions;
      availableCount = res.availableCount;
    } catch (err) {
      const eligiblePool = getEligibleQuestions(questions, topicId, difficulty, source);
      availableCount = eligiblePool.length;
      if (availableCount > 0) {
        const clamped = Math.min(Math.max(1, Number(questionCount) || 1), availableCount);
        selectedQuestions = selectDistinctQuestions(eligiblePool, clamped);
      } else {
        const msg = err?.message || 'No verified questions match your selection.';
        showToast(msg, 'warning');
        return { success: false, availableCount: 0, requestedCount: questionCount };
      }
    }

    if (!selectedQuestions || selectedQuestions.length === 0) {
      showToast('No verified questions available for the selected filters.', 'warning');
      return { success: false, availableCount, requestedCount: questionCount };
    }

    const topicObj = topics.find(t => t.id === topicId);
    const resolvedTopicName =
      topicId === 'all'
        ? (source && source !== 'ALL' ? `${source} DSA Practice` : 'Comprehensive DSA Mock')
        : (topicObj?.name || 'Data Structures');

    const timeInSeconds =
      mode === 'Timed Mock Test'
        ? selectedQuestions.length * 60
        : selectedQuestions.length * 90;

    const newQuiz = {
      id: `quiz-${Date.now()}-${Math.random().toString(36).substring(2, 6)}`,
      userId: user?.id,
      quizName: `${resolvedTopicName} (${selectedQuestions.length}Q)`,
      topic: resolvedTopicName,
      topicId,
      difficulty,
      source,
      mode,
      questions: selectedQuestions,
      currentIndex: 0,
      answers: {},
      markedForReview: {},
      timeRemaining: timeInSeconds,
      totalTime: timeInSeconds,
      startTime: Date.now(),
      status: 'active'
    };

    setActiveQuiz(newQuiz);
    if (getAuthToken()) {
      apiRequest('/active-quiz', {
        method: 'PUT',
        body: JSON.stringify({ activeQuiz: newQuiz })
      }).catch(() => {});
    }
    setCurrentPage('active-quiz');
    showToast(`Started ${resolvedTopicName} (${selectedQuestions.length} Questions, ${mode})`, 'info');
    return { success: true, selectedCount: selectedQuestions.length };
  }, [isAuthenticated, questions, topics, user?.id, setCurrentPage, showToast]);

  const selectAnswer = useCallback((questionId, optionIndex) => {
    setActiveQuiz(prev => {
      if (!prev) return null;
      return {
        ...prev,
        answers: {
          ...prev.answers,
          [questionId]: optionIndex
        }
      };
    });
  }, []);

  const toggleMarkForReview = useCallback((questionId) => {
    setActiveQuiz(prev => {
      if (!prev) return null;
      return {
        ...prev,
        markedForReview: {
          ...prev.markedForReview,
          [questionId]: !prev.markedForReview[questionId]
        }
      };
    });
  }, []);

  const goToQuestion = useCallback((index) => {
    setActiveQuiz(prev => {
      if (!prev) return null;
      if (index >= 0 && index < prev.questions.length) {
        return { ...prev, currentIndex: index };
      }
      return prev;
    });
  }, []);

  const submitQuiz = useCallback(async () => {
    if (!activeQuiz || isSubmitting) return;
    setIsSubmitting(true);

    try {
      const timeTaken = Math.max(1, activeQuiz.totalTime - (activeQuiz.timeRemaining || 0));
      let savedAttempt = null;

      try {
        const res = await apiRequest('/attempts', {
          method: 'POST',
          body: JSON.stringify({
            quiz: activeQuiz,
            answers: activeQuiz.answers,
            timeTakenSeconds: timeTaken
          })
        });
        savedAttempt = res.attempt;
      } catch {
        savedAttempt = evaluateQuizAttempt({
          quiz: activeQuiz,
          answers: activeQuiz.answers,
          timeTakenSeconds: timeTaken,
          userId: user?.id
        });
      }

      setQuizHistory(prev => [savedAttempt, ...prev]);
      setLastResult(savedAttempt);
      setActiveQuiz(null);
      if (getAuthToken()) {
        apiRequest('/active-quiz', { method: 'DELETE' }).catch(() => {});
        loadNotifications();
      }
      setCurrentPage('results');

      showToast(
        `Quiz submitted! Score: ${savedAttempt.scorePercentage}% | Accuracy: ${savedAttempt.accuracy}%`,
        savedAttempt.scorePercentage >= 70 ? 'success' : 'info'
      );
    } catch (err) {
      console.error('Quiz submission error:', err);
      showToast('Error calculating quiz results. Please try again.', 'error');
    } finally {
      setIsSubmitting(false);
    }
  }, [activeQuiz, isSubmitting, user?.id, loadNotifications, setCurrentPage, showToast]);

  const retakeQuiz = useCallback((resultToRetake) => {
    const res = resultToRetake || lastResult;
    if (!res) return;
    startQuiz({
      topicId: res.topicId || 'all',
      difficulty: res.difficulty || 'All',
      questionCount: res.totalQuestions,
      mode: res.mode || 'Practice'
    });
  }, [lastResult, startQuiz]);

  const addQuestion = useCallback(async (newQ) => {
    try {
      const res = await apiRequest('/questions', {
        method: 'POST',
        body: JSON.stringify(newQ)
      });
      setQuestions(prev => [res.question, ...prev]);
      showToast('Question added successfully to the repository!', 'success');
      return res.question;
    } catch (err) {
      showToast(err.message || 'Failed to add question', 'warning');
      throw err;
    }
  }, [showToast]);

  const updateQuestionStatus = useCallback(async (questionId, newStatus) => {
    try {
      const res = await apiRequest(`/questions/${questionId}/status`, {
        method: 'PATCH',
        body: JSON.stringify({ status: newStatus })
      });
      setQuestions(prev => prev.map(q => (q.id === questionId ? res.question : q)));
      showToast(`Question status updated to ${newStatus}`, 'info');
    } catch (err) {
      showToast(err.message || 'Failed to update status', 'warning');
    }
  }, [showToast]);

  const deleteQuestion = useCallback(async (questionId) => {
    try {
      await apiRequest(`/questions/${questionId}`, { method: 'DELETE' });
      setQuestions(prev => prev.filter(q => q.id !== questionId));
      showToast('Question removed from Question Bank', 'info');
    } catch (err) {
      showToast(err.message || 'Failed to delete question', 'warning');
    }
  }, [showToast]);

  const checkSource = useCallback(async (sourceId) => {
    try {
      const res = await apiRequest(`/sources/${sourceId}/ping`, { method: 'POST' });
      showToast(res.message, 'success');
    } catch (err) {
      showToast(err.message || 'Source ping failed', 'warning');
    }
  }, [showToast]);

  const fetchSource = useCallback(async (sourceId) => {
    try {
      const res = await apiRequest(`/sources/${sourceId}/fetch`, { method: 'POST' });
      await loadPublicCatalog();
      showToast(res.message, 'success');
    } catch (err) {
      showToast(err.message || 'Source sync failed', 'warning');
    }
  }, [loadPublicCatalog, showToast]);

  const analytics = useMemo(() => {
    return calculateUserAnalytics(quizHistory, topics);
  }, [quizHistory, topics]);

  return (
    <QuizContext.Provider
      value={{
        currentPage,
        setCurrentPage,
        authLoading,
        isAuthenticated,
        user,
        setUser,
        completeLoginSession,
        logoutUser,
        updateProfile,
        updatePreferences,
        topics,
        questions,
        sources,
        ingestionLogs,
        quizHistory,
        notifications,
        loadNotifications,
        markAllNotificationsRead,
        loadUserAttempts,
        activeQuiz,
        setActiveQuiz,
        lastResult,
        setLastResult,
        questionBankSourceFilter,
        setQuestionBankSourceFilter,
        openQuestionBankForSource,
        toast,
        showToast,
        startQuiz,
        selectAnswer,
        toggleMarkForReview,
        goToQuestion,
        submitQuiz,
        retakeQuiz,
        addQuestion,
        updateQuestionStatus,
        deleteQuestion,
        checkSource,
        fetchSource,
        analytics,
        totalQuizzes: analytics.completedQuizzes,
        averageScore: analytics.averageScore,
        overallAccuracy: analytics.overallAccuracy,
        totalQuestionsAttempted: analytics.totalQuestionsAttempted,
        totalPracticeTimeMinutes: analytics.totalPracticeTimeMinutes,
        topicsCovered: analytics.topicsCovered,
        topicPerformance: analytics.topicPerformance,
        hasHistory: analytics.hasHistory
      }}
    >
      {children}
    </QuizContext.Provider>
  );
};

export const useQuiz = () => {
  const context = useContext(QuizContext);
  if (!context) {
    throw new Error('useQuiz must be used within a QuizProvider');
  }
  return context;
};
