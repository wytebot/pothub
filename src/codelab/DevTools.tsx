import { useState } from 'react';
import { platform } from '../platform';
import {
  base64Decode, base64Encode, convertColor, convertTimestamp, decodeJwt, formatJson,
  generateAndroidSigningSetup, generateUuid, htmlEscape, htmlUnescape, minifyCss,
  redactEnv, sha256, testRegex, urlDecode, urlEncode,
} from './toolFunctions';

type Tool = 'json' | 'base64' | 'url' | 'jwt' | 'hash' | 'uuid' | 'regex' | 'android' | 'html' | 'time' | 'env' | 'css' | 'color';
const tools: { id: Tool; label: string; desc: string }[] = [
  { id: 'json', label: 'JSON Studio', desc: 'Format, minify and validate JSON.' },
  { id: 'base64', label: 'Base64', desc: 'Encode or decode UTF-8 text.' },
  { id: 'url', label: 'URL', desc: 'Encode or decode URL components.' },
  { id: 'jwt', label: 'JWT Decoder', desc: 'Decode header and payload locally. Signature is not verified.' },
  { id: 'hash', label: 'SHA-256', desc: 'Calculate SHA-256 locally in your browser.' },
  { id: 'uuid', label: 'UUID Generator', desc: 'Generate cryptographically random UUIDs.' },
  { id: 'regex', label: 'Regex Tester', desc: 'Pattern on the first line (plain or /pattern/flags), sample text below. Shows up to 500 matches.' },
  { id: 'android', label: 'Android keystore generator', desc: 'Download a local shell script that creates a real release keystore without uploading it.' },
  { id: 'html', label: 'HTML Escape', desc: 'Escape or unescape common HTML entities locally.' },
  { id: 'time', label: 'Timestamp', desc: 'Convert Unix seconds, milliseconds or ISO dates.' },
  { id: 'env', label: 'Env Redactor', desc: 'Redact likely secret values before sharing .env text.' },
  { id: 'css', label: 'CSS Minifier', desc: 'Basic CSS minification; review output, especially calc() expressions.' },
  { id: 'color', label: 'Color Converter', desc: 'Convert HEX (3/4/6/8 digits), rgb()/rgba() and hsl()/hsla() to HEX, RGB and HSL.' },
];

export function DevTools() {
  const [active, setActive] = useState<Tool>('json');
  const [input, setInput] = useState('');
  const [output, setOutput] = useState('');
  const [error, setError] = useState('');
  const [regexFlags, setRegexFlags] = useState('g');
  const [search, setSearch] = useState('');
  const [copied, setCopied] = useState(false);
  const visibleTools = tools.filter(t => `${t.label} ${t.desc}`.toLowerCase().includes(search.toLowerCase()));
  const selected = tools.find(t => t.id === active)!;

  const run = async (action: 'format' | 'minify' | 'encode' | 'decode' | 'one' | 'bulk' | 'run') => {
    setError(''); setOutput(''); setCopied(false);
    try {
      let result = '';
      switch (active) {
        case 'json': result = formatJson(input, action === 'minify'); break;
        case 'base64': result = action === 'decode' ? base64Decode(input) : base64Encode(input); break;
        case 'url': result = action === 'decode' ? urlDecode(input) : urlEncode(input); break;
        case 'jwt': result = decodeJwt(input); break;
        case 'hash': result = await sha256(input); break;
        case 'uuid': result = generateUuid(action === 'bulk' ? 10 : 1); break;
        case 'regex': result = testRegex(input, regexFlags); break;
        case 'android': result = generateAndroidSigningSetup(); break;
        case 'html': result = action === 'decode' ? htmlUnescape(input) : htmlEscape(input); break;
        case 'time': result = convertTimestamp(input); break;
        case 'env': result = redactEnv(input); break;
        case 'css': result = minifyCss(input); break;
        case 'color': result = convertColor(input); break;
      }
      setOutput(result);
    } catch (e) { setError(e instanceof Error ? e.message : 'Tool failed.'); }
  };
  const copyOutput = async () => {
    if (!navigator.clipboard?.writeText) { setError('Clipboard unavailable. Select and copy the output manually.'); return; }
    try { await navigator.clipboard.writeText(output); setCopied(true); setError(''); }
    catch { setError('Clipboard access unavailable. Select and copy the output manually.'); }
  };
  // Blob-URL anchors do nothing inside the Android WebView, so saving goes through the platform layer (share sheet on Android).
  const downloadScript = async () => {
    try { const r = await platform.saveFile(new Blob([output], { type: 'text/x-shellscript' }), 'generate-android-keystore.sh'); if (r === 'saved') { setError(''); } }
    catch (e) { setError(e instanceof Error ? `Could not save the script: ${e.message}` : 'Could not save the script. Copy the output instead.'); }
  };
  const selectTool = (id: Tool) => { setActive(id); setInput(''); setOutput(''); setError(''); setCopied(false); };
  const placeholder = active === 'regex' ? 'Pattern on the first line, sample text below…'
    : active === 'jwt' ? 'Paste a JWT token…'
    : active === 'android' ? 'Optional note (not used in generated commands)…'
    : active === 'env' ? 'Paste .env text (likely secret values will be redacted)…'
    : active === 'time' ? 'Unix timestamp or ISO date…'
    : active === 'color' ? 'HEX, rgb(r, g, b) or hsl(h, s%, l%)…'
    : active === 'css' ? 'Paste CSS…'
    : active === 'html' ? 'Paste HTML/text…' : 'Paste or type input…';
  return <section className="cl-devtools">
    <header className="cl-devtools-head"><h2>Developer toolbox</h2><p>Useful utilities in one place. Processing stays on this device; tool inputs are not uploaded.</p></header>
    <label className="cl-devtools-search">Find a tool<input value={search} onChange={e => setSearch(e.target.value)} placeholder="Search tools…" aria-label="Search developer tools" /></label>
    <div className="cl-devtools-nav" role="toolbar" aria-label="Developer tools">
      {visibleTools.map(t => <button type="button" key={t.id} aria-pressed={active === t.id} className={`cl-devtools-tab${active === t.id ? ' active' : ''}`} onClick={() => selectTool(t.id)}>{t.label}</button>)}
    </div>
    {!visibleTools.length && <p className="muted">No tools match this search.</p>}
    <div className="cl-devtools-card">
      <h3>{selected.label}</h3><p className="muted">{selected.desc}</p>
      {active === 'regex' && <label className="cl-devtools-inline">Flags<input value={regexFlags} onChange={e => setRegexFlags(e.target.value.replace(/[^dgimsuvy]/g, ''))} maxLength={7} aria-label="Regex flags" /></label>}
      <textarea value={input} onChange={e => setInput(e.target.value)} placeholder={placeholder} rows={8} spellCheck={false} autoCapitalize="off" autoCorrect="off" aria-label={`${selected.label} input`} />
      <div className="cl-devtools-actions">
        {active === 'json' ? <><button className="btn primary" onClick={() => void run('format')}>Format</button><button className="btn" onClick={() => void run('minify')}>Minify</button></>
          : active === 'base64' || active === 'url' ? <><button className="btn primary" onClick={() => void run('encode')}>Encode</button><button className="btn" onClick={() => void run('decode')}>Decode</button></>
          : active === 'html' ? <><button className="btn primary" onClick={() => void run('encode')}>Escape</button><button className="btn" onClick={() => void run('decode')}>Unescape</button></>
          : active === 'uuid' ? <><button className="btn primary" onClick={() => void run('one')}>Generate UUID</button><button className="btn" onClick={() => void run('bulk')}>Generate 10</button></>
          : <button className="btn primary" onClick={() => void run('run')}>{active === 'hash' ? 'SHA-256' : active === 'regex' ? 'Test pattern' : active === 'jwt' ? 'Decode JWT' : active === 'android' ? 'Generate signing setup' : active === 'env' ? 'Redact secrets' : active === 'css' ? 'Minify CSS' : active === 'time' || active === 'color' ? 'Convert' : 'Run tool'}</button>}
      </div>
      {error && <div className="notice error" role="alert">{error}</div>}
      {copied && <div className="notice success" role="status">Copied to clipboard.</div>}
      {output && <div className="cl-devtools-output"><div className="row between"><strong>Output</strong><div className="row"><button className="btn" onClick={() => void copyOutput()}>Copy</button>{active==='android'&&<button className="btn" onClick={()=>void downloadScript()}>Download script</button>}</div></div><pre>{output}</pre></div>}
    </div>
    <p className="muted small">No uploads or server calls. JWT signatures are not verified. The keystore script runs locally on your computer, prompts for passwords, and does not send key material to MonyGist.</p>
  </section>;
}
