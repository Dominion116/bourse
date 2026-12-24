import { defineConfig } from 'vite';
import react from '@vitejs/plugin-react';

export default defineConfig({
  appType: 'mpa',
  plugins: [react()],
  build: {
    rollupOptions: { input: { landing: 'index.html', design: 'design/index.html', app: 'app/index.html', docs: 'docs/index.html' } },
  },
});
