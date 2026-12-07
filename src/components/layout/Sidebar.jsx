import React from 'react';
import { useQuiz } from '../../context/QuizContext';
import {
  Home,
  CheckSquare,
  BarChart2,
  Database,
  Settings,
  Globe,
  GraduationCap,
  LogOut
} from 'lucide-react';
import './Sidebar.css';

export const Sidebar = () => {
  const { currentPage, setCurrentPage, user, logoutUser } = useQuiz();

  const navItems = [
    { id: 'dashboard', label: 'Home', icon: Home },
    { id: 'setup', label: 'Start Quiz', icon: CheckSquare },
    { id: 'analytics', label: 'Performance', icon: BarChart2 },
    { id: 'question-bank', label: 'Question Bank', icon: Database },
    { id: 'admin', label: 'Sources', icon: Globe },
    { id: 'settings', label: 'Settings', icon: Settings }
  ];

  const fullName = (user?.name || 'Student').trim();
  const initials = fullName
    .split(/\s+/)
    .filter(Boolean)
    .slice(0, 2)
    .map(n => n[0].toUpperCase())
    .join('') || 'S';

  return (
    <aside className="qc-sidebar" aria-label="Main Navigation">
      {/* Brand Header */}
      <div
        className="sidebar-brand"
        onClick={() => setCurrentPage('dashboard')}
        role="button"
        tabIndex={0}
      >
        <div className="brand-logo-icon">
          <GraduationCap className="logo-svg" size={24} strokeWidth={2.2} />
          <div className="logo-badge-dot"></div>
        </div>
        <div className="brand-text-group">
          <span className="brand-title">QuizCraft</span>
          <span className="brand-tagline">Student Practice Hub</span>
        </div>
      </div>

      {/* Navigation Links */}
      <nav className="sidebar-nav">
        <div className="nav-group-label">MENU</div>
        <ul className="nav-list">
          {navItems.map((item) => {
            const IconComponent = item.icon;
            const isActive = currentPage === item.id;
            return (
              <li key={item.id} className="nav-item">
                <button
                  type="button"
                  id={`nav-link-${item.id}`}
                  className={`nav-link ${isActive ? 'nav-link-active' : ''}`}
                  onClick={() => setCurrentPage(item.id)}
                  aria-current={isActive ? 'page' : undefined}
                >
                  <IconComponent className="nav-icon" size={19} strokeWidth={isActive ? 2.3 : 1.9} />
                  <span className="nav-label">{item.label}</span>
                  {isActive && <div className="active-indicator" />}
                </button>
              </li>
            );
          })}
        </ul>
      </nav>

      {/* User Profile Pill at bottom */}
      <div className="sidebar-user-footer">
        <div className="user-profile-card">
          <div
            className="user-avatar-circle"
            onClick={() => setCurrentPage('settings')}
            title="Account Settings"
            role="button"
            tabIndex={0}
          >
            {initials}
          </div>
          <div className="user-info-text" onClick={() => setCurrentPage('settings')} style={{ cursor: 'pointer' }}>
            <span className="user-name" title={fullName}>{fullName}</span>
            <span className="role-text" style={{ fontSize: '11.5px', color: '#64748b' }}>
              {user?.email || ''}
            </span>
          </div>
          <button
            type="button"
            className="logout-btn"
            onClick={logoutUser}
            title="Log Out"
            aria-label="Log Out"
          >
            <LogOut size={16} />
          </button>
        </div>
      </div>
    </aside>
  );
};
