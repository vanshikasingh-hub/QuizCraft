import React from 'react';
import { QuizProvider, useQuiz } from './context/QuizContext';
import { Sidebar } from './components/layout/Sidebar';
import { Header } from './components/layout/Header';
import { MobileNav } from './components/layout/MobileNav';

// Pages
import { LandingPage } from './components/pages/LandingPage';
import { LoginPage } from './components/pages/LoginPage';
import { SignupPage } from './components/pages/SignupPage';
import { ResetPasswordPage } from './components/pages/ResetPasswordPage';
import { DashboardPage } from './components/pages/DashboardPage';
import { QuizSetupPage } from './components/pages/QuizSetupPage';
import { ActiveQuizPage } from './components/pages/ActiveQuizPage';
import { ResultsPage } from './components/pages/ResultsPage';
import { AnalyticsPage } from './components/pages/AnalyticsPage';
import { QuestionBankPage } from './components/pages/QuestionBankPage';
import { AdminPage } from './components/pages/AdminPage';
import { SettingsPage } from './components/pages/SettingsPage';

import { CheckCircle2, AlertCircle, Info } from 'lucide-react';
import './index.css';

const ToastBanner = ({ toast }) => {
  if (!toast) return null;
  return (
    <div className={`global-toast-pill toast-${toast.type}`}>
      {toast.type === 'success' && <CheckCircle2 size={16} />}
      {toast.type === 'warning' && <AlertCircle size={16} />}
      {toast.type === 'info' && <Info size={16} />}
      <span>{toast.message}</span>
    </div>
  );
};

const MainAppContent = () => {
  const { currentPage, isAuthenticated, authLoading, toast } = useQuiz();

  if (authLoading) {
    return (
      <div style={{ minHeight: '100vh', display: 'flex', alignItems: 'center', justifyContent: 'center', background: '#f4f8ff', color: '#172554', fontWeight: 600 }}>
        Loading QuizCraft...
      </div>
    );
  }

  // Public Pages
  if (currentPage === 'landing') {
    return (
      <>
        <LandingPage />
        <ToastBanner toast={toast} />
      </>
    );
  }

  if (currentPage === 'signup') {
    return (
      <>
        <SignupPage />
        <ToastBanner toast={toast} />
      </>
    );
  }

  if (currentPage === 'reset-password') {
    return (
      <>
        <ResetPasswordPage />
        <ToastBanner toast={toast} />
      </>
    );
  }

  if (currentPage === 'login' || !isAuthenticated) {
    return (
      <>
        <LoginPage />
        <ToastBanner toast={toast} />
      </>
    );
  }

  // Distraction-free active quiz view
  if (currentPage === 'active-quiz') {
    return (
      <div className="active-quiz-fullscreen-wrapper">
        <main className="active-quiz-content-area">
          <ActiveQuizPage />
        </main>
        <ToastBanner toast={toast} />
      </div>
    );
  }

  // Standard Authenticated Layout with Sidebar & Header
  return (
    <div className="app-container">
      <Sidebar />

      <div className="main-content">
        <Header />

        <main className="page-wrapper" role="main">
          {currentPage === 'dashboard' && <DashboardPage />}
          {currentPage === 'setup' && <QuizSetupPage />}
          {currentPage === 'results' && <ResultsPage />}
          {currentPage === 'analytics' && <AnalyticsPage />}
          {currentPage === 'question-bank' && <QuestionBankPage />}
          {currentPage === 'admin' && <AdminPage />}
          {currentPage === 'settings' && <SettingsPage />}
        </main>

        <MobileNav />
      </div>

      <ToastBanner toast={toast} />
    </div>
  );
};

export default function App() {
  return (
    <QuizProvider>
      <MainAppContent />
    </QuizProvider>
  );
}
