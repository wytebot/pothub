import { describe, it, expect } from 'vitest';
import { parsePublicGithubUrl, isPremium, validateWebSource } from '../forge.js';

describe('Forge input safety', () => {
  it('accepts public GitHub repository URLs', () => expect(parsePublicGithubUrl('https://github.com/owner/repo.git')).toBe('owner/repo'));
  it('rejects non-GitHub and query-bearing URLs', () => {
    expect(parsePublicGithubUrl('https://github.com/owner/repo?token=x')).toBe(null);
    expect(parsePublicGithubUrl('http://github.com/owner/repo')).toBe(null);
    expect(parsePublicGithubUrl('https://evil.example/owner/repo')).toBe(null);
  });
  it('accepts secure public website URLs for wrapper engines', () => expect(validateWebSource('https://example.com/app')).toBe('https://example.com/app'));
  it('rejects unsafe or private website URL targets', () => { expect(validateWebSource('http://example.com')).toBe(null); expect(validateWebSource('https://127.0.0.1')).toBe(null); expect(validateWebSource('https://192.168.1.5')).toBe(null); expect(validateWebSource('https://user:pass@example.com')).toBe(null); });
});

describe('Forge Premium entitlement', () => {
  it('allows active Premium custom claims', () => expect(isPremium({ claims: { premium: true } })).toBe(true));
  it('allows Pro plan claims', () => expect(isPremium({ claims: { pothubPlan: 'pro' } })).toBe(true));
  it('rejects Free users and expired Premium claims', () => {
    expect(isPremium({ claims: {} })).toBe(false);
    const expired = { claims: { premium: true, pothubProUntil: Math.floor(Date.now() / 1000) - 10 } };
    expect(isPremium(expired)).toBe(false);
  });
});
