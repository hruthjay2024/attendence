import React, { useState, useEffect } from 'react';
import { Play, Square, Users, Radio, Clock, RefreshCw, CheckCircle2, QrCode, Hash } from 'lucide-react';
import { motion, AnimatePresence } from 'framer-motion';

/**
 * TeacherView Component
 * Allows teachers to start a new class attendance session,
 * display active session BLE beacon & 6-digit Session PIN / QR code,
 * monitor real-time student check-ins, and end active sessions.
 */
export default function TeacherView({ activeSession, setActiveSession, onSessionEnded }) {
  const [subject, setSubject] = useState('');
  const [loading, setLoading] = useState(false);
  const [attendanceList, setAttendanceList] = useState([]);
  const [lastRefreshed, setLastRefreshed] = useState(null);
  const [errorMsg, setErrorMsg] = useState('');

  // 3D Parallax Tilt state
  const [tilt, setTilt] = useState({ x: 0, y: 0 });

  const handleMouseMove = (e) => {
    const card = e.currentTarget.getBoundingClientRect();
    const x = e.clientX - card.left - card.width / 2;
    const y = e.clientY - card.top - card.height / 2;
    setTilt({ x: (y / card.height) * -6, y: (x / card.width) * 6 });
  };

  const handleMouseLeave = () => {
    setTilt({ x: 0, y: 0 });
  };

  /**
   * Fetch active session & live student list from Express backend
   */
  const fetchLiveAttendance = async (sessionId) => {
    if (!sessionId) return;
    try {
      const response = await fetch(`/api/session/${sessionId}/attendance`);
      if (response.ok) {
        const data = await response.json();
        setAttendanceList(data.attendance || []);
        setLastRefreshed(new Date().toLocaleTimeString());
      }
    } catch (err) {
      console.error('Error fetching live attendance:', err);
    }
  };

  // Setup 3-second auto-refresh polling interval when a session is active
  useEffect(() => {
    if (!activeSession) return;

    fetchLiveAttendance(activeSession.id);
    const interval = setInterval(() => {
      fetchLiveAttendance(activeSession.id);
    }, 3000);

    return () => clearInterval(interval);
  }, [activeSession]);

  /**
   * Start a new class attendance session
   */
  const handleStartSession = async (e) => {
    e.preventDefault();
    if (!subject.trim()) {
      setErrorMsg('Please enter a subject name (e.g. Computer Networks CS101)');
      return;
    }

    setLoading(true);
    setErrorMsg('');

    try {
      const response = await fetch('/api/session/start', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ subject: subject.trim() }),
      });

      const data = await response.json();
      if (response.ok) {
        setActiveSession(data.session);
        setSubject('');
      } else {
        setErrorMsg(data.error || 'Failed to start session');
      }
    } catch (err) {
      setErrorMsg('Network error while starting session: ' + err.message);
    } finally {
      setLoading(false);
    }
  };

  /**
   * End the current class attendance session
   */
  const handleEndSession = async () => {
    if (!activeSession) return;
    setLoading(true);

    try {
      const response = await fetch('/api/session/end', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ sessionId: activeSession.id }),
      });

      if (response.ok) {
        setActiveSession(null);
        setAttendanceList([]);
        if (onSessionEnded) onSessionEnded();
      } else {
        const data = await response.json();
        setErrorMsg(data.error || 'Failed to end session');
      }
    } catch (err) {
      setErrorMsg('Network error ending session: ' + err.message);
    } finally {
      setLoading(false);
    }
  };

  return (
    <div className="teacher-view">
      {/* 1. START SESSION FORM (When no session is active) */}
      {!activeSession ? (
        <motion.div
          className="card tilt-card"
          onMouseMove={handleMouseMove}
          onMouseLeave={handleMouseLeave}
          initial={{ opacity: 0, y: 15 }}
          animate={{ rotateX: tilt.x, rotateY: tilt.y, opacity: 1, y: 0 }}
          transition={{ type: 'spring', stiffness: 300, damping: 20 }}
        >
          <h2 className="card-title">
            <Radio style={{ color: 'var(--primary)' }} />
            Start New Attendance Session
          </h2>
          <p className="card-subtitle">
            Enter your class subject. Students can auto-scan via BLE Proximity or enter the class PIN/QR code.
          </p>

          {errorMsg && (
            <div className="notice-box danger">
              {errorMsg}
            </div>
          )}

          <form onSubmit={handleStartSession}>
            <div className="form-group">
              <label className="form-label" htmlFor="subject-input">
                Subject / Class Name
              </label>
              <input
                id="subject-input"
                type="text"
                className="input-field"
                placeholder="e.g. Distributed Systems 101"
                value={subject}
                onChange={(e) => setSubject(e.target.value)}
                required
              />
            </div>

            <motion.button
              type="submit"
              className="btn btn-primary btn-large"
              disabled={loading}
              whileHover={{ scale: loading ? 1 : 1.015 }}
              whileTap={{ scale: 0.985 }}
            >
              <Play size={20} />
              {loading ? 'Starting Session...' : 'Start Session & Broadcast BLE Signal'}
            </motion.button>
          </form>
        </motion.div>
      ) : (
        /* 2. ACTIVE SESSION DASHBOARD & LIVE ROSTER */
        <motion.div
          initial={{ opacity: 0, y: 15 }}
          animate={{ opacity: 1, y: 0 }}
          transition={{ duration: 0.3 }}
        >
          {/* Active Session Status Bar */}
          <div className="card" style={{ borderLeft: '4px solid var(--accent-emerald)' }}>
            <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'flex-start', flexWrap: 'wrap', gap: '16px' }}>
              <div>
                <div style={{ display: 'flex', alignItems: 'center', gap: '10px', marginBottom: '6px' }}>
                  <div className="pulse-indicator"></div>
                  <span className="badge badge-success">ACTIVE BROADCAST SESSION</span>
                </div>
                <h2 style={{ fontSize: '1.6rem', fontWeight: '800' }}>{activeSession.subject}</h2>
                <div style={{ display: 'flex', gap: '18px', color: 'var(--text-muted)', fontSize: '0.85rem', marginTop: '10px', flexWrap: 'wrap' }}>
                  <span><Clock size={14} style={{ verticalAlign: 'middle' }} /> Started: {new Date(activeSession.start_time).toLocaleTimeString()}</span>
                  <span><Radio size={14} style={{ verticalAlign: 'middle' }} /> BLE UUID: <code style={{ fontFamily: 'var(--font-mono)', color: 'var(--accent-cyan)' }}>{activeSession.ble_service_uuid}</code></span>
                </div>
              </div>

              <motion.button
                onClick={handleEndSession}
                className="btn btn-danger"
                disabled={loading}
                whileHover={{ scale: 1.03 }}
                whileTap={{ scale: 0.97 }}
              >
                <Square size={18} />
                {loading ? 'Ending...' : 'End Session'}
              </motion.button>
            </div>

            {/* CLASS SESSION PIN CODE & QR SCANNER FALLBACK CARD */}
            <div style={{ marginTop: '22px', padding: '18px', background: 'rgba(11, 15, 25, 0.65)', border: '1px solid var(--border-glow)', borderRadius: 'var(--radius-md)', display: 'flex', alignItems: 'center', justifyContent: 'space-between', flexWrap: 'wrap', gap: '16px' }}>
              <div>
                <div style={{ fontSize: '0.8rem', color: 'var(--text-muted)', fontWeight: '700', textTransform: 'uppercase', letterSpacing: '0.05em' }}>
                  Backup Check-in (If BLE signal is weak)
                </div>
                <div style={{ display: 'flex', alignItems: 'center', gap: '8px', marginTop: '4px' }}>
                  <Hash size={24} style={{ color: 'var(--accent-cyan)' }} />
                  <span style={{ fontSize: '1.9rem', fontWeight: '800', fontFamily: 'var(--font-mono)', letterSpacing: '4px', color: 'var(--accent-cyan)' }}>
                    {activeSession.session_code || '849201'}
                  </span>
                </div>
                <p style={{ fontSize: '0.8rem', color: 'var(--text-muted)', marginTop: '2px' }}>
                  Students can enter this 6-digit Class PIN in their Student Panel if Bluetooth signal is unstable.
                </p>
              </div>

              {/* QR Code Graphic Box */}
              <div style={{ display: 'flex', alignItems: 'center', gap: '14px', background: 'rgba(255, 255, 255, 0.05)', padding: '12px 18px', borderRadius: 'var(--radius-md)', border: '1px solid var(--border-color)' }}>
                <QrCode size={48} style={{ color: 'var(--text-main)' }} />
                <div style={{ fontSize: '0.78rem', color: 'var(--text-muted)' }}>
                  <strong>QR / PIN Active</strong>
                  <br />
                  Code: <code style={{ fontFamily: 'var(--font-mono)', color: 'var(--accent-cyan)' }}>{activeSession.session_code}</code>
                </div>
              </div>
            </div>
          </div>

          {/* Live Attendance Student List */}
          <div className="card">
            <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: '18px', flexWrap: 'wrap', gap: '12px' }}>
              <div>
                <h3 className="card-title" style={{ margin: 0 }}>
                  <Users style={{ color: 'var(--accent-cyan)' }} />
                  Live Attendance Roster
                </h3>
                <p className="card-subtitle" style={{ margin: '4px 0 0 0' }}>
                  Students present in class (
                  <motion.span
                    key={attendanceList.length}
                    initial={{ scale: 1.5, color: '#10b981' }}
                    animate={{ scale: 1, color: 'var(--text-main)' }}
                    transition={{ duration: 0.3 }}
                    style={{ fontWeight: 'bold', display: 'inline-block' }}
                  >
                    {attendanceList.length}
                  </motion.span> marked)
                </p>
              </div>

              <motion.button
                onClick={() => fetchLiveAttendance(activeSession.id)}
                className="btn btn-outline"
                style={{ padding: '7px 16px', fontSize: '0.85rem' }}
                whileHover={{ scale: 1.03 }}
                whileTap={{ scale: 0.97 }}
              >
                <RefreshCw size={14} />
                Refreshed {lastRefreshed || 'Just now'}
              </motion.button>
            </div>

            {attendanceList.length === 0 ? (
              <div style={{ textAlign: 'center', padding: '44px 20px', color: 'var(--text-muted)' }}>
                <Radio size={44} style={{ opacity: 0.3, marginBottom: '14px' }} />
                <p>Waiting for students to check in via BLE or Class PIN...</p>
              </div>
            ) : (
              <div className="table-container">
                <table className="data-table">
                  <thead>
                    <tr>
                      <th>#</th>
                      <th>Student Name</th>
                      <th>Time Marked</th>
                      <th>Signal (RSSI) / Method</th>
                      <th>Status</th>
                    </tr>
                  </thead>
                  <tbody>
                    <AnimatePresence initial={false}>
                      {attendanceList.map((record, index) => (
                        <motion.tr
                          key={record.id || index}
                          initial={{ opacity: 0, x: -12 }}
                          animate={{ opacity: 1, x: 0 }}
                          exit={{ opacity: 0, height: 0 }}
                          transition={{ duration: 0.25, delay: index * 0.03 }}
                        >
                          <td>{index + 1}</td>
                          <td style={{ fontWeight: '600' }}>{record.student_name}</td>
                          <td>{new Date(record.timestamp).toLocaleTimeString()}</td>
                          <td>
                            <span style={{ fontFamily: 'var(--font-mono)', color: 'var(--accent-cyan)' }}>
                              {record.rssi_value === -60 ? 'PIN / QR Code' : `${record.rssi_value} dBm`}
                            </span>
                          </td>
                          <td>
                            <span className="badge badge-success">
                              <CheckCircle2 size={12} /> Present
                            </span>
                          </td>
                        </motion.tr>
                      ))}
                    </AnimatePresence>
                  </tbody>
                </table>
              </div>
            )}
          </div>
        </motion.div>
      )}
    </div>
  );
}
