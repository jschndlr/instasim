import { defineConfig } from 'vite';
import { resolve } from 'node:path';

export default defineConfig({
  build: {
    rollupOptions: {
      input: {
        main: resolve(import.meta.dirname, 'index.html'),
        days: resolve(import.meta.dirname, 'days.html'),
        pond: resolve(import.meta.dirname, 'pond.html'),
      },
    },
  },
});
