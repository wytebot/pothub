import { describe, expect, it } from 'vitest';
import { FIX_LIMITS, autoCommitVerdict, commitMessage, errorLocations, excerpt, isHeavyPath, lineDelta, locationsFor, packContext, packageJsonIssues, parseVerdict, priorChangesText, section, suppressionsAdded } from './fixKit';
import { unresolvedImports } from './imports';

const big = (n: number) => Array.from({ length: n }, (_, i) => `const line${i + 1} = ${i + 1}; // padding padding padding`).join('\n');

describe('heavy files', () => {
  it('keeps generated, data and binary files away from the agents', () => {
    expect(['dist/app.min.js', 'public/data.csv', 'src/app.js.map', 'vendor/lib/x.js', 'static/vendor-abc.js', 'a/__snapshots__/x.snap', 'build/app.wasm'].every((p) => isHeavyPath(p))).toBe(true);
    expect(['src/main.ts', 'package.json', 'vite.config.ts', 'README.md'].some((p) => isHeavyPath(p, 1_000))).toBe(false);
  });
  it('allows a named file to be bigger than an ordinary one, and refuses data files that are large', () => {
    expect(isHeavyPath('src/big.ts', 100_000)).toBe(true);
    expect(isHeavyPath('src/big.ts', 100_000, true)).toBe(false);
    expect(isHeavyPath('src/big.ts', 200_000, true)).toBe(true);
    expect(isHeavyPath('data/items.json', 50_000)).toBe(true);
    expect(isHeavyPath('package.json', 50_000)).toBe(false);
  });
});

describe('error locations', () => {
  it('reads tsc, node and vite styles and drops vercel and runner prefixes', () => {
    const locs = errorLocations([
      "src/pages/Doctor.tsx(2,10): error TS2305: Module has no exported member 'x'.",
      '/vercel/path0/src/a/b.ts:41:7 - error', '/home/runner/work/app/app/src/c.js:9:1', 'node_modules/foo/index.js:3:1', 'src/pages/Doctor.tsx(30,1): error',
    ].join('\n'));
    expect(locs['src/pages/Doctor.tsx']).toEqual([2, 30]);
    expect(locs['src/a/b.ts']).toEqual([41]);
    expect(locs['src/c.js']).toEqual([9]);
    expect(Object.keys(locs).some((k) => k.startsWith('node_modules'))).toBe(false);
  });
  it('matches a path named only by its tail', () => {
    expect(locationsFor('web/src/a.ts', { 'src/a.ts': [4, 2], 'other.ts': [1] })).toEqual([2, 4]);
  });
});

describe('excerpts', () => {
  it('returns a short file whole', () => { expect(excerpt('a\nb', [1])).toEqual({ text: 'a\nb', partial: false }); });
  it('shows the top of a large file and a window around the failing line, copied exactly', () => {
    const text = big(2000); const x = excerpt(text, [1500], { max: 6000, radius: 10 });
    expect(x.partial).toBe(true);
    expect(x.text.length).toBeLessThanOrEqual(6000);
    expect(x.text).toContain('const line1 = 1;');
    expect(x.text).toContain('const line1500 = 1500;');
    expect(x.text).toContain('lines 31–1489 omitted');
    expect(x.text).not.toContain('const line800 = 800;');
    // a block of lines taken from a window is found exactly once in the real file
    const win = x.text.split('\n').filter((l) => /^const line149\d /.test(l)).slice(0, 3).join('\n');
    expect(text.split(win).length - 1).toBe(1);
  });
  it('shrinks the windows to stay inside the limit when many lines are named', () => {
    const text = big(3000); const lines = Array.from({ length: 30 }, (_, i) => 100 + i * 90);
    expect(excerpt(text, lines, { max: 9000 }).text.length).toBeLessThanOrEqual(9000);
  });
  it('shows the end of the file when the log names no line', () => { expect(excerpt(big(2000), [], { max: 5000 }).text).toContain('const line2000 = 2000;'); });
});

describe('context budget', () => {
  it('cuts a big file to excerpts, keeps order and leaves out what no longer fits', () => {
    const r = packContext([
      { path: 'src/a.ts', text: big(1500), lines: [700], cap: 10_000 },
      { path: 'package.json', text: '{"name":"x"}', cap: 4_000 },
      { path: 'src/b.ts', text: big(900), cap: 6_000 },
      { path: 'src/c.ts', text: big(900), cap: 6_000 },
    ], 9_000);
    expect(r.blocks.map((b) => b.path)).toEqual(['src/a.ts', 'package.json', 'src/b.ts']);
    expect(r.partial).toContain('src/a.ts');
    expect(r.skipped).toEqual(['src/c.ts']);
    expect(r.blocks.reduce((n, b) => n + b.text.length, 0)).toBeLessThanOrEqual(9_000);
  });
  it('never sends more than the analysis budget in total', () => {
    const entries = Array.from({ length: 20 }, (_, i) => ({ path: `src/f${i}.ts`, text: big(800), cap: 12_000 }));
    expect(packContext(entries).blocks.reduce((n, b) => n + b.text.length, 0)).toBeLessThanOrEqual(FIX_LIMITS.contextBudget);
  });
});

describe('analysis sections', () => {
  const text = '## Root cause\nThe import is wrong.\n\n## How to fix it\n1. Rename it.\n2. Rebuild.\n\n## How to confirm\nBuild passes.\n```json\n{"files":[]}\n```';
  it('extracts one section', () => { expect(section(text, 'How to fix it')).toBe('1. Rename it.\n2. Rebuild.'); expect(section(text, 'Missing')).toBe(''); });
});

describe('change size', () => {
  it('counts the lines that differ', () => {
    expect(lineDelta('a\nb\nc', 'a\nB\nc')).toBe(2);
    expect(lineDelta(null, 'a\nb')).toBe(2);
    expect(lineDelta('a\nb', null)).toBe(2);
    expect(lineDelta('same', 'same')).toBe(0);
  });
});

describe('fixes that hide the error', () => {
  it('flags new suppressions only', () => {
    expect(suppressionsAdded('src/a.ts', 'const a = 1;', '// @ts-ignore\nconst a: number = "x";')).toEqual(['a TypeScript suppression comment']);
    expect(suppressionsAdded('src/a.ts', '// @ts-ignore\nx', '// @ts-ignore\ny')).toEqual([]);
    expect(suppressionsAdded('src/a.ts', 'x', 'const a = b as any;')).toEqual(['a new "any" type']);
    expect(suppressionsAdded('README.md', 'x', '// @ts-ignore')).toEqual([]);
  });
  it('flags a loosened tsconfig', () => {
    expect(suppressionsAdded('tsconfig.json', '{"compilerOptions":{"strict":true}}', '{"compilerOptions":{"strict": false}}')).toEqual(['the loosened compiler option "strict":false']);
    expect(suppressionsAdded('tsconfig.json', '{"compilerOptions":{"strict":false}}', '{"compilerOptions":{"strict":false}}')).toEqual([]);
  });
});

describe('package.json', () => {
  const before = JSON.stringify({ name: 'app', scripts: { build: 'vite build' }, dependencies: { react: '^18.3.1' } });
  const edit = (f: (o: any) => void) => { const o = JSON.parse(before); f(o); return JSON.stringify(o); };
  it('refuses damage and unsafe ranges', () => {
    expect(packageJsonIssues(before, edit((o) => { delete o.scripts.build; }), false).problems).toEqual(['it removes the "build" script']);
    expect(packageJsonIssues(before, edit((o) => { o.dependencies.left = 'latest'; }), false).problems[0]).toContain('use a real version range');
    expect(packageJsonIssues(before, edit((o) => { o.dependencies.left = 'github:someone/left'; }), false).problems[0]).toContain('registry version');
  });
  it('accepts a normal dependency and warns about a stale lock file', () => {
    const after = edit((o) => { o.dependencies.zod = '^3.23.8'; });
    expect(packageJsonIssues(before, after, false)).toEqual({ problems: [], warnings: [] });
    expect(packageJsonIssues(before, after, true).warnings).toHaveLength(1);
    expect(packageJsonIssues(before, before, true).warnings).toHaveLength(0);
  });
});

describe('automatic commit policy', () => {
  const edit = (path: string) => ({ path, content: 'x\n' });
  it('allows a small source fix', () => { expect(autoCommitVerdict([edit('src/a.ts')], { 'src/a.ts': 'y\n' })).toEqual({ ok: true, reasons: [] }); });
  it('sends CI, secret and lock files, many files and deleted tests to a person', () => {
    expect(autoCommitVerdict([edit('.github/workflows/ci.yml')], {}).ok).toBe(false);
    expect(autoCommitVerdict([edit('.env.production')], {}).ok).toBe(false);
    expect(autoCommitVerdict([edit('package-lock.json')], {}).ok).toBe(false);
    expect(autoCommitVerdict(Array.from({ length: 9 }, (_, i) => edit(`src/f${i}.ts`)), {}).ok).toBe(false);
    const v = autoCommitVerdict([{ path: 'src/a.test.ts', content: null }], { 'src/a.test.ts': 'x' });
    expect(v.ok).toBe(false); expect(v.reasons.join(' ')).toContain('removing a failing test');
  });
  it('sends a very large rewrite to a person', () => {
    expect(autoCommitVerdict([{ path: 'src/a.ts', content: big(700) }], { 'src/a.ts': 'old' }).ok).toBe(false);
  });
});

describe('reviewer answer', () => {
  it('reads ok and revise, in a fence or bare', () => {
    expect(parseVerdict('```json\n{"verdict":"ok","problems":[]}\n```')).toEqual({ ok: true, problems: [], inconclusive: false });
    expect(parseVerdict('Sure. {"verdict":"revise","problems":["Imports a missing file"]}')).toEqual({ ok: false, problems: ['Imports a missing file'], inconclusive: false });
  });
  it('treats an unreadable answer as inconclusive and a bare revise as a rejection', () => {
    expect(parseVerdict('looks fine to me').inconclusive).toBe(true);
    expect(parseVerdict('{"verdict":"revise"}').ok).toBe(false);
  });
});

describe('fix text', () => {
  it('lists earlier changes briefly', () => {
    const t = priorChangesText([{ path: 'a.ts' }, { path: 'b.ts' }], { 'a.ts': ['- x', '+ y'] });
    expect(t).toContain('--- a.ts\n- x\n+ y'); expect(t).toContain('--- b.ts\n(deleted)'); expect(priorChangesText([], {})).toBe('');
  });
  it('builds a commit message with a short subject', () => {
    const m = commitMessage({ title: 'Vercel build ba24050', error: "12:00:01.123 src/a.ts(2,10): error TS2305: Module has no exported member 'requestDoctor' and a very long tail that goes on" }, ['src/a.ts']);
    expect(m.split('\n')[0].startsWith('fix(build): src/a.ts(2,10)')).toBe(true);
    expect(m.split('\n')[0].length).toBeLessThanOrEqual(80);
    expect(m).toContain('Vercel build ba24050'); expect(m).toContain('- src/a.ts');
  });
});

describe('imports that point nowhere', () => {
  const repo = new Set(['src/a.ts', 'src/util/index.ts', 'src/b.tsx']);
  it('finds a missing relative file and accepts real ones', () => {
    const src = "import { x } from './missing';\nimport u from './util';\nimport B from './b.js';\nimport './style.css';\nimport r from 'react';";
    expect(unresolvedImports('src/a.ts', src, repo)).toEqual(['./missing']);
  });
});
