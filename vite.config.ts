import { defineConfig } from 'vite';
import react from '@vitejs/plugin-react';

// Extra preview hosts are supplied at run time through
// __VITE_ADDITIONAL_SERVER_ALLOWED_HOSTS so no VM hostname is committed here.
export default defineConfig({
  plugins: [react()],
  server: {
    host: '0.0.0.0',
    port: 3000,
    strictPort: true,
  },
  build: {
    target: 'es2020',
    assetsInlineLimit: 2048,
    // Three.js is ~580 kB minified and is deliberately a deferred chunk loaded
    // after first paint, so the default 500 kB warning is noise here.
    chunkSizeWarningLimit: 700,
  },
});
