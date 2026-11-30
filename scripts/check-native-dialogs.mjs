import { readdir, readFile } from 'node:fs/promises';
import { join } from 'node:path';
const root = 'src';
const violations = [];
async function walk(dir) {
  for (const entry of await readdir(dir, { withFileTypes: true })) {
    const path = join(dir, entry.name);
    if (entry.isDirectory()) await walk(path);
    else if (/\.(?:ts|tsx|js|jsx)$/.test(entry.name) && !/\.test\./.test(entry.name)) {
      const source = await readFile(path, 'utf8');
      const patterns = [/\bwindow\s*\.\s*(?:confirm|prompt|alert)\s*\(/g, /(?<![\w$.])(?:confirm|alert)\s*\(/g, /(?<![\w$.])prompt\s*\(/g];
      for (const pattern of patterns) for (const match of source.matchAll(pattern)) violations.push(`${path}:${source.slice(0, match.index).split('\n').length}: native popup call`);
    }
  }
}
await walk(root);
if (violations.length) { console.error('Native browser popups are prohibited. Use useDialog().'); console.error(violations.join('\n')); process.exit(1); }
console.log('Native-dialog guard: PASS');
