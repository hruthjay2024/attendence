import sqlite3 from 'sqlite3';
import path from 'path';
import { fileURLToPath } from 'url';

// Resolve directory path for ES modules
const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);
const dbPath = path.resolve(__dirname, 'attendance.db');

// Initialize SQLite database instance
const db = new sqlite3.Database(dbPath, (err) => {
  if (err) {
    console.error('❌ Failed to connect to SQLite database:', err.message);
  } else {
    console.log(`✅ Connected to SQLite database at: ${dbPath}`);
  }
});

// Enable foreign key constraints
db.run('PRAGMA foreign_keys = ON');

/**
 * Initialize Database Schema:
 * 1. Users table: Teacher and Student accounts (with pre-seeded credentials)
 * 2. Sessions table: Class sessions started by teachers (with 6-digit session PIN code)
 * 3. Attendance table: Student check-in records (BLE proximity or QR/PIN scanner)
 */
db.serialize(() => {
  // 1. Create Users table
  db.run(`
    CREATE TABLE IF NOT EXISTS users (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      email TEXT UNIQUE NOT NULL,
      password TEXT NOT NULL,
      name TEXT NOT NULL,
      role TEXT NOT NULL CHECK (role IN ('teacher', 'student'))
    )
  `);

  // Seed default Teacher and Student accounts if they don't exist
  db.get(`SELECT COUNT(*) as count FROM users`, (err, row) => {
    if (!err && row && row.count === 0) {
      console.log('🌱 Seeding default Teacher and Student accounts...');
      
      // Teacher account: hruthikg42@gmail.com / 12345
      db.run(
        `INSERT INTO users (email, password, name, role) VALUES (?, ?, ?, ?)`,
        ['hruthikg42@gmail.com', '12345', 'Prof. Hruthik G', 'teacher']
      );

      // Student account: hruj0304@gmail.com / 12345
      db.run(
        `INSERT INTO users (email, password, name, role) VALUES (?, ?, ?, ?)`,
        ['hruj0304@gmail.com', '12345', 'Hruj Student', 'student']
      );
      
      console.log('✅ Accounts seeded successfully!');
    }
  });

  // 2. Create Sessions table
  db.run(`
    CREATE TABLE IF NOT EXISTS sessions (
      id TEXT PRIMARY KEY,
      subject TEXT NOT NULL,
      start_time TEXT NOT NULL,
      end_time TEXT,
      status TEXT NOT NULL CHECK (status IN ('active', 'ended')),
      ble_service_uuid TEXT NOT NULL,
      session_code TEXT
    )
  `, () => {
    // Ensure session_code column exists in case sessions table was created earlier
    db.run(`ALTER TABLE sessions ADD COLUMN session_code TEXT`, () => {
      // Ignore error if column already exists
    });
  });

  // 3. Create Attendance table
  db.run(`
    CREATE TABLE IF NOT EXISTS attendance (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      session_id TEXT NOT NULL,
      student_name TEXT NOT NULL,
      timestamp TEXT NOT NULL,
      rssi_value REAL NOT NULL,
      status TEXT NOT NULL DEFAULT 'present',
      FOREIGN KEY (session_id) REFERENCES sessions (id) ON DELETE CASCADE,
      UNIQUE(session_id, student_name)
    )
  `);

  console.log('✅ SQLite Database Schema & Accounts Initialized');
});

/**
 * Promise-based wrapper helpers for database queries
 */
export const dbRun = (sql, params = []) => {
  return new Promise((resolve, reject) => {
    db.run(sql, params, function (err) {
      if (err) reject(err);
      else resolve(this);
    });
  });
};

export const dbGet = (sql, params = []) => {
  return new Promise((resolve, reject) => {
    db.get(sql, params, (err, row) => {
      if (err) reject(err);
      else resolve(row);
    });
  });
};

export const dbAll = (sql, params = []) => {
  return new Promise((resolve, reject) => {
    db.all(sql, params, (err, rows) => {
      if (err) reject(err);
      else resolve(rows);
    });
  });
};

export default db;
