import React, { useState, useEffect } from 'react';
import { Radio, Shield, Smartphone, History, LogOut, UserCheck } from 'lucide-react';
import { motion, AnimatePresence } from 'framer-motion';
import TeacherView from './components/TeacherView';
import StudentView from './components/StudentView';
import SessionHistory from './components/SessionHistory';
import LoginPage from './components/LoginPage';

export default function App() {
  // Restore logged in user session from localStorage if available
  const [currentUser, setCurrentUser] = useState(() => {
    try {
      const saved = localStorage.getItem('attendance_user');
      return saved ? JSON.parse(saved) : null;
    } catch (e) {
      return null;
    }
  });

  const [activeTab, setActiveTab] = useState('teacher'); // 'teacher' | 'student' | 'history'
  const [activeSession, setActiveSession] = useState(null);

  // Synchronize active tab based on logged in role
  useEffect(() => {
    if (currentUser) {
      if (currentUser.role === 'teacher') {
        setActiveTab('teacher');
      } else {
        setActiveTab('student');
      }
    }
  }, [currentUser]);

  // Fetch current active session from Express API
  const checkActiveSession = async () => {
    try {
      const response = await fetch('/api/session/active');
      if (response.ok) {
        const data = await response.json();
        setActiveSession(data.activeSession);
      }
    } catch (err) {
      console.error('Error checking active session:', err);
    }
  };

  useEffect(() => {
    checkActiveSession();
    const interval = setInterval(checkActiveSession, 5000);
    return () => clearInterval(interval);
  }, []);

  /**
   * Handle user login success
   */
  const handleLoginSuccess = (user) => {
    setCurrentUser(user);
    try {
      localStorage.setItem('attendance_user', JSON.stringify(user));
    } catch (e) {}
  };

  /**
   * Handle user logout
   */
  const handleLogout = () => {
    setCurrentUser(null);
    try {
      localStorage.removeItem('attendance_user');
    } catch (e) {}
  };

  const renderBackgroundOrbs = () => (
    <div className="bg-orb-container" aria-hidden="true">
      <div className="bg-orb orb-1"></div>
      <div className="bg-orb orb-2"></div>
      <div className="bg-orb orb-3"></div>
      <div className="bg-orb orb-4"></div>
    </div>
  );

  // If user is not logged in, render LoginPage
  if (!currentUser) {
    return (
      <>
        {renderBackgroundOrbs()}
        <div className="app-container">
          <motion.header
            className="navbar"
            style={{ justifyContent: 'center' }}
            initial={{ opacity: 0, y: -20 }}
            animate={{ opacity: 1, y: 0 }}
            transition={{ duration: 0.4 }}
          >
            <div className="brand">
              <div className="brand-icon">
                <Radio size={24} />
              </div>
              <div>
                <div className="brand-title">Proximity Attendance Tracker</div>
                <div className="brand-subtitle">BLE & QR Code Proximity System</div>
              </div>
            </div>
          </motion.header>

          <LoginPage onLoginSuccess={handleLoginSuccess} />
        </div>
      </>
    );
  }

  return (
    <>
      {renderBackgroundOrbs()}
      <div className="app-container">
      {/* HEADER NAVBAR */}
      <motion.header
        className="navbar"
        initial={{ opacity: 0, y: -20 }}
        animate={{ opacity: 1, y: 0 }}
        transition={{ duration: 0.4, ease: [0.16, 1, 0.3, 1] }}
      >
        <div className="brand">
          <div className="brand-icon">
            <Radio size={24} />
          </div>
          <div>
            <div className="brand-title">Proximity Attendance Tracker</div>
            <div className="brand-subtitle">
              Logged in as: <strong style={{ color: 'var(--text-main)' }}>{currentUser.name}</strong> ({currentUser.email})
            </div>
          </div>
        </div>

        {/* ROLE-RESTRICTED NAVIGATION TABS */}
        <div style={{ display: 'flex', alignItems: 'center', gap: '16px' }}>
          <nav className="nav-tabs">
            {currentUser.role === 'teacher' && (
              <>
                <button
                  className={`tab-btn ${activeTab === 'teacher' ? 'active' : ''}`}
                  onClick={() => setActiveTab('teacher')}
                >
                  <Shield size={16} /> Teacher Panel
                </button>

                <button
                  className={`tab-btn ${activeTab === 'history' ? 'active' : ''}`}
                  onClick={() => setActiveTab('history')}
                >
                  <History size={16} /> History Log
                </button>
              </>
            )}

            {currentUser.role === 'student' && (
              <button
                className={`tab-btn ${activeTab === 'student' ? 'active' : ''}`}
                onClick={() => setActiveTab('student')}
              >
                <Smartphone size={16} /> Student Check-in
              </button>
            )}
          </nav>

          {/* USER PROFILE BADGE & LOGOUT BUTTON */}
          <div style={{ display: 'flex', alignItems: 'center', gap: '8px' }}>
            <span className={`badge ${currentUser.role === 'teacher' ? 'badge-info' : 'badge-success'}`}>
              <UserCheck size={12} /> {currentUser.role.toUpperCase()}
            </span>

            <button
              onClick={handleLogout}
              className="btn btn-outline"
              style={{ padding: '6px 12px', fontSize: '0.8rem' }}
              title="Logout"
            >
              <LogOut size={14} /> Logout
            </button>
          </div>
        </div>
      </motion.header>

      {/* ACTIVE SESSION BANNER */}
      <AnimatePresence>
        {activeSession && currentUser.role === 'teacher' && activeTab !== 'teacher' && (
          <motion.div
            className="session-status-bar"
            onClick={() => setActiveTab('teacher')}
            style={{ cursor: 'pointer' }}
            initial={{ opacity: 0, height: 0 }}
            animate={{ opacity: 1, height: 'auto' }}
            exit={{ opacity: 0, height: 0 }}
            transition={{ duration: 0.3 }}
          >
            <div style={{ display: 'flex', alignItems: 'center', gap: '12px' }}>
              <div className="pulse-indicator"></div>
              <div>
                <strong style={{ fontSize: '0.95rem' }}>Active Session: {activeSession.subject}</strong>
                <div style={{ fontSize: '0.8rem', color: 'var(--text-muted)' }}>
                  PIN: {activeSession.session_code} | Started at {new Date(activeSession.start_time).toLocaleTimeString()}
                </div>
              </div>
            </div>
            <span className="badge badge-success">Live Broadcast Active</span>
          </motion.div>
        )}
      </AnimatePresence>

      {/* MAIN VIEW CONTENT */}
      <main>
        <AnimatePresence mode="wait">
          {currentUser.role === 'teacher' && activeTab === 'teacher' && (
            <motion.div
              key="teacher"
              initial={{ opacity: 0, y: 15 }}
              animate={{ opacity: 1, y: 0 }}
              exit={{ opacity: 0, y: -15 }}
              transition={{ duration: 0.3, ease: [0.16, 1, 0.3, 1] }}
            >
              <TeacherView
                activeSession={activeSession}
                setActiveSession={setActiveSession}
                onSessionEnded={checkActiveSession}
              />
            </motion.div>
          )}

          {currentUser.role === 'teacher' && activeTab === 'history' && (
            <motion.div
              key="history"
              initial={{ opacity: 0, y: 15 }}
              animate={{ opacity: 1, y: 0 }}
              exit={{ opacity: 0, y: -15 }}
              transition={{ duration: 0.3, ease: [0.16, 1, 0.3, 1] }}
            >
              <SessionHistory />
            </motion.div>
          )}

          {currentUser.role === 'student' && (
            <motion.div
              key="student"
              initial={{ opacity: 0, y: 15 }}
              animate={{ opacity: 1, y: 0 }}
              exit={{ opacity: 0, y: -15 }}
              transition={{ duration: 0.3, ease: [0.16, 1, 0.3, 1] }}
            >
              <StudentView activeSession={activeSession} currentUser={currentUser} />
            </motion.div>
          )}
        </AnimatePresence>
      </main>
    </div>
  </>
);
}
