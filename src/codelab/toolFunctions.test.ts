import { describe, expect, it } from 'vitest';
import { base64Decode, base64Encode, convertColor, convertTimestamp, decodeJwt, formatJson, generateUuid, htmlEscape, htmlUnescape, minifyCss, redactEnv, testRegex, urlDecode, urlEncode } from './toolFunctions';

describe('Codelab local tools', () => {
  it('formats/minifies JSON and rejects malformed input', () => {
    expect(formatJson('{"a":1}', false)).toBe(`{\n  "a": 1\n}`);
    expect(formatJson('{"a":1}', true)).toBe('{"a":1}');
    expect(() => formatJson('{broken')).toThrow();
  });
  it('Base64 safely round-trips UTF-8', () => { const value = 'Hello 🌍'; expect(base64Decode(base64Encode(value))).toBe(value); expect(() => base64Decode('%%%')).toThrow(); });
  it('URL encodes and decodes', () => { expect(urlDecode(urlEncode('a b&c'))).toBe('a b&c'); });
  it('decodes JWT segments but does not claim signature verification', () => {
    const encode = (v: unknown) => base64Encode(JSON.stringify(v)).replace(/=/g, '').replace(/\+/g, '-').replace(/\//g, '_');
    const token = `${encode({ alg: 'none' })}.${encode({ sub: '123' })}.`;
    const result = decodeJwt(token); expect(result).toContain('sub'); expect(result).toContain('Signature: not verified'); expect(() => decodeJwt('bad')).toThrow();
  });
  it('calculates SHA-256 locally', async () => { const { sha256 } = await import('./toolFunctions'); expect(await sha256('abc')).toBe('ba7816bf8f01cfea414140de5dae2223b00361a396177a9cb410ff61f20015ad'); });
  it('generates UUID format and multiple UUIDs', () => { const result = generateUuid(2).split('\n'); expect(result).toHaveLength(2); expect(result.every(x => /^[0-9a-f]{8}-[0-9a-f]{4}-4[0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i.test(x))).toBe(true); });
  it('matches regex and handles no-match cases', () => { expect(testRegex('a+\nbaa', 'g')).toContain('Match: aa'); expect(testRegex('z\nabc', 'g')).toBe('No matches'); });
  it('escapes HTML and round-trips supported entities', () => { const v = '<a & "x">'; expect(htmlUnescape(htmlEscape(v))).toBe(v); });
  it('converts Unix timestamp and rejects invalid dates', () => { expect(convertTimestamp('0')).toContain('1970-01-01T00:00:00.000Z'); expect(convertTimestamp('2020')).toContain('2020-01-01T00:00:00.000Z'); expect(() => convertTimestamp('not a date')).toThrow(); });
  it('redacts common secret variable names but keeps ordinary variables', () => { const result = redactEnv('API_TOKEN=secret\nDATABASE_URL=postgres://user:pass\nAPP_MODE=prod'); expect(result).toContain('API_TOKEN= <REDACTED>'); expect(result).toContain('DATABASE_URL= <REDACTED>'); expect(result).toContain('APP_MODE=prod'); });
  it('minifies CSS while preserving string contents and calc arithmetic spacing', () => { expect(minifyCss('/*x*/ .a  .b { content: "two  words"; width: calc(100% - 2px); }')).toBe('.a .b{content:"two  words";width:calc(100% - 2px)}'); });
  it('converts color values', () => { expect(convertColor('#fff')).toContain('RGB: rgb(255, 255, 255)'); expect(convertColor('rgb(255, 0, 0)')).toContain('HSL: hsl(0, 100%, 50%)'); expect(() => convertColor('rgb(256,0,0)')).toThrow(); });
});
