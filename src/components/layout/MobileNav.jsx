import React from 'react';
import { useQuiz } from '../../context/QuizContext';
import { Home, CheckSquare, BarChart2, Database, Settings } from 'lucide-react';
import './MobileNav.css';

export const MobileNav = () => {
  const { currentPage, setCurrentPage } = useQuiz();

  const navItems = [
    { id: 'dashboard', label: 'Home', icon: Home },
    { id: 'setup', label: 'Quiz', icon: CheckSquare },
    { id: 'analytics', label: 'Performance', icon: BarChart2 },
    { id: 'question-bank', label: 'Bank', icon: Database },
    { id: 'settings', label: 'Settings', icon: Settings }
  ];

  if (
    currentPage === 'active-quiz' ||
    currentPage === 'login' ||
    currentPage === 'signup' ||
    currentPage === 'reset-password' ||
    currentPage === 'landing'
  ) {
    return null;
  }

  return (
    <nav className="mobile-bottom-nav" aria-label="Mobile Navigation">
      {navItems.map((item) => {
        const IconComponent = item.icon;
        const isActive = currentPage === item.id;
        return (
          <button
            key={item.id}
            type="button"
            className={`mobile-nav-btn ${isActive ? 'mobile-nav-active' : ''}`}
            onClick={() => setCurrentPage(item.id)}
            aria-current={isActive ? 'page' : undefined}
          >
            <IconComponent size={20} strokeWidth={isActive ? 2.4 : 1.9} />
            <span className="mobile-nav-label">{item.label}</span>
          </button>
        );
      })}
    </nav>
  );
};
