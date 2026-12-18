import { defineConfig } from 'vite';
import react from '@vitejs/plugin-react';
import { fileURLToPath, URL } from 'node:url';

export default defineConfig({
  plugins: [react()],
  resolve: {
    alias: {
      '@': fileURLToPath(new URL('./src', import.meta.url)),
    },
  },
  build: {
    outDir: './dist',
    emptyOutDir: true,
  },
  server: {
    port: 1420,
    strictPort: true,
    watch: {
      // Exclude Rust/Tauri build artifacts and backend tree so Cargo file locks do not trigger EBUSY on Windows
      ignored: ['**/src-tauri/target/**', '**/src-tauri/**'],
    },
  },
});