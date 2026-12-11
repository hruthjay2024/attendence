import React, { useState, useEffect } from 'react';
import { History, Users, Eye, CheckCircle2 } from 'lucide-react';
import { motion, AnimatePresence } from 'framer-motion';

/**
 * SessionHistory Component
 * Displays past attendance sessions recorded in SQLite DB and allows inspecting details.
 */
export default function SessionHistory() {
  const [sessions, setSessions] = useState([]);
  const [loading, setLoading] = useState(true);
  const [selectedSession, setSelectedSession] = useState(null);
  const [selectedAttendance, setSelectedAttendance] = useState([]);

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

  const fetchSessionsHistory = async () => {
    setLoading(true);
    try {
      const response = await fetch('/api/sessions');
      if (response.ok) {
        const data = await response.json();
        setSessions(data.sessions || []);
      }
    } catch (err) {
      console.error('Error fetching sessions history:', err);
    } finally {
      setLoading(false);
    }
  };

  const viewSessionDetails = async (session) => {
    setSelectedSession(session);
    try {
      const response = await fetch(`/api/session/${session.id}/attendance`);
      if (response.ok) {
        const data = await response.json();
        setSelectedAttendance(data.attendance || []);
      }
    } catch (err) {
      console.error('Error fetching session details:', err);
    }
  };

  useEffect(() => {
    fetchSessionsHistory();
  }, []);

  return (
    <div className="session-history">
      <motion.div
        className="card tilt-card"
        onMouseMove={handleMouseMove}
        onMouseLeave={handleMouseLeave}
        initial={{ opacity: 0, y: 15 }}
        animate={{ rotateX: tilt.x, rotateY: tilt.y, opacity: 1, y: 0 }}
        transition={{ type: 'spring', stiffness: 300, damping: 20 }}
      >
        <h2 className="card-title">
          <History style={{ color: 'var(--accent-cyan)' }} />
          Past Attendance Sessions
        </h2>
        <p className="card-subtitle">
          Historical log of sessions and student attendance records stored in SQLite database.
        </p>

        {loading ? (
          <p style={{ color: 'var(--text-muted)' }}>Loading sessions history...</p>
        ) : sessions.length === 0 ? (
          <p style={{ color: 'var(--text-muted)' }}>No past sessions found.</p>
        ) : (
          <div className="table-container">
            <table className="data-table">
              <thead>
                <tr>
                  <th>Subject</th>
                  <th>Start Time</th>
                  <th>End Time</th>
                  <th>Status</th>
                  <th>Total Students</th>
                  <th>Action</th>
                </tr>
              </thead>
              <tbody>
                <AnimatePresence>
                  {sessions.map((sess, idx) => (
                    <motion.tr
                      key={sess.id}
                      initial={{ opacity: 0, y: 10 }}
                      animate={{ opacity: 1, y: 0 }}
                      transition={{ duration: 0.2, delay: idx * 0.04 }}
                    >
                      <td style={{ fontWeight: '600' }}>{sess.subject}</td>
                      <td>{new Date(sess.start_time).toLocaleString()}</td>
                      <td>{sess.end_time ? new Date(sess.end_time).toLocaleString() : '—'}</td>
                      <td>
                        <span className={`badge ${sess.status === 'active' ? 'badge-success' : 'badge-info'}`}>
                          {sess.status.toUpperCase()}
                        </span>
                      </td>
                      <td>
                        <strong>{sess.student_count || 0}</strong> students
                      </td>
                      <td>
                        <motion.button
                          onClick={() => viewSessionDetails(sess)}
                          className="btn btn-outline"
                          style={{ padding: '5px 12px', fontSize: '0.8rem' }}
                          whileHover={{ scale: 1.04 }}
                          whileTap={{ scale: 0.96 }}
                        >
                          <Eye size={14} /> View Roster
                        </motion.button>
                      </td>
                    </motion.tr>
                  ))}
                </AnimatePresence>
              </tbody>
            </table>
          </div>
        )}
      </motion.div>

      {/* Selected Session Roster Modal / Detail View */}
      <AnimatePresence>
        {selectedSession && (
          <motion.div
            className="card"
            style={{ borderLeft: '4px solid var(--primary)' }}
            initial={{ opacity: 0, y: 20 }}
            animate={{ opacity: 1, y: 0 }}
            exit={{ opacity: 0, y: 20 }}
            transition={{ duration: 0.3 }}
          >
            <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: '16px' }}>
              <h3 style={{ fontSize: '1.2rem', fontWeight: '700' }}>Roster Details: {selectedSession.subject}</h3>
              <button
                onClick={() => setSelectedSession(null)}
                className="btn btn-outline"
                style={{ padding: '5px 14px', fontSize: '0.8rem' }}
              >
                Close
              </button>
            </div>

            <p style={{ fontSize: '0.85rem', color: 'var(--text-muted)', marginBottom: '16px' }}>
              Session ID: <code style={{ fontFamily: 'var(--font-mono)', color: 'var(--accent-cyan)' }}>{selectedSession.id}</code> | Total Present: {selectedAttendance.length}
            </p>

            {selectedAttendance.length === 0 ? (
              <p style={{ color: 'var(--text-muted)', fontSize: '0.9rem' }}>No student records for this session.</p>
            ) : (
              <div className="table-container">
                <table className="data-table">
                  <thead>
                    <tr>
                      <th>#</th>
                      <th>Student Name</th>
                      <th>Time Marked</th>
                      <th>Signal Strength (RSSI)</th>
                      <th>Status</th>
                    </tr>
                  </thead>
                  <tbody>
                    {selectedAttendance.map((rec, i) => (
                      <tr key={rec.id}>
                        <td>{i + 1}</td>
                        <td style={{ fontWeight: '600' }}>{rec.student_name}</td>
                        <td>{new Date(rec.timestamp).toLocaleTimeString()}</td>
                        <td style={{ fontFamily: 'var(--font-mono)', color: 'var(--accent-cyan)' }}>
                          {rec.rssi_value === -60 ? 'PIN / QR Code' : `${rec.rssi_value} dBm`}
                        </td>
                        <td>
                          <span className="badge badge-success">
                            <CheckCircle2 size={12} /> Present
                          </span>
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            )}
          </motion.div>
        )}
      </AnimatePresence>
    </div>
  );
}
