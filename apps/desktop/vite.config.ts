import react from '@vitejs/plugin-react';
import { defineConfig } from 'vite';

export default defineConfig({
  plugins: [react()],
  resolve: {
    dedupe: ['react', 'react-dom'],
  },
  clearScreen: false,
  server: {
    host: '127.0.0.1',
    port: 3402,
    strictPort: true,
    watch: { ignored: ['**/src-tauri/**'] },
  },
});
