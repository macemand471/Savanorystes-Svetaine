import { resolve } from 'node:path';
import { defineConfig } from 'vite';

const pages = ['index', 'veiklos', 'mokykloms', 'mokytojams', 'organizacijoms', 'privatumas'];

export default defineConfig({
  build: {
    rollupOptions: {
      input: Object.fromEntries(
        pages.map((name) => [name, resolve(import.meta.dirname, `${name}.html`)]),
      ),
    },
  },
  test: {
    environment: 'jsdom',
  },
});
