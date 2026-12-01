import { describe, expect, it } from 'vitest';
import { auditSource, auditWorkspace } from './audit';

describe('offline source audit', () => {
  it('finds probable hard-coded API secrets and reports line numbers', () => {
    const findings = auditSource('src/config.ts', "const safe = 'placeholder';\nconst apiKey = 'sk-123456789012345678901234567890';");
    expect(findings.some(f => f.rule === 'secret-literal' && f.line === 2 && f.severity === 'high')).toBe(true);
  });
  it('finds dynamic execution and DOM injection', () => {
    const findings = auditSource('app.js', 'eval(input);\nelement.innerHTML = userInput;');
    expect(findings.map(f => f.rule)).toContain('dynamic-eval');
    expect(findings.map(f => f.rule)).toContain('html-injection');
  });
  it('audits a collection of workspace files', () => {
    expect(auditWorkspace({ 'a.js': 'TODO', 'b.js': 'ok' })).toHaveLength(1);
  });
  it('only flags real plain-HTTP URLs, not https, localhost or XML namespaces', () => {
    const rules = (src: string) => auditSource('a.ts', src).map(f => f.rule);
    expect(rules('fetch("https://api.example.com/v1")')).not.toContain('insecure-http');
    expect(rules('<svg xmlns="http://www.w3.org/2000/svg">')).not.toContain('insecure-http');
    expect(rules('fetch("http://localhost:3000/x")')).not.toContain('insecure-http');
    expect(rules('fetch("http://api.example.com/v1")')).toContain('insecure-http');
  });
  it('does not treat innerHTML comparisons as injection but catches += assignments', () => {
    const rules = (src: string) => auditSource('a.ts', src).map(f => f.rule);
    expect(rules('if (el.innerHTML == "") {}')).not.toContain('html-injection');
    expect(rules('el.innerHTML += userInput')).toContain('html-injection');
  });
});
