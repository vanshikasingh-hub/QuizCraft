import React, { useState, useRef, useEffect } from 'react';
import { useQuiz } from '../../context/QuizContext';
import { Bell, GraduationCap, CheckCircle2, Info } from 'lucide-react';
import './Header.css';

export const Header = () => {
  const { user, currentPage, setCurrentPage, notifications, markAllNotificationsRead } = useQuiz();
  const [showNotifications, setShowNotifications] = useState(false);
  const notifRef = useRef(null);

  useEffect(() => {
    const handleOutsideClick = (e) => {
      if (notifRef.current && !notifRef.current.contains(e.target)) {
        setShowNotifications(false);
      }
    };
    document.addEventListener('mousedown', handleOutsideClick);
    return () => document.removeEventListener('mousedown', handleOutsideClick);
  }, []);

  const unreadCount = (notifications || []).filter(n => !n.isRead).length;

  const fullName = (user?.name || 'Student').trim();
  const initials = fullName
    .split(/\s+/)
    .filter(Boolean)
    .slice(0, 2)
    .map(n => n[0].toUpperCase())
    .join('') || 'S';

  const getPageTitle = () => {
    switch (currentPage) {
      case 'dashboard':
        return {
          title: `Welcome back, ${fullName}!`,
          desc: 'Track your practice sessions, explore verified questions, and improve every day.'
        };
      case 'setup':
        return {
          title: 'Quiz Setup',
          desc: 'Choose your topic, difficulty, question count, and assessment mode.'
        };
      case 'active-quiz':
        return {
          title: 'Quiz Session',
          desc: 'Stay focused and select the best answers.'
        };
      case 'results':
        return {
          title: 'Quiz Results',
          desc: "Here's a breakdown of your quiz performance and solutions."
        };
      case 'analytics':
        return {
          title: 'My Performance',
          desc: 'Analyze topic-wise accuracy, time-wise trends, and recent attempts.'
        };
      case 'question-bank':
        return {
          title: 'Question Bank',
          desc: 'Browse, filter, and manage verified questions across all educational sources.'
        };
      case 'admin':
        return {
          title: 'Question Sources',
          desc: 'Explore connected open educational repositories and sync logs.'
        };
      case 'settings':
        return {
          title: 'Account Settings',
          desc: 'Manage your profile details, password, and quiz preferences.'
        };
      default:
        return {
          title: 'QuizCraft',
          desc: 'Smart Quiz & Mock Test Platform'
        };
    }
  };

  const headerInfo = getPageTitle();

  return (
    <header className="qc-header">
      {/* Mobile brand header */}
      <div className="mobile-brand-bar">
        <div className="mobile-logo" onClick={() => setCurrentPage('dashboard')} role="button" tabIndex={0}>
          <div className="mobile-logo-icon">
            <GraduationCap size={18} color="#ffffff" />
          </div>
          <span className="mobile-brand-name">QuizCraft</span>
        </div>
      </div>

      {/* Desktop greeting info */}
      <div className="header-text-container">
        <h1 className="header-greeting">{headerInfo.title}</h1>
        <p className="header-subtext">{headerInfo.desc}</p>
      </div>

      {/* Real User Activity Notifications & Avatar */}
      <div className="header-actions">
        <div className="notification-wrapper" ref={notifRef}>
          <button
            type="button"
            className="header-icon-btn"
            onClick={() => setShowNotifications(prev => !prev)}
            aria-label="Notifications"
            aria-expanded={showNotifications}
            title="Activity Notifications"
          >
            <Bell size={20} />
            {unreadCount > 0 && <span className="notification-badge-dot" aria-label={`${unreadCount} unread`} />}
          </button>

          {showNotifications && (
            <div className="notification-dropdown" role="region" aria-label="Notifications">
              <div className="notification-dropdown-header">
                <span className="notif-header-title">Activity</span>
                {unreadCount > 0 ? (
                  <button
                    type="button"
                    onClick={markAllNotificationsRead}
                    style={{
                      background: 'none',
                      border: 'none',
                      color: '#2563eb',
                      fontSize: '12px',
                      fontWeight: 600,
                      cursor: 'pointer'
                    }}
                  >
                    Mark all read
                  </button>
                ) : (
                  <span className="badge badge-neutral">{notifications.length}</span>
                )}
              </div>

              <div className="notification-list">
                {notifications.length === 0 ? (
                  <div style={{ padding: '20px 14px', textAlign: 'center', fontSize: '13px', color: '#64748b' }}>
                    No notifications yet. Activity from your quizzes and account updates will appear here.
                  </div>
                ) : (
                  notifications.map(n => (
                    <div key={n.id} className={`notification-item ${!n.isRead ? 'notif-unread' : ''}`}>
                      {n.type === 'success' ? (
                        <CheckCircle2 size={15} className="notif-icon" />
                      ) : (
                        <Info size={15} className="notif-icon" />
                      )}
                      <div className="notif-body">
                        <div className="notif-text">{n.title}</div>
                        {n.message && (
                          <div className="notif-time" style={{ color: '#475569' }}>{n.message}</div>
                        )}
                        <div className="notif-time">
                          {new Date(n.createdAt).toLocaleString([], {
                            month: 'short',
                            day: 'numeric',
                            hour: '2-digit',
                            minute: '2-digit'
                          })}
                        </div>
                      </div>
                    </div>
                  ))
                )}
              </div>
            </div>
          )}
        </div>

        <button
          type="button"
          className="header-avatar-btn"
          onClick={() => setCurrentPage('settings')}
          title={`${fullName} — Account Settings`}
          style={{ border: 'none', background: 'none', padding: 0 }}
        >
          <div className="avatar-img-placeholder">{initials}</div>
        </button>
      </div>
    </header>
  );
};
