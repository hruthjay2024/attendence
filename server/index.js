import express from 'express';
import cors from 'cors';
import path from 'path';
import { fileURLToPath } from 'url';
import fs from 'fs';
import { dbRun, dbGet, dbAll } from './db.js';

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);

const app = express();
const PORT = process.env.PORT || 5000;

// Enable Middleware
app.use(cors());
app.use(express.json());

/**
 * ----------------------------------------------------
 * AUTHENTICATION & USER MANAGEMENT ROUTES
 * ----------------------------------------------------
 */

/**
 * POST /api/auth/login
 * Body: { email: string, password: string }
 */
app.post('/api/auth/login', async (req, res) => {
  try {
    const { email, password } = req.body;

    if (!email || !password) {
      return res.status(400).json({ error: 'Email and password are required' });
    }

    const cleanEmail = email.trim().toLowerCase();

    // Query user record from SQLite DB
    const user = await dbGet(`SELECT id, email, name, role, password FROM users WHERE email = ?`, [cleanEmail]);

    if (!user || user.password !== password) {
      return res.status(401).json({ error: 'Invalid email or password' });
    }

    // Omit password from user response object
    const userProfile = {
      id: user.id,
      email: user.email,
      name: user.name,
      role: user.role,
    };

    console.log(`🔑 Successful login: ${user.name} (${user.email}) as ${user.role}`);
    return res.json({
      message: 'Login successful',
      user: userProfile,
    });
  } catch (err) {
    console.error('Login error:', err);
    return res.status(500).json({ error: 'Login failed: ' + err.message });
  }
});

/**
 * POST /api/auth/register
 * Description: Registers a new student account
 * Body: { name: string, email: string, password: string }
 */
app.post('/api/auth/register', async (req, res) => {
  try {
    const { name, email, password } = req.body;

    if (!name || !email || !password) {
      return res.status(400).json({ error: 'All fields (Name, Email, Password) are required' });
    }

    const cleanEmail = email.trim().toLowerCase();
    const cleanName = name.trim();

    // Check if email is already registered
    const existing = await dbGet(`SELECT id FROM users WHERE email = ?`, [cleanEmail]);
    if (existing) {
      return res.status(400).json({ error: 'An account with this email already exists. Please login instead.' });
    }

    // Insert new student account into SQLite database
    const result = await dbRun(
      `INSERT INTO users (email, password, name, role) VALUES (?, ?, ?, 'student')`,
      [cleanEmail, password, cleanName]
    );

    const newUser = {
      id: result.lastID,
      email: cleanEmail,
      name: cleanName,
      role: 'student',
    };

    console.log(`📝 Registered new student: ${cleanName} (${cleanEmail})`);
    return res.status(201).json({
      message: 'Registration successful! Welcome, ' + cleanName,
      user: newUser,
    });
  } catch (err) {
    console.error('Registration error:', err);
    return res.status(500).json({ error: 'Registration failed: ' + err.message });
  }
});

/**
 * ----------------------------------------------------
 * SESSION MANAGEMENT ROUTES
 * ----------------------------------------------------
 */

/**
 * 1. POST /api/session/start
 * Description: Creates a new active attendance session with 6-digit PIN code.
 * Body: { subject: string, ble_service_uuid?: string }
 */
app.post('/api/session/start', async (req, res) => {
  try {
    const { subject, ble_service_uuid } = req.body;

    if (!subject || subject.trim() === '') {
      return res.status(400).json({ error: 'Subject name is required' });
    }

    // Generate unique session ID, UUID for Bluetooth scanning, and a random 6-digit PIN code
    const sessionId = 'sess_' + Date.now() + '_' + Math.random().toString(36).substring(2, 7);
    const startTime = new Date().toISOString();
    const targetBleUuid = ble_service_uuid || '0000feaa-0000-1000-8000-00805f9b34fb';
    // 6-digit numeric class session PIN for QR scanner fallback
    const sessionCode = Math.floor(100000 + Math.random() * 900000).toString();

    // End any existing active sessions before starting a new one
    await dbRun(
      `UPDATE sessions SET status = 'ended', end_time = ? WHERE status = 'active'`,
      [startTime]
    );

    // Insert new session into SQLite database
    await dbRun(
      `INSERT INTO sessions (id, subject, start_time, status, ble_service_uuid, session_code) VALUES (?, ?, ?, 'active', ?, ?)`,
      [sessionId, subject.trim(), startTime, targetBleUuid, sessionCode]
    );

    const newSession = await dbGet(`SELECT * FROM sessions WHERE id = ?`, [sessionId]);
    console.log(`📌 Started new session: "${subject}" (${sessionId}) [PIN: ${sessionCode}]`);
    
    return res.status(201).json({
      message: 'Session started successfully',
      session: newSession,
    });
  } catch (err) {
    console.error('Error starting session:', err);
    return res.status(500).json({ error: 'Failed to start session: ' + err.message });
  }
});

/**
 * 2. POST /api/session/end
 * Description: Ends an active session.
 */
app.post('/api/session/end', async (req, res) => {
  try {
    const { sessionId } = req.body;
    const endTime = new Date().toISOString();

    let result;
    if (sessionId) {
      result = await dbRun(
        `UPDATE sessions SET status = 'ended', end_time = ? WHERE id = ? AND status = 'active'`,
        [endTime, sessionId]
      );
    } else {
      result = await dbRun(
        `UPDATE sessions SET status = 'ended', end_time = ? WHERE status = 'active'`,
        [endTime]
      );
    }

    console.log(`🛑 Session ended at ${endTime}`);
    return res.json({
      message: 'Session ended successfully',
      endedAt: endTime,
      changes: result.changes,
    });
  } catch (err) {
    console.error('Error ending session:', err);
    return res.status(500).json({ error: 'Failed to end session: ' + err.message });
  }
});

/**
 * 3. GET /api/session/active
 * Description: Returns the currently active session details.
 */
app.get('/api/session/active', async (req, res) => {
  try {
    const activeSession = await dbGet(
      `SELECT * FROM sessions WHERE status = 'active' ORDER BY start_time DESC LIMIT 1`
    );

    if (!activeSession) {
      return res.json({ activeSession: null });
    }

    const countRow = await dbGet(
      `SELECT COUNT(*) as count FROM attendance WHERE session_id = ?`,
      [activeSession.id]
    );

    return res.json({
      activeSession: {
        ...activeSession,
        studentCount: countRow ? countRow.count : 0,
      },
    });
  } catch (err) {
    console.error('Error fetching active session:', err);
    return res.status(500).json({ error: 'Failed to fetch active session' });
  }
});

/**
 * 4. GET /api/sessions
 * Description: Retrieves all sessions for teacher history log.
 */
app.get('/api/sessions', async (req, res) => {
  try {
    const sessions = await dbAll(
      `SELECT s.*, COUNT(a.id) as student_count 
       FROM sessions s 
       LEFT JOIN attendance a ON s.id = a.session_id 
       GROUP BY s.id 
       ORDER BY s.start_time DESC`
    );
    return res.json({ sessions });
  } catch (err) {
    console.error('Error fetching sessions:', err);
    return res.status(500).json({ error: 'Failed to fetch sessions history' });
  }
});

/**
 * 5. POST /api/attendance/mark
 * Description: Records student attendance using BLE signal proximity.
 * Body: { sessionId: string, studentName: string, rssiValue: number }
 */
app.post('/api/attendance/mark', async (req, res) => {
  try {
    const { sessionId, studentName, rssiValue } = req.body;

    if (!sessionId || !studentName || studentName.trim() === '') {
      return res.status(400).json({ error: 'Session ID and Student Name are required' });
    }

    const session = await dbGet(`SELECT * FROM sessions WHERE id = ?`, [sessionId]);
    if (!session) {
      return res.status(404).json({ error: 'Session not found' });
    }

    if (session.status !== 'active') {
      return res.status(400).json({ error: 'This session has ended.' });
    }

    const timestamp = new Date().toISOString();
    const cleanStudentName = studentName.trim();
    const rssi = typeof rssiValue === 'number' ? rssiValue : -65;

    try {
      await dbRun(
        `INSERT INTO attendance (session_id, student_name, timestamp, rssi_value, status) VALUES (?, ?, ?, ?, 'present')`,
        [sessionId, cleanStudentName, timestamp, rssi]
      );
      console.log(`✅ Marked present (BLE): "${cleanStudentName}" for session ${sessionId}`);

      const record = await dbGet(
        `SELECT * FROM attendance WHERE session_id = ? AND student_name = ?`,
        [sessionId, cleanStudentName]
      );

      return res.status(201).json({
        message: `Attendance marked successfully via BLE! Welcome, ${cleanStudentName}.`,
        alreadyMarked: false,
        attendance: record,
      });
    } catch (insertErr) {
      if (insertErr.message && insertErr.message.includes('UNIQUE constraint failed')) {
        const existingRecord = await dbGet(
          `SELECT * FROM attendance WHERE session_id = ? AND student_name = ?`,
          [sessionId, cleanStudentName]
        );
        return res.json({
          message: `Already marked present!`,
          alreadyMarked: true,
          attendance: existingRecord,
        });
      }
      throw insertErr;
    }
  } catch (err) {
    console.error('Error marking attendance:', err);
    return res.status(500).json({ error: 'Failed to record attendance: ' + err.message });
  }
});

/**
 * 6. POST /api/attendance/mark-code
 * Description: Fallback option to mark attendance using session 6-digit PIN code or scanned QR code payload.
 * Body: { sessionCode: string, studentName: string }
 */
app.post('/api/attendance/mark-code', async (req, res) => {
  try {
    const { sessionCode, studentName } = req.body;

    if (!sessionCode || !studentName || studentName.trim() === '') {
      return res.status(400).json({ error: 'Session PIN Code and Student Name are required' });
    }

    const cleanCode = sessionCode.trim();
    const cleanStudentName = studentName.trim();

    // Find active session matching code or ID payload
    const session = await dbGet(
      `SELECT * FROM sessions WHERE (session_code = ? OR id = ?) AND status = 'active'`,
      [cleanCode, cleanCode]
    );

    if (!session) {
      return res.status(404).json({ error: 'Invalid or expired Class Session Code. Please check code with teacher.' });
    }

    const timestamp = new Date().toISOString();
    // Use -60 dBm nominal RSSI for PIN/QR scanner verification
    const nominalRssi = -60;

    try {
      await dbRun(
        `INSERT INTO attendance (session_id, student_name, timestamp, rssi_value, status) VALUES (?, ?, ?, ?, 'present')`,
        [session.id, cleanStudentName, timestamp, nominalRssi]
      );
      console.log(`✅ Marked present (QR/PIN Scanner): "${cleanStudentName}" for session ${session.id}`);

      const record = await dbGet(
        `SELECT * FROM attendance WHERE session_id = ? AND student_name = ?`,
        [session.id, cleanStudentName]
      );

      return res.status(201).json({
        message: `Attendance marked successfully via QR/PIN Scanner! Welcome, ${cleanStudentName}.`,
        alreadyMarked: false,
        attendance: record,
        sessionSubject: session.subject,
      });
    } catch (insertErr) {
      if (insertErr.message && insertErr.message.includes('UNIQUE constraint failed')) {
        const existingRecord = await dbGet(
          `SELECT * FROM attendance WHERE session_id = ? AND student_name = ?`,
          [session.id, cleanStudentName]
        );
        return res.json({
          message: `Already marked present!`,
          alreadyMarked: true,
          attendance: existingRecord,
          sessionSubject: session.subject,
        });
      }
      throw insertErr;
    }
  } catch (err) {
    console.error('Error marking attendance via code:', err);
    return res.status(500).json({ error: 'Failed to record attendance: ' + err.message });
  }
});

/**
 * 7. GET /api/session/:id/attendance
 * Description: Returns list of present students for a specific session.
 */
app.get('/api/session/:id/attendance', async (req, res) => {
  try {
    const { id } = req.params;

    const session = await dbGet(`SELECT * FROM sessions WHERE id = ?`, [id]);
    if (!session) {
      return res.status(404).json({ error: 'Session not found' });
    }

    const students = await dbAll(
      `SELECT * FROM attendance WHERE session_id = ? ORDER BY timestamp DESC`,
      [id]
    );

    return res.json({
      session,
      attendance: students,
      totalPresent: students.length,
    });
  } catch (err) {
    console.error('Error fetching attendance list:', err);
    return res.status(500).json({ error: 'Failed to fetch attendance list' });
  }
});

/**
 * Serve static production build files if `dist/` directory exists
 */
const distPath = path.resolve(__dirname, '../dist');
if (fs.existsSync(distPath)) {
  app.use(express.static(distPath));
  app.get('*', (req, res) => {
    res.sendFile(path.resolve(distPath, 'index.html'));
  });
}

// Start HTTP Server
app.listen(PORT, () => {
  console.log(`🚀 Proximity Attendance Server running on http://localhost:${PORT}`);
});
