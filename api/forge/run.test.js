import { describe, expect, it } from 'vitest';
import { redactLog, safeLogZip } from './run.js';

describe('Forge build log redaction', () => {
  it('redacts env assignments with quoted values including spaces', () => {
    const input = 'DATABASE_URL="postgres://user:very secret"\nAPI_KEY=abcd1234\nTOKEN=abcde';
    const output = redactLog(input);
    expect(output).not.toContain('postgres://'); expect(output).not.toContain('abcd1234'); expect(output).not.toContain('abcde');
    expect(output).toContain('[REDACTED]');
  });
  it('redacts bearer credentials, GitHub tokens and private key blocks', () => {
    const input = 'Bearer abcdefghijklmnop123456 ghp_abcdefghijklmnopqrstuvwxyz1234567890\n-----BEGIN RSA PRIVATE KEY-----secret-----END RSA PRIVATE KEY-----';
    const output = redactLog(input);
    expect(output).not.toContain('abcdefghijklmnop123456'); expect(output).not.toContain('ghp_'); expect(output).not.toContain('-----BEGIN RSA PRIVATE KEY-----');
  });
  it('rejects log ZIPs without a valid directory or above safe size limits', () => { expect(safeLogZip(new Uint8Array([1,2,3]))).toBe(false); });
  it('redacts JSON secret values', () => {
    const output = redactLog('{"refresh_token":"refresh-secret-value","mode":"prod"}');
    expect(output).not.toContain('refresh-secret-value'); expect(output).toContain('"mode":"prod"');
  });
});
