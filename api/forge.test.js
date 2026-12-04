import { describe, expect, it } from 'vitest';
import { parsePublicGithubUrl, isPremium } from './forge.js';

describe('Forge request validation', () => {
  it('normalizes a valid GitHub URL including .git suffix', () => {
    expect(parsePublicGithubUrl('https://github.com/Owner/Repo.git')).toBe('Owner/Repo');
    expect(parsePublicGithubUrl('https://github.com/Owner/Repo')).toBe('Owner/Repo');
  });
  it('rejects unsafe URL forms and extra path components', () => {
    for (const value of ['http://github.com/a/b', 'https://github.com.evil/a/b', 'https://user@github.com/a/b', 'https://github.com/a/b/c', 'https://github.com/a/b?token=x', 'https://github.com/a/b#frag', 'javascript:alert(1)']) expect(parsePublicGithubUrl(value)).toBeNull();
  });
  it('recognizes legacy premium flags and checks expiry', () => {
    expect(isPremium({ claims: { premium: true } })).toBe(true);
    expect(isPremium({ claims: { pothubPlan: 'pro', pothubProUntil: Date.now() + 60_000 } })).toBe(true);
    expect(isPremium({ claims: { plan: 'pro', pothubProUntil: Date.now() - 60_000 } })).toBe(false);
    expect(isPremium({ claims: { premium: false } })).toBe(false);
  });
});
