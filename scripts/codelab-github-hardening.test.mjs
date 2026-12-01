import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
const src = readFileSync(new URL('../src/pages/Codelab.tsx', import.meta.url), 'utf8');
test('GitHub request helper has cache, dedupe, pacing and secondary-limit detection', () => {
  assert.match(src, /githubCache = new Map/);
  assert.match(src, /githubInflight = new Map/);
  assert.match(src, /350 - \(Date\.now\(\) - githubLastRequestAt\)/);
  assert.match(src, /secondary rate limit/i);
  assert.match(src, /retry-after/);
});
test('repo refresh is catalog-only and redundant repo-count request is removed', () => {
  assert.match(src, /const refreshRepositories=async/);
  assert.match(src, /cachePrefix.*githubCache\.delete/);
  assert.match(src, /onClick=\{\(\)=>void refreshRepositories\(\)\}/);
  assert.doesNotMatch(src, /user\/repos\?per_page=1(?:&|$)/);
});
test('Premium repo pagination is bounded and refresh catalog is capped for free tier', () => {
  assert.match(src, /page\s*<=\s*10/);
  assert.match(src, /catalog\.slice\(0, 10\)/);
});
