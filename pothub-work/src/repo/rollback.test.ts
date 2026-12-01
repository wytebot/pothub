import { describe, expect, it } from 'vitest';
import { prepareRollback, type Prepared } from './flow';

describe('prepareRollback', () => {
  it('restores old contents and deletes files created by the fix', () => {
    const prepared: Prepared = {
      changes: [{ path: 'src/old.ts', content: 'new content' }, { path: 'src/new.ts', content: 'created' }],
      before: { 'src/old.ts': 'original', 'src/new.ts': null },
      summary: ['edit old', 'create new'], failed: [], diffs: {},
    };
    const reverse = prepareRollback(prepared);
    expect(reverse.changes).toEqual([{ path: 'src/old.ts', content: 'original' }, { path: 'src/new.ts', content: null }]);
    expect(reverse.failed).toEqual([]);
  });
});
