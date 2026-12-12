// Kiekvienas HTML faile naudojamas teksto raktas (data-i18n, data-i18n-label...) turi turėti
// vertimą abiem kalbomis – kitaip puslapyje matytųsi pats raktas, pvz. „home.eyebrow“.
import { readFileSync, readdirSync } from 'node:fs';
import { describe, expect, it } from 'vitest';
import { messages } from '../src/js/i18n.js';

const root = `${process.cwd()}/`; // testai leidžiami iš saugyklos šaknies
const SKIP = new Set(['node_modules', 'dist', 'coverage', 'public']);

/** Visi svetainės HTML failai (be node_modules, dist ir pan.), keliai nuo saugyklos šaknies. */
function findHtml(dir = '') {
  return readdirSync(root + dir, { withFileTypes: true }).flatMap((entry) => {
    if (entry.name.startsWith('.') || SKIP.has(entry.name)) return [];
    const path = dir + entry.name;
    if (entry.isDirectory()) return findHtml(`${path}/`);
    return path.endsWith('.html') ? [path] : [];
  });
}

const htmlFiles = findHtml();

describe('HTML tekstų raktai', () => {
  it.each(htmlFiles)('%s – visi raktai išversti', (file) => {
    const html = readFileSync(root + file, 'utf8');
    const keys = [...html.matchAll(/data-i18n(?:-[a-z]+)?="([^"]+)"/g)].map((match) => match[1]);
    const missing = keys.filter((key) => !(key in messages.lt) || !(key in messages.en));
    expect(missing).toEqual([]);
  });
});
