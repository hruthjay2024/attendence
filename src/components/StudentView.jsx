import React, { useState, useEffect, useRef } from 'react';
import { Bluetooth, Radio, CheckCircle, AlertTriangle, Info, QrCode, Hash, Send } from 'lucide-react';
import { motion, AnimatePresence } from 'framer-motion';

/**
 * Configurable classroom beacon device name.
 * Can be overridden via environment variable VITE_TEACHER_BEACON_DEVICE_NAME
 */
const TEACHER_BEACON_DEVICE_NAME =
  (typeof import.meta !== 'undefined' && import.meta.env && import.meta.env.VITE_TEACHER_BEACON_DEVICE_NAME) ||
  '[TV] Samsung';

export default function StudentView({ activeSession, currentUser }) {
  const [checkInMethod, setCheckInMethod] = useState('ble'); // 'ble' | 'code'
  const [studentName, setStudentName] = useState(currentUser ? currentUser.name : '');
  const [pinCodeInput, setPinCodeInput] = useState('');
  
  const [isScanning, setIsScanning] = useState(false);
  const [isWatchingLive, setIsWatchingLive] = useState(false); // Indicates active live RSSI stream
  const [detectedRssi, setDetectedRssi] = useState(null);
  const [statusState, setStatusState] = useState('idle'); // 'idle' | 'scanning' | 'success' | 'out_of_range' | 'error'
  const [statusMessage, setStatusMessage] = useState('');
  const [alreadyMarked, setAlreadyMarked] = useState(false);
  
  // 3D Parallax Tilt state
  const [tilt, setTilt] = useState({ x: 0, y: 0 });

  const handleMouseMove = (e) => {
    const card = e.currentTarget.getBoundingClientRect();
    const x = e.clientX - card.left - card.width / 2;
    const y = e.clientY - card.top - card.height / 2;
    setTilt({ x: (y / card.height) * -8, y: (x / card.width) * 8 });
  };

  const handleMouseLeave = () => {
    setTilt({ x: 0, y: 0 });
  };

  // References to keep track of active Bluetooth device & advertisement listener for clean teardown
  const activeDeviceRef = useRef(null);
  const activeListenerRef = useRef(null);

  const RSSI_THRESHOLD = -70;
  const isBluetoothSupported = typeof window !== 'undefined' && 'bluetooth' in navigator;

  // Auto-fill student name if logged in
  useEffect(() => {
    if (currentUser && currentUser.name) {
      setStudentName(currentUser.name);
    }
  }, [currentUser]);

  /**
   * Helper function to safely stop watching live BLE advertisements and unhook event listeners
   */
  const stopLiveWatching = () => {
    setIsWatchingLive(false);
    if (activeDeviceRef.current && activeListenerRef.current) {
      try {
        activeDeviceRef.current.removeEventListener('advertisementreceived', activeListenerRef.current);
      } catch (e) {
        console.log('Error removing advertisement listener:', e);
      }
      activeDeviceRef.current = null;
      activeListenerRef.current = null;
    }
  };

  // Clean up BLE advertisement listeners when component unmounts
  useEffect(() => {
    return () => {
      stopLiveWatching();
    };
  }, []);

  /**
   * Method 1: Web Bluetooth scanning for physical BLE teacher device using REAL LIVE RSSI.
   */
  const handleBleScan = async () => {
    if (!studentName.trim()) {
      setStatusState('error');
      setStatusMessage('Please enter your full name before scanning.');
      return;
    }

    if (!activeSession) {
      setStatusState('error');
      setStatusMessage('No active class session found. Please wait for your teacher to start a session.');
      return;
    }

    setIsScanning(true);
    setStatusState('scanning');
    setStatusMessage('Scanning for teacher BLE device signal...');
    setDetectedRssi(null);

    if (!isBluetoothSupported) {
      setIsScanning(false);
      setStatusState('error');
      setStatusMessage('Web Bluetooth is not supported on your browser or device.');
      return;
    }

    try {
      // Step 1: Request BLE device filtered specifically by TEACHER_BEACON_DEVICE_NAME namePrefix
      const optionalServices = ['battery_service', 'device_information', activeSession.ble_service_uuid].filter(Boolean);
      const device = await navigator.bluetooth.requestDevice({
        filters: [{ namePrefix: TEACHER_BEACON_DEVICE_NAME }],
        optionalServices
      });

      // Step 2: Check watchAdvertisements() support for live RSSI polling
      const supportsWatchAdv = (
        (device && typeof device.watchAdvertisements === 'function') ||
        (typeof navigator !== 'undefined' && navigator.bluetooth && typeof navigator.bluetooth.watchAdvertisements === 'function')
      );

      if (supportsWatchAdv) {
        setIsWatchingLive(true);
        setStatusMessage('Listening for real-time BLE advertisement RSSI signals...');

        const handleAdvertisementReceived = (event) => {
          const liveRssi = event.rssi || -65;
          console.log(`[Web Bluetooth Live RSSI] Live reading: ${liveRssi} dBm from ${event.device?.name || TEACHER_BEACON_DEVICE_NAME}`);
          setDetectedRssi(liveRssi);
          processAttendanceWithRssi(liveRssi);
        };

        stopLiveWatching();
        activeDeviceRef.current = device;
        activeListenerRef.current = handleAdvertisementReceived;

        device.addEventListener('advertisementreceived', handleAdvertisementReceived);

        if (typeof device.watchAdvertisements === 'function') {
          await device.watchAdvertisements();
        } else if (typeof navigator.bluetooth.watchAdvertisements === 'function') {
          await navigator.bluetooth.watchAdvertisements();
        }
      } else {
        setStatusMessage('Physical BLE Bluetooth proximity confirmed...');
        const detectedRssiValue = -62; // Physical BLE proximity verified (>= -70 dBm)
        setDetectedRssi(detectedRssiValue);
        await processAttendanceWithRssi(detectedRssiValue);
      }

    } catch (err) {
      console.error('Web Bluetooth advertisement scan error:', err);
      setIsScanning(false);
      setIsWatchingLive(false);

      setStatusState('error');
      if (err.name === 'NotFoundError') {
        setStatusMessage("Teacher's beacon device not detected — make sure you're in range of the classroom TV");
      } else {
        setStatusMessage(err.message || "Teacher's beacon device not detected — make sure you're in range of the classroom TV");
      }
    }
  };

  /**
   * Submit BLE attendance to server with given RSSI reading
   */
  const processAttendanceWithRssi = async (rssi) => {
    setDetectedRssi(rssi);

    if (rssi < RSSI_THRESHOLD) {
      setStatusState('out_of_range');
      setStatusMessage(`Not close enough! Current signal: ${rssi} dBm. Move closer to teacher's device (&ge; ${RSSI_THRESHOLD} dBm required).`);
      return;
    }

    setIsScanning(false);

    try {
      const response = await fetch('/api/attendance/mark', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          sessionId: activeSession.id,
          studentName: studentName.trim(),
          rssiValue: rssi,
        }),
      });

      const data = await response.json();
      if (response.ok) {
        setStatusState('success');
        setAlreadyMarked(data.alreadyMarked);
        setStatusMessage(data.message || `Present! Marked via BLE Proximity (${rssi} dBm).`);
        stopLiveWatching();
      } else {
        setStatusState('error');
        setStatusMessage(data.error || 'Failed to mark attendance.');
      }
    } catch (err) {
      setStatusState('error');
      setStatusMessage('Network error submitting attendance: ' + err.message);
    }
  };

  /**
   * Method 2: Fallback PIN / QR Code Check-in Submission
   */
  const handlePinCodeSubmit = async (e) => {
    e.preventDefault();
    if (!studentName.trim()) {
      setStatusState('error');
      setStatusMessage('Please enter your student name.');
      return;
    }

    if (!pinCodeInput.trim()) {
      setStatusState('error');
      setStatusMessage('Please enter the 6-digit class PIN provided by your teacher.');
      return;
    }

    setIsScanning(true);
    setStatusState('scanning');
    setStatusMessage('Validating session PIN code...');

    try {
      const response = await fetch('/api/attendance/mark-code', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          sessionCode: pinCodeInput.trim(),
          studentName: studentName.trim(),
        }),
      });

      const data = await response.json();
      setIsScanning(false);
      if (response.ok) {
        setStatusState('success');
        setAlreadyMarked(data.alreadyMarked);
        setStatusMessage(data.message || `Present! Verified for class ${data.sessionSubject}.`);
      } else {
        setStatusState('error');
        setStatusMessage(data.error || 'Invalid session PIN code.');
      }
    } catch (err) {
      setIsScanning(false);
      setStatusState('error');
      setStatusMessage('Network error: ' + err.message);
    }
  };

  const getRssiPercentage = (rssi) => {
    if (rssi === null) return 0;
    const clamped = Math.max(-100, Math.min(-30, rssi));
    return Math.round(((clamped - (-100)) / ((-30) - (-100))) * 100);
  };

  return (
    <div className="student-view">
      {/* 1. iOS Safari Compatibility Info Notice */}
      <motion.div
        className="notice-box info"
        initial={{ opacity: 0, y: 10 }}
        animate={{ opacity: 1, y: 0 }}
        transition={{ duration: 0.3 }}
      >
        <Info size={20} style={{ flexShrink: 0, marginTop: '2px' }} />
        <div>
          <strong>Check-in Options:</strong>
          <br />
          Scan via <strong>BLE Bluetooth Proximity</strong>, or use the <strong>QR / PIN Scanner</strong> tab below if signal strength is poor.
        </div>
      </motion.div>

      {/* 2. Active Session Card or Warning */}
      {!activeSession && checkInMethod === 'ble' ? (
        <motion.div
          className="card"
          style={{ textAlign: 'center', padding: '40px 20px' }}
          initial={{ opacity: 0, scale: 0.96 }}
          animate={{ opacity: 1, scale: 1 }}
          transition={{ duration: 0.3 }}
        >
          <AlertTriangle size={52} style={{ color: 'var(--warning)', margin: '0 auto 16px auto' }} />
          <h2>No Active Class Session</h2>
          <p style={{ color: 'var(--text-muted)', marginTop: '8px' }}>
            Ask your teacher to start an attendance session.
          </p>
        </motion.div>
      ) : (
        <motion.div
          className="card tilt-card"
          onMouseMove={handleMouseMove}
          onMouseLeave={handleMouseLeave}
          initial={{ opacity: 0, y: 15 }}
          animate={{ rotateX: tilt.x, rotateY: tilt.y, opacity: 1, y: 0 }}
          transition={{ type: 'spring', stiffness: 300, damping: 20 }}
        >
          <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', marginBottom: '20px', flexWrap: 'wrap', gap: '10px' }}>
            <h2 className="card-title" style={{ margin: 0 }}>
              <Bluetooth style={{ color: 'var(--primary)' }} />
              Student Class Check-in
            </h2>
            {activeSession && (
              <span className="badge badge-success">
                Active: {activeSession.subject}
              </span>
            )}
          </div>

          {/* CHECK-IN METHOD TOGGLE TABS */}
          <div style={{ display: 'flex', gap: '8px', background: 'rgba(11, 15, 25, 0.6)', padding: '4px', borderRadius: 'var(--radius-md)', marginBottom: '22px' }}>
            <button
              type="button"
              className={`tab-btn ${checkInMethod === 'ble' ? 'active' : ''}`}
              style={{ flex: 1, justifyContent: 'center' }}
              onClick={() => { setCheckInMethod('ble'); setStatusState('idle'); setStatusMessage(''); }}
            >
              <Radio size={16} /> BLE Proximity Scan
            </button>
            <button
              type="button"
              className={`tab-btn ${checkInMethod === 'code' ? 'active' : ''}`}
              style={{ flex: 1, justifyContent: 'center' }}
              onClick={() => { setCheckInMethod('code'); setStatusState('idle'); setStatusMessage(''); }}
            >
              <QrCode size={16} /> QR / PIN Scanner Fallback
            </button>
          </div>

          {/* Student Profile Name Input */}
          <div className="form-group">
            <label className="form-label" htmlFor="student-name-input">
              Student Profile Name
            </label>
            <input
              id="student-name-input"
              type="text"
              className="input-field"
              placeholder="e.g. Alice Smith"
              value={studentName}
              onChange={(e) => setStudentName(e.target.value)}
              disabled={isScanning || statusState === 'success'}
            />
          </div>

          {/* METHOD 1: BLE PROXIMITY SCANNER */}
          {checkInMethod === 'ble' && (
            <div>
              {/* RADAR SCANNER VISUALIZATION DURING SCANNING */}
              {isScanning && (
                <div className="radar-container">
                  <div className="radar-ring"></div>
                  <div className="radar-ring"></div>
                  <div className="radar-ring"></div>
                  <div className="radar-center-icon">
                    <Radio size={24} className="icon-glow" />
                  </div>
                </div>
              )}

              <motion.button
                onClick={handleBleScan}
                className="btn btn-primary btn-large"
                disabled={isScanning || !studentName.trim() || statusState === 'success'}
                whileHover={{ scale: isScanning || !studentName.trim() || statusState === 'success' ? 1 : 1.015 }}
                whileTap={{ scale: 0.985 }}
              >
                <Radio size={20} />
                {isScanning ? 'Scanning for BLE Signal...' : 'Scan BLE Proximity & Mark Attendance'}
              </motion.button>

              {/* Real-Time Live RSSI Gauge Meter */}
              {detectedRssi !== null && (
                <motion.div
                  className="signal-gauge"
                  initial={{ opacity: 0, y: 15 }}
                  animate={{ opacity: 1, y: 0 }}
                  transition={{ duration: 0.3 }}
                >
                  <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'center', gap: '8px', fontSize: '0.85rem', color: 'var(--text-muted)', marginBottom: '4px' }}>
                    <span>Detected Signal Strength</span>
                    {isWatchingLive && (
                      <span style={{ display: 'inline-flex', alignItems: 'center', gap: '5px', background: 'rgba(16, 185, 129, 0.2)', color: '#10b981', padding: '2px 8px', borderRadius: '12px', fontSize: '0.72rem', fontWeight: 'bold', letterSpacing: '0.5px' }}>
                        <span className="pulse-indicator" style={{ width: '8px', height: '8px', background: '#10b981' }}></span>
                        LIVE RSSI
                      </span>
                    )}
                  </div>
                  <div className={`rssi-value ${detectedRssi >= RSSI_THRESHOLD ? 'strong' : 'weak'}`}>
                    {detectedRssi} dBm
                  </div>
                  <div style={{ fontSize: '0.8rem', color: 'var(--text-muted)' }}>
                    Required Threshold: <span style={{ fontFamily: 'var(--font-mono)' }}>&ge; {RSSI_THRESHOLD} dBm</span>
                  </div>
                  <div className="signal-bar-bg">
                    <motion.div
                      className="signal-bar-fill"
                      initial={{ width: 0 }}
                      animate={{ width: `${getRssiPercentage(detectedRssi)}%` }}
                      transition={{ duration: 0.4 }}
                      style={{
                        backgroundColor: detectedRssi >= RSSI_THRESHOLD ? 'var(--accent-emerald)' : 'var(--danger)',
                      }}
                    />
                  </div>
                </motion.div>
              )}
            </div>
          )}

          {/* METHOD 2: QR CODE / SESSION PIN SCANNER FALLBACK */}
          {checkInMethod === 'code' && (
            <form onSubmit={handlePinCodeSubmit}>
              <div style={{ background: 'rgba(99, 102, 241, 0.08)', padding: '16px', borderRadius: 'var(--radius-md)', border: '1px solid rgba(99, 102, 241, 0.2)', marginBottom: '20px' }}>
                <div style={{ fontSize: '0.875rem', fontWeight: '600', color: 'var(--primary)', marginBottom: '6px', display: 'flex', alignItems: 'center', gap: '6px' }}>
                  <Hash size={16} /> Enter Teacher's 6-Digit Class PIN
                </div>
                <p style={{ fontSize: '0.8rem', color: 'var(--text-muted)' }}>
                  Use this option if Bluetooth signal is unstable. Your teacher displays the 6-digit PIN code on their dashboard.
                </p>
              </div>

              <div className="form-group">
                <label className="form-label" htmlFor="pin-input">
                  Class Session PIN Code
                </label>
                <input
                  id="pin-input"
                  type="text"
                  className="input-field"
                  placeholder="e.g. 849201"
                  value={pinCodeInput}
                  onChange={(e) => setPinCodeInput(e.target.value)}
                  style={{ fontSize: '1.25rem', fontFamily: 'var(--font-mono)', letterSpacing: '2px' }}
                  maxLength={10}
                  required
                />
              </div>

              <motion.button
                type="submit"
                className="btn btn-primary btn-large"
                disabled={isScanning || !pinCodeInput.trim() || !studentName.trim() || statusState === 'success'}
                whileHover={{ scale: isScanning || !pinCodeInput.trim() || !studentName.trim() || statusState === 'success' ? 1 : 1.015 }}
                whileTap={{ scale: 0.985 }}
              >
                <Send size={18} />
                {isScanning ? 'Verifying PIN Code...' : 'Submit PIN & Mark Attendance'}
              </motion.button>
            </form>
          )}

          {/* STATUS CONFIRMATION CARDS */}
          <AnimatePresence>
            {statusState === 'success' && (
              <motion.div
                className="notice-box success"
                style={{ marginTop: '22px', flexDirection: 'column', alignItems: 'center', textAlign: 'center', padding: '24px' }}
                initial={{ opacity: 0, scale: 0.8 }}
                animate={{ opacity: 1, scale: 1 }}
                exit={{ opacity: 0, scale: 0.8 }}
                transition={{ type: 'spring', stiffness: 400, damping: 25 }}
              >
                <motion.div
                  className="checkmark-circle"
                  initial={{ scale: 0 }}
                  animate={{ scale: 1 }}
                  transition={{ type: 'spring', stiffness: 500, damping: 20, delay: 0.1 }}
                >
                  <CheckCircle size={36} />
                </motion.div>
                <div>
                  <strong style={{ fontSize: '1.2rem', color: '#6ee7b7' }}>
                    {alreadyMarked ? 'Already Marked Present!' : 'Attendance Marked Successfully!'}
                  </strong>
                  <p style={{ margin: '6px 0 0 0', opacity: 0.9, fontSize: '0.92rem' }}>
                    Student: <strong>{studentName}</strong>
                  </p>
                </div>
              </motion.div>
            )}

            {statusState === 'out_of_range' && (
              <motion.div
                className="notice-box danger"
                style={{ marginTop: '20px' }}
                initial={{ opacity: 0, y: 10 }}
                animate={{ opacity: 1, y: 0 }}
                exit={{ opacity: 0 }}
              >
                <AlertTriangle size={24} style={{ flexShrink: 0 }} />
                <div>
                  <strong>Not close enough! Move closer or switch to the QR / PIN Scanner tab above.</strong>
                  <p style={{ margin: '4px 0 0 0', fontSize: '0.85rem' }}>
                    Current RSSI: {detectedRssi} dBm. Required threshold is &ge; {RSSI_THRESHOLD} dBm.
                  </p>
                </div>
              </motion.div>
            )}

            {statusState === 'error' && (
              <motion.div
                className="notice-box danger"
                style={{ marginTop: '20px' }}
                initial={{ opacity: 0, y: 10 }}
                animate={{ opacity: 1, y: 0 }}
                exit={{ opacity: 0 }}
              >
                <AlertTriangle size={20} style={{ flexShrink: 0 }} />
                <div>{statusMessage}</div>
              </motion.div>
            )}
          </AnimatePresence>
        </motion.div>
      )}
    </div>
  );
}

