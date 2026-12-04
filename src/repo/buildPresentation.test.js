import { describe, expect, it } from 'vitest';
import { runDuration, runLabel, runOutput, runType } from './buildPresentation';

describe('build pipeline presentation', () => {
  const base = { id: 7, title: 'Android apk · release · Demo', status: 'completed', conclusion: 'success', createdAt: '2026-12-04T10:00:00Z', startedAt: '2026-12-04T10:00:05Z', updatedAt: '2026-12-04T10:02:15Z', branch: 'main', url: '' };
  it('derives build target and build type from the actual GitHub run title', () => {
    expect(runOutput(base)).toBe('APK');
    expect(runType(base)).toBe('release');
    expect(runOutput({ ...base, title: 'Android aab · debug · Demo' })).toBe('AAB');
  });
  it('labels success, failure, running and queued states', () => {
    expect(runLabel(base)).toBe('Succeeded');
    expect(runLabel({ ...base, conclusion: 'failure' })).toBe('Failed');
    expect(runLabel({ ...base, status: 'in_progress' })).toBe('Running');
    expect(runLabel({ ...base, status: 'queued', conclusion: null })).toBe('Queued');
  });
  it('calculates elapsed duration from GitHub timestamps', () => {
    expect(runDuration(base)).toBe('2m 10s');
    expect(runDuration({ ...base, status: 'in_progress', updatedAt: undefined }, Date.parse('2026-12-04T10:01:05Z'))).toBe('1m 0s');
    expect(runDuration({ ...base, startedAt: 'bad-date' })).toBe('—');
  });
});
