import { resolve } from 'node:path';
import { defineConfig } from 'vite';

const pages = [
  'index',
  'veiklos',
  'mokiniams',
  'mokykloms',
  'mokytojams',
  'organizacijoms',
  'privatumas',
  'registracija',
  'prisijungti',
  'slaptazodis',
  'tevu-sutikimas',
  'el-pastas', // el. pašto patvirtinimo nuoroda iš laiško
  'pranesimai', // „Pranešk man“ patvirtinimo ir atsisakymo nuorodos iš laiškų
  '404', // „Puslapis nerastas“ (public/.htaccess: ErrorDocument 404)
  // Mokinio erdvė (tik prisijungusiam mokiniui)
  'mokinys/index',
  'mokinys/veiklos',
  'mokinys/zemelapis',
  // Organizacijos erdvė (tik prisijungusiai organizacijai)
  'organizacija/index',
  'organizacija/nauja-veikla',
  'organizacija/veikla', // viena veikla: informacija, dalyviai ir valandos (?id=5)
  'organizacija/valandos',
  'organizacija/savanoriai',
  // Mokytojo erdvė (tik prisijungusiam mokytojui)
  'mokytojas/index',
  'mokytojas/veiklos',
  'mokytojas/apie',
  // Mokyklos erdvė (tik prisijungusiai mokyklai): klasės ir veiklos tik jos mokiniams
  'mokykla/index',
  'mokykla/veiklos',
  'mokykla/analitika',
  // Administratoriaus erdvė (tik komandai, rolė admin)
  'admin/index',
];

export default defineConfig({
  build: {
    rollupOptions: {
      input: Object.fromEntries(
        pages.map((name) => [name, resolve(import.meta.dirname, `${name}.html`)]),
      ),
    },
  },
  // Žemėlapio (MapLibre) darbininkas – ES modulis.
  worker: { format: 'es' },
  // Lokaliai /api/... užklausas perduodame PHP serveriui (npm run api).
  server: {
    proxy: { '/api': 'http://localhost:8000' },
  },
  test: {
    environment: 'jsdom',
  },
});
