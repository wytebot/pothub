import { unzipSync, zipSync, strFromU8, strToU8 } from 'fflate';
import { generateText, type TextRequest, type ProviderErr } from '../models/text';
import type { ProviderId } from '../vault/vault';
import type { Attachment } from './attachments';
import { requestSite } from '../security/api';
import { idToken } from '../auth/session';

const MAX_PROJECT_FILES = 1200, MAX_PROJECT_TEXT = 12 * 1024 * 1024, MAX_FILE_BYTES = 1_000_000, MAX_TOOL_STEPS = 12;
export const toolAgentSafePath = (raw: string) => { const p = String(raw || '').replace(/\\/g, '/').replace(/^\/+/, ''); if (!p || /^[a-z]:\//i.test(p) || p.length > 240 || p.split('/').some(x => !x || x === '.' || x === '..') || /[\u0000-\u001f]/.test(p)) return null; return p; };
const isSecretPath = (p: string) => /(^|\/)(\.env(?:\.[^/]+)?|.*(?:service[-_]?account|credentials|secrets?)\.json|id_rsa|id_ed25519|.*\.pem|.*\.key)$/i.test(p);
const isText = (p: string, b: Uint8Array) => { const ext = p.split('.').pop()?.toLowerCase() || ''; if (/^(png|jpe?g|gif|webp|ico|pdf|zip|gz|tar|apk|aab|woff2?|ttf|otf|mp[34]|mov|xlsx|docx|pptx)$/i.test(ext)) return false; if (b.length > MAX_FILE_BYTES) return false; return !b.subarray(0, 4096).includes(0); };
const trimTool = (s: string) => s.length > 12_000 ? s.slice(0, 12_000) + '\n[tool output capped]' : s;
const parseAction = (s: string) => { const t = s.trim().replace(/^```(?:json)?\s*/i, '').replace(/\s*```$/, ''); try { return JSON.parse(t); } catch { const m = t.match(/\{[\s\S]*\}/); if (m) try { return JSON.parse(m[0]); } catch {} return null; } };

async function remoteSessionCreate(files: Record<string, string>) {
  const token = await idToken(); if (!token) throw new Error('Not signed in to Firebase.');
  const zipFiles: Record<string, Uint8Array> = {}; for (const [p, c] of Object.entries(files)) zipFiles[p] = strToU8(c);
  const packed = zipSync(zipFiles); if (packed.length > 2_900_000) throw new Error('The tool-agent project ZIP is larger than the secure API upload limit.');
  const archive = btoa(Array.from(packed, b => String.fromCharCode(b)).join(''));
  const session = await requestSite<{ id: string; expiresAt: number; engine: string[]; setup?: { name: string; status: string; detail?: string }[] }>('/api/sandbox/create', { archive }, 100_000);
  return session;
}
async function remoteSync(id: string, files: Record<string, string>) {
  const packed = zipSync(Object.fromEntries(Object.entries(files).map(([p, c]) => [p, strToU8(c)])));
  if (packed.length > 2_900_000) throw new Error('Sync ZIP exceeds the sandbox API upload limit.');
  const archive = btoa(Array.from(packed, b => String.fromCharCode(b)).join(''));
  return requestSite<{ synced: boolean; setup?: { name: string; status: string; detail?: string }[] }>('/api/sandbox/sync', { id, archive }, 100_000);
}
async function remoteExec(id: string, command: string) {
  const token = await idToken(); if (!token) throw new Error('Sign in again to execute a sandbox command.');
  const site = (import.meta.env.VITE_SITE_ORIGIN as string | undefined)?.trim().replace(/\/$/, '') || 'https://pothub-self.vercel.app';
  const base = (() => { try { return location.protocol.startsWith('http') && !/^(localhost|127\.0\.0\.1)$/.test(location.hostname) ? '' : site; } catch { return site; } })();
  const r = await fetch(`${base}/api/sandbox/exec`, { method: 'POST', headers: { Authorization: `Bearer ${token}`, 'Content-Type': 'application/json' }, body: JSON.stringify({ id, command }), cache: 'no-store' });
  if (!r.ok) { const j = await r.json().catch(() => ({})); throw new Error(j.error || `Sandbox command failed (${r.status}).`); }
  const reader = r.body?.getReader(); if (!reader) throw new Error('Sandbox output stream was unavailable.'); const decoder = new TextDecoder(); let carry = '', output = '', exitCode: number | null = null;
  while (true) { const { done, value } = await reader.read(); if (done) break; carry += decoder.decode(value, { stream: true }); const events = carry.split('\n\n'); carry = events.pop() || ''; for (const ev of events) { const line = ev.split('\n').find(x => x.startsWith('data: ')); if (!line) continue; try { const data = JSON.parse(line.slice(6)); if (ev.includes('event: output')) output += data.text || ''; else if (ev.includes('event: done')) exitCode = data.exitCode; else if (ev.includes('event: error')) output += `\n[ERROR] ${data.error}`; } catch {} } }
  return { output: trimTool(output), exitCode };
}

/** Tool-based engineering agent. Tool requests are JSON (not hidden provider-native tools), and every filesystem operation stays in an in-memory ZIP workspace. */
export async function runToolAgent(provider: ProviderId, secret: string, base: TextRequest, originalFiles: Attachment[], plan: string, onStep: (message: string) => void) {
  const archive = originalFiles.find(f => f.kind === 'archive' && /\.zip$/i.test(f.name));
  if (!archive) return null;
  const raw = unzipSync(new Uint8Array(await archive.blob.arrayBuffer())); const files: Record<string, string> = {}; let total = 0, skipped = 0;
  for (const [rawPath, bytes] of Object.entries(raw)) { const p = toolAgentSafePath(rawPath); if (!p || isSecretPath(p) || /(^|\/)(node_modules|vendor|\.git|\.dart_tool|\.gradle)(\/|$)/i.test(p) || !isText(p, bytes)) { skipped++; continue; } if (Object.keys(files).length >= MAX_PROJECT_FILES || (total += bytes.length) > MAX_PROJECT_TEXT) throw new Error('The project is too large for tool-agent workspace limits. Use a smaller source ZIP.'); files[p] = strFromU8(bytes); }
  if (!Object.keys(files).length) throw new Error('The attached ZIP did not contain any readable source files.');
  let runner: { id: string; expiresAt: number; engine: string[]; setup?: { name: string; status: string; detail?: string }[] } | null = null; let runnerDirty = false;
  const history: { role: 'user' | 'assistant'; text: string }[] = [];
  const system = `${base.system}\n\nYou are a bounded tool-using software engineering agent. Work on the attached project workspace through explicit tools. You MUST request one tool at a time as a single JSON object, with no Markdown or surrounding prose. Tools: list_files {tool:"list_files", query?:string}; read_file {tool:"read_file", path:string}; search {tool:"search", query:string}; write_file {tool:"write_file", path:string, content:string}; delete_file {tool:"delete_file", path:string}; run_command {tool:"run_command", command:string}; finish {tool:"finish", summary:string}. Never request credentials, expose secrets, or use network commands. Use read/search before edits, write complete file contents, and verify changes with sandbox commands when possible. Stop after the bounded tool budget; finish with concise summary and acceptance status. If sandbox unavailable, report it clearly and continue with static review. Do not claim a command ran unless the tool returned its output.`;
  const initial = `Task: ${base.prompt}\nPlan: ${plan}\nWorkspace manifest (${Object.keys(files).length} readable files; ${skipped} excluded files):\n${Object.keys(files).slice(0, 500).join('\n')}\n\nStart by inspecting relevant files, then make the required edits and verify.`;
  let finalSummary = '', steps = 0; const deleted = new Set<string>();
  for (; steps < MAX_TOOL_STEPS; steps++) {
    if (base.signal?.aborted) throw new Error('Cancelled.');
    onStep(`Tool-agent step ${steps + 1}/${MAX_TOOL_STEPS}: ${steps === 0 ? 'inspect' : 'continue'}`);
    const answer = await generateText(provider, secret, { model: base.model, system, history, prompt: steps === 0 ? initial : 'Choose the next tool or finish. Output only the JSON tool request.', files: [], signal: base.signal, maxTokens: 5000 });
    const action = parseAction(answer.text);
    if (!action || typeof action.tool !== 'string') { history.push({ role: 'assistant', text: answer.text }, { role: 'user', text: 'Your last output was not valid tool JSON. Return exactly one JSON tool request using the defined schema.' }); continue; }
    history.push({ role: 'assistant', text: JSON.stringify(action) });
    let result: unknown;
    const tool = action.tool;
    if (tool === 'list_files') { const q = String(action.query || '').toLowerCase(); result = Object.keys(files).filter(p => !q || p.toLowerCase().includes(q)).slice(0, 400); }
    else if (tool === 'read_file') { const p = toolAgentSafePath(action.path); if (!p) result = { error: 'Invalid path.' }; else if (!(p in files)) result = { error: 'File not present in workspace.' }; else result = { path: p, content: trimTool(files[p]) }; }
    else if (tool === 'search') { const q = String(action.query || '').toLowerCase(); if (!q) result = { error: 'Search query is required.' }; else { const hits: string[] = []; for (const [p, text] of Object.entries(files)) { text.split('\n').forEach((line, i) => { if (line.toLowerCase().includes(q)) hits.push(`${p}:${i + 1}: ${line.slice(0, 260)}`); }); } result = hits.slice(0, 100); } }
    else if (tool === 'write_file') { const p = toolAgentSafePath(action.path); const content = typeof action.content === 'string' ? action.content : ''; if (!p || isSecretPath(p) || content.length > MAX_FILE_BYTES) result = { error: 'Path invalid/secret-like or file exceeds 1 MB.' }; else if (!(p in files) && Object.keys(files).length >= MAX_PROJECT_FILES) result = { error: 'Workspace file-count limit reached.' }; else { total += content.length - (files[p]?.length || 0); if (total > MAX_PROJECT_TEXT) result = { error: 'Workspace text limit reached.' }; else { files[p] = content; runnerDirty = true; result = { written: p, chars: content.length }; } } }
    else if (tool === 'delete_file') { const p = toolAgentSafePath(action.path); if (!p || isSecretPath(p)) result = { error: 'Path is invalid or secret-like.' }; else if (!(p in files)) result = { error: 'File not found in workspace.' }; else { delete files[p]; deleted.add(p); runnerDirty = true; result = { deleted: p }; } }
    else if (tool === 'run_command') { const command = String(action.command || '').trim(); if (!command || command.length > 4000 || /\b(curl|wget|ssh|scp|nc|netcat|telnet|ftp|python\s+-c\s+.*socket|\/dev\/tcp)\b/i.test(command)) result = { error: 'Command is empty, too long, or includes a blocked network command.' }; else { try { let syncInfo: unknown = undefined; if (!runner) { runner = await remoteSessionCreate(files); runnerDirty = false; onStep(`Remote sandbox ready (${runner.engine.join(', ')}).`); } else if (runnerDirty) { const sync = await remoteSync(runner.id, files); runnerDirty = false; syncInfo = { synced: sync.synced, setup: sync.setup }; } result = { ...(syncInfo ? { sync: syncInfo } : {}), ...(await remoteExec(runner.id, command)) }; } catch (e) { result = { error: e instanceof Error ? e.message : 'Remote sandbox is unavailable. No command executed.' }; } } }
    else if (tool === 'finish') { finalSummary = String(action.summary || '').trim(); break; }
    else result = { error: 'Unknown tool. Use the listed tool names.' };
    history.push({ role: 'user', text: `Tool result (${tool}):\n${JSON.stringify(result)}` });
  }
  if (runner) { try { await requestSite('/api/sandbox/close', { id: runner.id }, 15_000); } catch { /* TTL cleans up if close fails */ } }
  const changed = Object.entries(files).filter(([p, text]) => { const before = raw[p]; return !before || strFromU8(before) !== text; });
  let patch = `## Tool-agent result\n\n${finalSummary || `Stopped after ${steps} bounded tool steps without a finish tool.`}\n\nFiles changed: ${changed.length}. Files excluded from the workspace are not modified.\n`;
  for (const [p, content] of changed) patch += `\n=== FILE: ${p} ===\n${content}\n=== END FILE ===\n`;
  for (const p of deleted) patch += `\n=== DELETE: ${p} ===\n`;
  return { text: patch, unread: [], truncated: steps >= MAX_TOOL_STEPS, changedFiles: changed.map(([p]) => p), stepCount: steps + 1, workspaceFiles: Object.keys(files).length };
}
