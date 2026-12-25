import { defineConfig } from 'vite';
import react from '@vitejs/plugin-react';

export default defineConfig({
  appType: 'mpa',
  plugins: [react()],
  // Encryption runs in a worker that loads its own WebAssembly.
  worker: { format: 'es' },
  build: {
    rollupOptions: { input: { landing: 'index.html', design: 'design/index.html', app: 'app/index.html', docs: 'docs/index.html', privacy: 'privacy/index.html', terms: 'terms/index.html' } },
  },
});
