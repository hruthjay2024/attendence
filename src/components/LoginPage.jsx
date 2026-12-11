import React, { useState } from 'react';
import { Shield, Smartphone, UserPlus, LogIn, Key, Mail, User, AlertCircle, CheckCircle } from 'lucide-react';
import { motion, AnimatePresence } from 'framer-motion';

export default function LoginPage({ onLoginSuccess }) {
  const [activeTab, setActiveTab] = useState('login'); // 'login' | 'register'
  
  // Login Form fields
  const [loginEmail, setLoginEmail] = useState('');
  const [loginPassword, setLoginPassword] = useState('');

  // Register Form fields
  const [regName, setRegName] = useState('');
  const [regEmail, setRegEmail] = useState('');
  const [regPassword, setRegPassword] = useState('');

  const [loading, setLoading] = useState(false);
  const [errorMsg, setErrorMsg] = useState('');
  const [successMsg, setSuccessMsg] = useState('');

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
   * Submit Login Form
   */
  const handleLoginSubmit = async (e) => {
    e.preventDefault();
    if (!loginEmail || !loginPassword) {
      setErrorMsg('Please enter both Email and Password');
      return;
    }

    setLoading(true);
    setErrorMsg('');
    setSuccessMsg('');

    try {
      const response = await fetch('/api/auth/login', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ email: loginEmail.trim(), password: loginPassword }),
      });

      const data = await response.json();
      if (response.ok) {
        onLoginSuccess(data.user);
      } else {
        setErrorMsg(data.error || 'Login failed. Please check your credentials.');
      }
    } catch (err) {
      setErrorMsg('Network error: ' + err.message);
    } finally {
      setLoading(false);
    }
  };

  /**
   * Submit Registration Form (Student self-registration)
   */
  const handleRegisterSubmit = async (e) => {
    e.preventDefault();
    if (!regName || !regEmail || !regPassword) {
      setErrorMsg('All fields are required for registration');
      return;
    }

    setLoading(true);
    setErrorMsg('');
    setSuccessMsg('');

    try {
      const response = await fetch('/api/auth/register', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          name: regName.trim(),
          email: regEmail.trim(),
          password: regPassword,
        }),
      });

      const data = await response.json();
      if (response.ok) {
        setSuccessMsg(data.message || 'Registration successful! Logged in as student.');
        setTimeout(() => {
          onLoginSuccess(data.user);
        }, 800);
      } else {
        setErrorMsg(data.error || 'Registration failed.');
      }
    } catch (err) {
      setErrorMsg('Network error: ' + err.message);
    } finally {
      setLoading(false);
    }
  };

  return (
    <div style={{ maxWidth: '480px', margin: '30px auto' }}>
      <motion.div
        className="card tilt-card"
        onMouseMove={handleMouseMove}
        onMouseLeave={handleMouseLeave}
        initial={{ opacity: 0, y: 20 }}
        animate={{ rotateX: tilt.x, rotateY: tilt.y, opacity: 1, y: 0 }}
        transition={{ type: 'spring', stiffness: 300, damping: 20 }}
        style={{ boxShadow: 'var(--shadow-glow)' }}
      >
        <div style={{ textAlign: 'center', marginBottom: '26px' }}>
          <motion.div
            className="brand-icon"
            style={{ margin: '0 auto 14px auto', width: '60px', height: '60px' }}
            whileHover={{ rotate: 10, scale: 1.05 }}
          >
            <LogIn size={30} />
          </motion.div>
          <h2 style={{ fontSize: '1.6rem', fontWeight: '800' }}>Proximity Attendance System</h2>
          <p style={{ color: 'var(--text-muted)', fontSize: '0.88rem', marginTop: '6px' }}>
            Sign in to access your Teacher or Student panel
          </p>
        </div>

        {/* Tab Switcher: Login vs Register */}
        <div style={{ display: 'flex', gap: '8px', background: 'rgba(11, 15, 25, 0.65)', padding: '5px', borderRadius: 'var(--radius-md)', marginBottom: '22px' }}>
          <button
            type="button"
            className={`tab-btn ${activeTab === 'login' ? 'active' : ''}`}
            style={{ flex: 1, justifyContent: 'center' }}
            onClick={() => { setActiveTab('login'); setErrorMsg(''); setSuccessMsg(''); }}
          >
            <LogIn size={16} /> Login
          </button>
          <button
            type="button"
            className={`tab-btn ${activeTab === 'register' ? 'active' : ''}`}
            style={{ flex: 1, justifyContent: 'center' }}
            onClick={() => { setActiveTab('register'); setErrorMsg(''); setSuccessMsg(''); }}
          >
            <UserPlus size={16} /> New Student Registration
          </button>
        </div>

        {/* Messages */}
        <AnimatePresence>
          {errorMsg && (
            <motion.div
              className="notice-box danger"
              initial={{ opacity: 0, y: -10 }}
              animate={{ opacity: 1, y: 0 }}
              exit={{ opacity: 0 }}
            >
              <AlertCircle size={18} style={{ flexShrink: 0 }} />
              <div>{errorMsg}</div>
            </motion.div>
          )}

          {successMsg && (
            <motion.div
              className="notice-box success"
              initial={{ opacity: 0, y: -10 }}
              animate={{ opacity: 1, y: 0 }}
              exit={{ opacity: 0 }}
            >
              <CheckCircle size={18} style={{ flexShrink: 0 }} />
              <div>{successMsg}</div>
            </motion.div>
          )}
        </AnimatePresence>

        {/* 1. LOGIN FORM */}
        {activeTab === 'login' && (
          <form onSubmit={handleLoginSubmit}>

            <div className="form-group">
              <label className="form-label" htmlFor="login-email">
                <Mail size={14} style={{ verticalAlign: 'middle', marginRight: '6px' }} /> Email Address
              </label>
              <input
                id="login-email"
                type="email"
                className="input-field"
                placeholder="your.email@gmail.com"
                value={loginEmail}
                onChange={(e) => setLoginEmail(e.target.value)}
                required
              />
            </div>

            <div className="form-group">
              <label className="form-label" htmlFor="login-password">
                <Key size={14} style={{ verticalAlign: 'middle', marginRight: '6px' }} /> Password
              </label>
              <input
                id="login-password"
                type="password"
                className="input-field"
                placeholder="••••••••"
                value={loginPassword}
                onChange={(e) => setLoginPassword(e.target.value)}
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
              <LogIn size={18} />
              {loading ? 'Authenticating...' : 'Sign In'}
            </motion.button>
          </form>
        )}

        {/* 2. STUDENT REGISTRATION FORM */}
        {activeTab === 'register' && (
          <form onSubmit={handleRegisterSubmit}>
            <div className="notice-box info" style={{ marginBottom: '18px', fontSize: '0.82rem' }}>
              Students can register here to create a new attendance account.
            </div>

            <div className="form-group">
              <label className="form-label" htmlFor="reg-name">
                <User size={14} style={{ verticalAlign: 'middle', marginRight: '6px' }} /> Full Name
              </label>
              <input
                id="reg-name"
                type="text"
                className="input-field"
                placeholder="e.g. John Doe"
                value={regName}
                onChange={(e) => setRegName(e.target.value)}
                required
              />
            </div>

            <div className="form-group">
              <label className="form-label" htmlFor="reg-email">
                <Mail size={14} style={{ verticalAlign: 'middle', marginRight: '6px' }} /> Student Email Address
              </label>
              <input
                id="reg-email"
                type="email"
                className="input-field"
                placeholder="student@gmail.com"
                value={regEmail}
                onChange={(e) => setRegEmail(e.target.value)}
                required
              />
            </div>

            <div className="form-group">
              <label className="form-label" htmlFor="reg-password">
                <Key size={14} style={{ verticalAlign: 'middle', marginRight: '6px' }} /> Create Password
              </label>
              <input
                id="reg-password"
                type="password"
                className="input-field"
                placeholder="••••••••"
                value={regPassword}
                onChange={(e) => setRegPassword(e.target.value)}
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
              <UserPlus size={18} />
              {loading ? 'Creating Account...' : 'Register as Student'}
            </motion.button>
          </form>
        )}
      </motion.div>
    </div>
  );
}
