import { describe, expect, it } from 'vitest';
import { auditPageLinks, checkSite, extractPage, extractTechnicalAudit, hasVerificationTag, isPrivateAddress, safeUrl, verificationTag, verificationToken } from './web.js';

const pub = async () => ['93.184.216.34'];
const html = (tag = '') => `<!doctype html><html><head><title>Example site title here</title>${tag}</head><body><main><h1>Hello</h1><p>${'Readable words. '.repeat(60)}</p></main></body></html>`;
const fakeFetch = (body, status = 200) => async () => new Response(body, { status, headers: { 'content-type': 'text/html' } });

describe('site verification helpers', () => {
  it('makes a stable token per account and host', () => {
    const a = verificationToken('u1', 'example.com', 'k');
    expect(a).toMatch(/^pothub-/); expect(a).toBe(verificationToken('u1', 'www.Example.com', 'k'));
    expect(a).not.toBe(verificationToken('u2', 'example.com', 'k')); expect(verificationToken('u1', 'example.com', '')).toBeNull();
  });
  it('finds the tag only inside <head> and only with the right token', () => {
    const t = 'pothub-abc';
    expect(verificationTag(t)).toMatch(/\/>$/); // XML templates such as Blogger need a self-closed tag
    expect(hasVerificationTag(html(verificationTag(t)), t)).toBe(true);
    expect(hasVerificationTag(`<head><meta name="pothub-site-verification" content="${t}"></meta></head>`, t)).toBe(true);
    expect(hasVerificationTag(`<head><META CONTENT='${t}' NAME='pothub-site-verification' /></head>`, t)).toBe(true);
    expect(hasVerificationTag(`<head></head><body>${verificationTag(t)}</body>`, t)).toBe(false);
    expect(hasVerificationTag(html(verificationTag('pothub-other')), t)).toBe(false);
  });
  it('refuses private addresses and odd URLs', async () => {
    expect(isPrivateAddress('10.0.0.1')).toBe(true); expect(isPrivateAddress('93.184.216.34')).toBe(false);
    expect(await safeUrl('http://localhost/', pub)).toBeNull(); expect(await safeUrl('ftp://example.com', pub)).toBeNull();
    expect(await safeUrl('https://example.com:8443', pub)).toBeNull(); expect((await safeUrl('https://example.com/a#x', pub))?.hash).toBe('');
  });
  it('checkSite passes with the tag, fails without it', async () => {
    const token = verificationToken('u1', 'example.com', 'k');
    const ok = await checkSite('u1', 'https://example.com/', { key: 'k', resolve: pub, fetcher: fakeFetch(html(verificationTag(token))) });
    expect(ok.ok).toBe(true);
    const no = await checkSite('u1', 'https://example.com/', { key: 'k', resolve: pub, fetcher: fakeFetch(html()) });
    expect(no).toMatchObject({ ok: false, status: 403 });
    const none = await checkSite('u1', 'https://example.com/', { key: '', resolve: pub, fetcher: fakeFetch(html()) });
    expect(none).toMatchObject({ ok: false, status: 503 });
  });
  it('extracts title, text with headings and a canonical hint', () => {
    const p = extractPage(html('<link rel="canonical" href="https://example.com/">'), 'https://example.com/');
    expect(p.title).toBe('Example site title here'); expect(p.text).toContain('## Hello'); expect(p.text).toContain('canonical url');
  });
});


describe('website technical and link audits', () => {
  it('lists definite broken links separately from healthy and restricted links', async () => {
    const page = '<a href="/gone">Gone</a><a href="https://outside.test/ok">OK</a><a href="https://outside.test/private">Private</a><a href="mailto:hello@example.com">Email</a>';
    const fetcher = async (url, init) => {
      expect(init.method).toBe('HEAD');
      const status = url.endsWith('/gone') ? 404 : url.endsWith('/private') ? 403 : 200;
      return new Response(null, { status, headers: { 'content-type': 'text/plain' } });
    };
    const result = await auditPageLinks(page, 'https://example.test/', { resolve: pub, fetcher, maxLinks: 10 });
    expect(result.discovered).toBe(3); expect(result.checked).toBe(3);
    expect(result.links.find(x => x.url.endsWith('/gone'))?.state).toBe('broken');
    expect(result.links.find(x => x.url.endsWith('/ok'))?.state).toBe('ok');
    expect(result.links.find(x => x.url.endsWith('/private'))?.state).toBe('restricted');
  });
  it('does not follow a link redirect to a private address', async () => {
    let calls = 0;
    const result = await auditPageLinks('<a href="https://outside.test/redirect">go</a>', 'https://example.test/', { resolve: pub, fetcher: async () => { calls++; return new Response(null, { status: 302, headers: { location: 'http://127.0.0.1/admin' } }); } });
    expect(result.links[0].state).toBe('unsafe'); expect(calls).toBe(1);
  });
  it('extracts page technical signals from actual HTML', () => {
    const report = extractTechnicalAudit('<meta name="description" content="Page"><meta name="viewport" content="width=device-width"><meta name="robots" content="noindex"><link rel="canonical" href="https://example.test/"><h1>One</h1><img src="a.png"><img src="b.png" alt="B">');
    expect(report).toEqual({ imageCount: 2, missingAlt: 1, h1Count: 1, hasMetaDescription: true, hasViewport: true, noindex: true, hasCanonical: true });
  });
});
