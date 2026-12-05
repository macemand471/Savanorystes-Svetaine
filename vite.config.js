import { resolve } from 'node:path';
import { defineConfig } from 'vite';

const page = (name) => resolve(import.meta.dirname, name);

export default defineConfig({
  build: {
    rollupOptions: {
      input: {
        main: page('index.html'),
        veiklos: page('veiklos.html'),
        apie: page('apie.html'),
        kontaktai: page('kontaktai.html'),
      },
    },
  },
  test: {
    environment: 'jsdom',
  },
});
