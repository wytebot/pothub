/** Browser-local developer utilities. These functions never call a server. */
export function formatJson(input: string, minify = false): string {
  if (!input.trim()) throw new Error('Paste some JSON first.');
  let value: unknown;
  try { value = JSON.parse(input); } catch (e) { throw new Error(`Invalid JSON: ${e instanceof Error ? e.message : 'could not be parsed.'}`); }
  return minify ? JSON.stringify(value) : JSON.stringify(value, null, 2);
}
export function base64Encode(input: string): string {
  const bytes = new TextEncoder().encode(input);
  let binary = '';
  for (let i = 0; i < bytes.length; i += 0x8000) binary += String.fromCharCode(...bytes.subarray(i, i + 0x8000));
  return btoa(binary);
}
export function base64Decode(input: string): string {
  // Accept standard and URL-safe Base64, with or without padding and line breaks.
  const normalized = input.trim().replace(/\s+/g, '').replace(/-/g, '+').replace(/_/g, '/');
  if (!normalized || /[^A-Za-z0-9+/=]/.test(normalized)) throw new Error('Input is not valid Base64.');
  const padded = normalized.replace(/=+$/, '');
  let binary: string;
  try { binary = atob(padded + '='.repeat((4 - padded.length % 4) % 4)); } catch { throw new Error('Input is not valid Base64.'); }
  try { return new TextDecoder('utf-8', { fatal: true }).decode(Uint8Array.from(binary, c => c.charCodeAt(0))); }
  catch { throw new Error('Decoded bytes are not valid UTF-8 text (the data may be binary).'); }
}
export const urlEncode = (input: string) => encodeURIComponent(input);
export function urlDecode(input: string): string {
  try { return decodeURIComponent(input); } catch { throw new Error('Not a valid percent-encoded string (check for a stray % sign).'); }
}
export function decodeJwt(input: string): string {
  const parts = input.trim().split('.');
  if (parts.length !== 3) throw new Error('JWT must contain exactly three segments.');
  const decode = (segment: string) => {
    try {
      const normalized = segment.replace(/-/g, '+').replace(/_/g, '/');
      const padded = normalized + '='.repeat((4 - normalized.length % 4) % 4);
      const bytes = Uint8Array.from(atob(padded), c => c.charCodeAt(0));
      return JSON.stringify(JSON.parse(new TextDecoder('utf-8', { fatal: true }).decode(bytes)), null, 2);
    } catch { throw new Error('This does not look like a JWT: a header or payload segment is not valid Base64URL JSON.'); }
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
  let pattern = newline < 0 ? input : input.slice(0, newline);
  const sample = newline < 0 ? '' : input.slice(newline + 1);
  let useFlags = flags;
  const literal = pattern.trim().match(/^\/([\s\S]+)\/([dgimsuvy]*)$/); // also accept /pattern/flags
  if (literal) { pattern = literal[1]; useFlags = literal[2] || flags; }
  if (!pattern) throw new Error('Type the pattern on the first line and the sample text below it.');
  if (pattern.length > 500) throw new Error('Pattern is limited to 500 characters.');
  if (sample.length > 100_000) throw new Error('Sample text is limited to 100,000 characters.');
  const unique = Array.from(new Set(useFlags.split(''))).join('');
  const regex = new RegExp(pattern, unique.includes('g') ? unique : `${unique}g`);
  const matches: RegExpMatchArray[] = [];
  for (const m of sample.matchAll(regex)) { matches.push(m); if (matches.length >= 500) break; }
  if (!matches.length) return 'No matches';
  const lines = matches.map(m => `Match: ${m[0]}${m.index !== undefined ? ` · index ${m.index}` : ''}`);
  return matches.length >= 500 ? `${lines.join('\n')}\n(Showing the first 500 matches.)` : lines.join('\n');
}
export interface AndroidKeystoreOptions {
  filename: string; alias: string; owner: string; organization: string; unit: string;
  city: string; state: string; country: string; validityYears: number; keySize: 2048 | 3072 | 4096;
}
const shQuote = (value: string) => `'${value.replace(/'/g, `'\\''`)}'`;
const dnEscape = (value: string) => value.replace(/[\\\\,+\"<>;=#]/g, ch => `\\${ch}`).replace(/^ | $/g, ' ');
export function generateAndroidSigningSetup(options: AndroidKeystoreOptions = {
  filename: 'release-key.jks', alias: 'app-release', owner: '', organization: '', unit: '',
  city: '', state: '', country: 'NG', validityYears: 25, keySize: 4096,
}): string {
  const filename = options.filename.trim() || 'release-key.jks';
  if (!/^[A-Za-z0-9_.-]+\.(jks|keystore)$/i.test(filename)) throw new Error('Use a simple .jks or .keystore filename.');
  if (!/^[A-Za-z0-9_.-]{1,64}$/.test(options.alias.trim())) throw new Error('Alias must contain 1–64 letters, numbers, dots, underscores or hyphens.');
  if (!/^[A-Z]{2}$/.test(options.country.trim())) throw new Error('Country must be a two-letter ISO code, such as NG or US.');
  if (!Number.isInteger(options.validityYears) || options.validityYears < 1 || options.validityYears > 100) throw new Error('Validity must be between 1 and 100 years.');
  const dn = [`CN=${options.owner}`, `OU=${options.unit}`, `O=${options.organization}`, `L=${options.city}`, `ST=${options.state}`, `C=${options.country}`].map(x => { const i = x.indexOf('='); return x.slice(0, i + 1) + dnEscape(x.slice(i + 1)); })
    .filter(x => !x.endsWith('=')).join(',');
  return `#!/usr/bin/env bash
set -euo pipefail
# Creates a local Android signing keystore. No key or password is uploaded.
command -v keytool >/dev/null 2>&1 || { echo 'Install JDK 17+ (keytool) first.' >&2; exit 1; }
KEYSTORE=${shQuote(filename)}
ALIAS=${shQuote(options.alias.trim())}
if [[ -e "$KEYSTORE" ]]; then echo "Refusing to overwrite existing key file: $KEYSTORE" >&2; exit 1; fi
read -r -s -p "Choose a strong keystore password (min 6 chars): " STORE_PASS; echo
[[ \${#STORE_PASS} -ge 6 ]] || { echo 'Password must be at least 6 characters.' >&2; exit 1; }
read -r -s -p "Confirm keystore password: " STORE_CONFIRM; echo
[[ "$STORE_PASS" == "$STORE_CONFIRM" ]] || { echo 'Passwords do not match.' >&2; exit 1; }
read -r -s -p "Key password (Enter to reuse keystore password): " KEY_PASS; echo
KEY_PASS=\${KEY_PASS:-$STORE_PASS}
export STORE_PASS KEY_PASS
keytool -genkeypair -v -keystore "$KEYSTORE" -storetype JKS -storepass:env STORE_PASS -keypass:env KEY_PASS \\
  -alias "$ALIAS" -keyalg RSA -keysize ${options.keySize} -sigalg SHA256withRSA -validity ${options.validityYears * 365} \\
  -dname ${shQuote(dn || 'CN=Android Release, C=NG')} -noprompt
chmod 600 "$KEYSTORE"
echo "Created: $KEYSTORE"
keytool -list -v -keystore "$KEYSTORE" -storepass:env STORE_PASS -alias "$ALIAS" | grep -E 'SHA256:|SHA-256:' || true
echo "Back up this file and both passwords securely. Never commit it."
echo "Base64 (sensitive; copy directly into your CI secret):"
base64 < "$KEYSTORE" | tr -d '\\n'; echo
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
const SECRET_KEY = /(?:SECRET|TOKEN|PASSWORD|PASSWD|PASSPHRASE|KEY|CREDENTIAL|AUTH|DATABASE[_-]?URL|DB[_-]?URL|CONNECTION[_-]?STRING|DSN|JWT|COOKIE|SESSION|SALT|SIGNATURE|WEBHOOK)/i;
export function redactEnv(input: string): string {
  const out: string[] = [];
  let open = ''; // quote character of a multi-line secret (for example a PEM key) that has not closed yet
  for (const line of input.split(/\r?\n/)) {
    if (open) { if (line.includes(open)) open = ''; continue; } // drop every line of the hidden value
    const match = line.match(/^\s*(?:export\s+)?([A-Za-z_][A-Za-z0-9_]*)\s*=\s*(.*)$/);
    if (!match || !SECRET_KEY.test(match[1])) { out.push(line); continue; }
    const value = match[2].trim(), quote = value[0];
    if ((quote === '"' || quote === "'" || quote === '`') && value.indexOf(quote, 1) === -1) open = quote;
    out.push(`${line.slice(0, line.indexOf('=') + 1)} <REDACTED>`);
  }
  return out.join('\n');
}
export function minifyCss(source: string): string {
  // 1) Lift strings out so their contents are never touched; comments count as whitespace.
  const strings: string[] = [];
  let plain = '', quote = '', current = '';
  for (let i = 0; i < source.length; i++) {
    const ch = source[i];
    if (quote) {
      current += ch;
      if (ch === '\\') current += source[++i] ?? '';
      else if (ch === quote) { plain += `\u0000${strings.push(current) - 1}\u0000`; quote = ''; current = ''; }
      continue;
    }
    if (ch === '/' && source[i + 1] === '*') { const end = source.indexOf('*/', i + 2); i = end < 0 ? source.length : end + 1; plain += ' '; continue; }
    if (ch === '"' || ch === "'") { quote = ch; current = ch; continue; }
    plain += ch;
  }
  if (quote) plain += `\u0000${strings.push(current) - 1}\u0000`; // unterminated string: keep as written
  // 2) Remove only whitespace that can never change meaning. Spaces between words, around ")" / "]" / "*"
  //    (descendant selectors, "and (" in media queries) and around "+"/"-" (calc) are kept.
  let css = plain.replace(/\s+/g, ' ')
    .replace(/ ?([{};,]) ?/g, '$1')
    .replace(/ ?: /g, ':')
    .replace(/ ?([>~]) ?/g, '$1')
    .replace(/ !/g, '!')
    .replace(/;}/g, '}')
    .trim();
  css = css.replace(/\u0000(\d+)\u0000/g, (_m, n: string) => strings[Number(n)]);
  return css;
}
export function convertColor(input: string): string {
  const text = input.trim();
  let r: number, g: number, b: number, alpha: number | null = null;
  const hex = text.match(/^#?([0-9a-f]{3,4}|[0-9a-f]{6}|[0-9a-f]{8})$/i);
  const rgb = text.match(/^rgba?\(\s*(\d{1,3})\s*[, ]\s*(\d{1,3})\s*[, ]\s*(\d{1,3})\s*(?:[,/]\s*(\d*\.?\d+%?)\s*)?\)$/i);
  const hsl = text.match(/^hsla?\(\s*(-?\d*\.?\d+)(?:deg)?\s*[, ]\s*(\d*\.?\d+)%\s*[, ]\s*(\d*\.?\d+)%\s*(?:[,/]\s*(\d*\.?\d+%?)\s*)?\)$/i);
  const parseAlpha = (v: string | undefined) => v === undefined ? null : Math.min(1, v.endsWith('%') ? Number(v.slice(0, -1)) / 100 : Number(v));
  if (hex) {
    let value = hex[1];
    if (value.length <= 4) value = [...value].map(x => x + x).join('');
    r = parseInt(value.slice(0, 2), 16); g = parseInt(value.slice(2, 4), 16); b = parseInt(value.slice(4, 6), 16);
    if (value.length === 8) alpha = Math.round(parseInt(value.slice(6, 8), 16) / 255 * 100) / 100;
  } else if (rgb) {
    [r, g, b] = rgb.slice(1, 4).map(Number);
    if ([r, g, b].some(v => v > 255)) throw new Error('RGB values must be 0–255.');
    alpha = parseAlpha(rgb[4]);
  } else if (hsl) {
    const h = ((Number(hsl[1]) % 360) + 360) % 360, sat = Number(hsl[2]) / 100, light = Number(hsl[3]) / 100;
    if (sat > 1 || light > 1) throw new Error('Saturation and lightness must be 0–100%.');
    const c = (1 - Math.abs(2 * light - 1)) * sat, x = c * (1 - Math.abs((h / 60) % 2 - 1)), m = light - c / 2;
    const [r1, g1, b1] = h < 60 ? [c, x, 0] : h < 120 ? [x, c, 0] : h < 180 ? [0, c, x] : h < 240 ? [0, x, c] : h < 300 ? [x, 0, c] : [c, 0, x];
    r = Math.round((r1 + m) * 255); g = Math.round((g1 + m) * 255); b = Math.round((b1 + m) * 255);
    alpha = parseAlpha(hsl[4]);
  } else throw new Error('Enter HEX (#RGB, #RRGGBB, #RRGGBBAA), rgb(r, g, b) or hsl(h, s%, l%).');
  const max = Math.max(r, g, b) / 255, min = Math.min(r, g, b) / 255, delta = max - min;
  let h = 0, saturation = 0; const lightness = (max + min) / 2;
  if (delta) { saturation = delta / (1 - Math.abs(2 * lightness - 1)); if (max === r / 255) h = 60 * (((g / 255 - b / 255) / delta) % 6); else if (max === g / 255) h = 60 * ((b / 255 - r / 255) / delta + 2); else h = 60 * ((r / 255 - g / 255) / delta + 4); }
  h = (h + 360) % 360;
  const alphaHex = alpha === null ? '' : Math.round(alpha * 255).toString(16).padStart(2, '0').toUpperCase();
  return `HEX: #${[r, g, b].map(v => v.toString(16).padStart(2, '0')).join('').toUpperCase()}${alphaHex}\nRGB: rgb(${r}, ${g}, ${b})\nHSL: hsl(${Math.round(h)}, ${Math.round(saturation * 100)}%, ${Math.round(lightness * 100)}%)${alpha === null ? '' : `\nAlpha: ${alpha}`}`;
}
