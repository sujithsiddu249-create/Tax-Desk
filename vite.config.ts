import { defineConfig } from 'vite';
import react from '@vitejs/plugin-react';
export default defineConfig({
  // GitHub Pages serves this project below /Tax-Desk/, rather than from the domain root.
  base: '/Tax-Desk/',
  plugins: [react()],
  server: { host: '127.0.0.1', port: 5174, strictPort: true },
});
