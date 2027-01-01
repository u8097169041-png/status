import react from '@vitejs/plugin-react';
import { defineConfig } from 'vitest/config';

/** Eigenständige Browser-App: kein Server, keine Datenbank. Alles läuft im Browser. */
export default defineConfig({
  root: import.meta.dirname,
  base: './',
  plugins: [react()],
  server: { port: 5180, host: '127.0.0.1' },
  preview: { port: 3010, strictPort: true, host: '127.0.0.1' },
  build: { outDir: '../dist/sim', emptyOutDir: true, chunkSizeWarningLimit: 1200 },
  test: { include: ['**/*.test.{ts,tsx}'], environment: 'node' },
});
