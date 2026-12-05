import { describe, expect, it } from 'vitest';
import { base64Decode, base64Encode, convertColor, convertTimestamp, decodeJwt, formatJson, generateAndroidSigningSetup, generateUuid, htmlEscape, htmlUnescape, minifyCss, redactEnv, testRegex, urlDecode, urlEncode } from './toolFunctions';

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
  it('generates a parameterized, password-prompting Android keystore script and validates fields', () => {
    const script = generateAndroidSigningSetup({ filename: 'prod.jks', alias: 'prod-key', owner: 'Wyte', organization: 'Wytelab', unit: 'Engineering', city: 'Lagos', state: 'Lagos', country: 'NG', validityYears: 30, keySize: 4096 });
    expect(script).toContain('-keysize 4096');
    expect(script).toContain('-dname');
    expect(script).toContain('read -r -s');
    expect(script).toContain('prod.jks');
    expect(() => generateAndroidSigningSetup({ filename: '../bad.jks', alias: 'x', owner: '', organization: '', unit: '', city: '', state: '', country: 'NG', validityYears: 25, keySize: 4096 })).toThrow();
  });
  it('generates UUID format and multiple UUIDs', () => { const result = generateUuid(2).split('\n'); expect(result).toHaveLength(2); expect(result.every(x => /^[0-9a-f]{8}-[0-9a-f]{4}-4[0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i.test(x))).toBe(true); });
  it('matches regex and handles no-match cases', () => { expect(testRegex('a+\nbaa', 'g')).toContain('Match: aa'); expect(testRegex('z\nabc', 'g')).toBe('No matches'); });
  it('escapes HTML and round-trips supported entities', () => { const v = '<a & "x">'; expect(htmlUnescape(htmlEscape(v))).toBe(v); });
  it('converts Unix timestamp and rejects invalid dates', () => { expect(convertTimestamp('0')).toContain('1970-01-01T00:00:00.000Z'); expect(convertTimestamp('2020')).toContain('2020-01-01T00:00:00.000Z'); expect(() => convertTimestamp('not a date')).toThrow(); });
  it('redacts common secret variable names but keeps ordinary variables', () => { const result = redactEnv('API_TOKEN=secret\nDATABASE_URL=postgres://user:pass\nAPP_MODE=prod'); expect(result).toContain('API_TOKEN= <REDACTED>'); expect(result).toContain('DATABASE_URL= <REDACTED>'); expect(result).toContain('APP_MODE=prod'); });
  it('minifies CSS while preserving string contents and calc arithmetic spacing', () => { expect(minifyCss('/*x*/ .a  .b { content: "two  words"; width: calc(100% - 2px); }')).toBe('.a .b{content:"two  words";width:calc(100% - 2px)}'); });
  it('converts color values', () => { expect(convertColor('#fff')).toContain('RGB: rgb(255, 255, 255)'); expect(convertColor('rgb(255, 0, 0)')).toContain('HSL: hsl(0, 100%, 50%)'); expect(() => convertColor('rgb(256,0,0)')).toThrow(); });
  it('minifies CSS without changing selector or media-query meaning', () => {
    expect(minifyCss('@media (min-width: 600px) and (max-width: 900px) { .a { color: red } }')).toBe('@media (min-width:600px) and (max-width:900px){.a{color:red}}');
    expect(minifyCss('.card * { margin: 0 }')).toBe('.card *{margin:0}');
    expect(minifyCss(':not(.a) .b { color: red !important; margin: -1px -2px }')).toBe(':not(.a) .b{color:red!important;margin:-1px -2px}');
    expect(minifyCss('a[href] span, .a :hover { x: y }')).toBe('a[href] span,.a :hover{x:y}');
    expect(minifyCss('a { background: url(data:image/png;base64,AAA=) no-repeat }')).toBe('a{background:url(data:image/png;base64,AAA=) no-repeat}');
  });
  it('redacts multi-line quoted secrets completely and generic KEY variables', () => {
    const result = redactEnv('PRIVATE_KEY="-----BEGIN KEY-----\nabcdef\n-----END KEY-----"\nSTRIPE_KEY=sk_live_x\nAPP=1');
    expect(result).not.toContain('abcdef'); expect(result).not.toContain('END KEY'); expect(result).not.toContain('sk_live_x'); expect(result).toContain('APP=1');
  });
  it('decodes URL-safe and unpadded Base64 and rejects junk with a clear message', () => { expect(base64Decode('aGk')).toBe('hi'); expect(base64Decode('aGVsbG8_')).toBe('hello?'); expect(() => base64Decode('@@@')).toThrow('not valid Base64'); });
  it('converts rgba, hsl and 8-digit hex colors', () => {
    expect(convertColor('hsl(0, 100%, 50%)')).toContain('HEX: #FF0000');
    expect(convertColor('#ff000080')).toContain('Alpha: 0.5');
    expect(convertColor('rgba(0, 0, 0, 0.25)')).toContain('Alpha: 0.25');
  });
  it('regex tester accepts /pattern/flags, rejects an empty pattern and caps output', () => {
    expect(testRegex('/a/i\nAbA', 'g')).toContain('Match: A');
    expect(() => testRegex('\nabc', 'g')).toThrow('pattern');
    expect(testRegex('a\n' + 'a'.repeat(900), 'g')).toContain('first 500');
  });
});
