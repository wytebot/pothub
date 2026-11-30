/** Browser-local developer utilities. These functions never call a server. */
export function formatJson(input: string, minify = false): string {
  const value = JSON.parse(input);
  return minify ? JSON.stringify(value) : JSON.stringify(value, null, 2);
}
export function base64Encode(input: string): string {
  const bytes = new TextEncoder().encode(input);
  let binary = '';
  for (let i = 0; i < bytes.length; i += 0x8000) binary += String.fromCharCode(...bytes.subarray(i, i + 0x8000));
  return btoa(binary);
}
export function base64Decode(input: string): string {
  const binary = atob(input.trim());
  return new TextDecoder('utf-8', { fatal: true }).decode(Uint8Array.from(binary, c => c.charCodeAt(0)));
}
export const urlEncode = (input: string) => encodeURIComponent(input);
export const urlDecode = (input: string) => decodeURIComponent(input);
export function decodeJwt(input: string): string {
  const parts = input.trim().split('.');
  if (parts.length !== 3) throw new Error('JWT must contain exactly three segments.');
  const decode = (segment: string) => {
    const normalized = segment.replace(/-/g, '+').replace(/_/g, '/');
    const padded = normalized + '='.repeat((4 - normalized.length % 4) % 4);
    const bytes = Uint8Array.from(atob(padded), c => c.charCodeAt(0));
    return JSON.stringify(JSON.parse(new TextDecoder('utf-8', { fatal: true }).decode(bytes)), null, 2);
  };
  return `HEADER\n${decode(parts[0])}\n\nPAYLOAD\n${decode(parts[1])}\n\nSignature: not verified`;
}
export async function sha256(input: string): Promise<string> {
  const bytes = await crypto.subtle.digest('SHA-256', new TextEncoder().encode(input));
  return Array.from(new Uint8Array(bytes), b => b.toString(16).padStart(2, '0')).join('');
}
export function generateUuid(count = 1): string {
  const uuid = () => {
    if (typeof crypto.randomUUID === 'function') return crypto.randomUUID();
    const bytes = crypto.getRandomValues(new Uint8Array(16));
    bytes[6] = (bytes[6] & 0x0f) | 0x40; bytes[8] = (bytes[8] & 0x3f) | 0x80;
    return [...bytes].map((b, i) => (i === 4 || i === 6 || i === 8 || i === 10 ? '-' : '') + b.toString(16).padStart(2, '0')).join('');
  };
  return Array.from({ length: Math.max(1, Math.min(1000, count)) }, uuid).join('\n');
}
export function testRegex(input: string, flags: string): string {
  const newline = input.indexOf('\n');
  const pattern = newline < 0 ? input : input.slice(0, newline);
  const sample = newline < 0 ? '' : input.slice(newline + 1);
  const regex = new RegExp(pattern, flags.includes('g') ? flags : `${flags}g`);
  const matches = Array.from(sample.matchAll(regex));
  return matches.length ? matches.map(m => `Match: ${m[0]}${m.index !== undefined ? ` · index ${m.index}` : ''}`).join('\n') : 'No matches';
}
export function generateAndroidSigningSetup(): string {
  return `#!/usr/bin/env bash
set -euo pipefail

# Local release keystore generator. This script does not upload or transmit your key.
read -r -p \"Keystore filename [release-key.jks]: \" KEYSTORE
KEYSTORE=\${KEYSTORE:-release-key.jks}
read -r -p \"Key alias [app-release]: \" ALIAS
ALIAS=\${ALIAS:-app-release}
if [[ -e \"$KEYSTORE\" ]]; then echo \"Refusing to overwrite existing key file: $KEYSTORE\" >&2; exit 1; fi
keytool -genkeypair -v -keystore \"$KEYSTORE\" -alias \"$ALIAS\" -keyalg RSA -keysize 3072 -validity 10000
echo \"\nCreated keystore: $KEYSTORE\"
keytool -list -v -keystore \"$KEYSTORE\" -alias \"$ALIAS\" | grep -E 'SHA256:|SHA-256:' || true
echo \"\nSecure backup: copy this file and its password to separate safe locations. Never commit it.\"
echo \"\nBase64 for CI secret (local command; output is sensitive):\"
base64 -w0 \"$KEYSTORE\"; echo
`;
}

export function htmlEscape(input: string): string { return input.replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/"/g, '&quot;').replace(/'/g, '&#39;'); }
export function htmlUnescape(input: string): string { return input.replace(/&lt;/g, '<').replace(/&gt;/g, '>').replace(/&quot;/g, '"').replace(/&#39;/g, "'").replace(/&amp;/g, '&'); }
export function convertTimestamp(input: string): string {
  const text = input.trim(); const n = Number(text);
  const numericEpoch = /^-?\d+(?:\.\d+)?$/.test(text) && !/^\d{4}$/.test(text);
  const date = numericEpoch && Number.isFinite(n) ? new Date(Math.abs(n) < 1e12 ? n * 1000 : n) : new Date(text);
  if (!Number.isFinite(date.getTime())) throw new Error('Enter Unix seconds/milliseconds or a valid date string.');
  return `ISO: ${date.toISOString()}\nLocal: ${date.toLocaleString()}\nUnix seconds: ${Math.floor(date.getTime() / 1000)}\nUnix milliseconds: ${date.getTime()}`;
}
const SECRET_KEY = /(?:SECRET|TOKEN|PASSWORD|PASSWD|API[_-]?KEY|PRIVATE[_-]?KEY|CREDENTIAL|AUTH|DATABASE[_-]?URL|DB[_-]?URL|ACCESS[_-]?KEY|JWT|COOKIE|SESSION)/i;
export function redactEnv(input: string): string {
  return input.split(/\r?\n/).map(line => {
    const match = line.match(/^\s*(?:export\s+)?([A-Za-z_][A-Za-z0-9_]*)\s*=\s*(.*)$/);
    if (!match || !SECRET_KEY.test(match[1])) return line;
    return `${line.slice(0, line.indexOf('=') + 1)} <REDACTED>`;
  }).join('\n');
}
export function minifyCss(source: string): string {
  let out = '', quote = '', escaped = false, comment = false, pendingSpace = false;
  for (let i = 0; i < source.length; i++) {
    const ch = source[i], next = source[i + 1];
    if (comment) { if (ch === '*' && next === '/') { comment = false; i++; } continue; }
    if (quote) { out += ch; if (escaped) escaped = false; else if (ch === '\\') escaped = true; else if (ch === quote) quote = ''; continue; }
    if (ch === '/' && next === '*') { comment = true; pendingSpace = true; i++; continue; }
    if (ch === '"' || ch === "'") { if (pendingSpace && out && !/[{:;,]$/.test(out)) out += ' '; pendingSpace = false; quote = ch; out += ch; continue; }
    if (/\s/.test(ch)) { pendingSpace = true; continue; }
    if (/[{}:;,]/.test(ch)) { out = out.replace(/\s+$/, ''); pendingSpace = false; out += ch; continue; }
    if (pendingSpace && out && !/[{:;,]$/.test(out) && ((/[\w#.-]/.test(out[out.length - 1]) && /[\w#.-]/.test(ch)) || ch === '+' || ch === '-' || out.endsWith('+') || out.endsWith('-'))) out += ' ';
    pendingSpace = false; out += ch;
  }
  return out.replace(/;\s*}/g, '}').trim();
}
export function convertColor(input: string): string {
  let r: number, g: number, b: number;
  const hex = input.trim().match(/^#?([0-9a-f]{3}|[0-9a-f]{6})$/i);
  const rgb = input.trim().match(/^rgb\(\s*(\d{1,3})\s*,\s*(\d{1,3})\s*,\s*(\d{1,3})\s*\)$/i);
  if (hex) { let value = hex[1]; if (value.length === 3) value = [...value].map(x => x + x).join(''); r = parseInt(value.slice(0, 2), 16); g = parseInt(value.slice(2, 4), 16); b = parseInt(value.slice(4, 6), 16); }
  else if (rgb) { [r, g, b] = rgb.slice(1).map(Number); if ([r, g, b].some(v => v > 255)) throw new Error('RGB values must be 0–255.'); }
  else throw new Error('Enter HEX (#RGB/#RRGGBB) or rgb(r, g, b).');
  const max = Math.max(r, g, b) / 255, min = Math.min(r, g, b) / 255, delta = max - min;
  let h = 0, saturation = 0, lightness = (max + min) / 2;
  if (delta) { saturation = delta / (1 - Math.abs(2 * lightness - 1)); if (max === r / 255) h = 60 * (((g / 255 - b / 255) / delta) % 6); else if (max === g / 255) h = 60 * ((b / 255 - r / 255) / delta + 2); else h = 60 * ((r / 255 - g / 255) / delta + 4); }
  h = (h + 360) % 360;
  return `HEX: #${[r, g, b].map(v => v.toString(16).padStart(2, '0')).join('').toUpperCase()}\nRGB: rgb(${r}, ${g}, ${b})\nHSL: hsl(${Math.round(h)}, ${Math.round(saturation * 100)}%, ${Math.round(lightness * 100)}%)`;
}
