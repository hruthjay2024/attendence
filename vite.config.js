import { defineConfig } from 'vite';
import react from '@vitejs/plugin-react';

// Vite configuration for Proximity Attendance Tracker
export default defineConfig({
  plugins: [react()],
  server: {
    port: 5173,
    // Proxy API requests to backend Express server running on port 5000
    proxy: {
      '/api': {
        target: 'http://localhost:5000',
        changeOrigin: true,
      },
    },
  },
});
