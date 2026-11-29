import { useCallback, useEffect, useMemo, useRef, useState, type CSSProperties } from 'react';

import { announceChats, CHAT_OPEN, currentChatId, openChat, setCurrentChatId, titleFrom } from '../chat/state';
import type { ChatMessage as Msg } from '../chat/types';
import { getChat, putChat, getArtifact, putArtifact, allChats } from '../storage/db';
import { defaultKeys, listKeys } from '../vault/vault';
import { FNS } from '../models/providerInfo';
import { uid } from '../storage/db';
import { RunLog } from '../agent/log';
import { FadeStatus } from '../ui/FadeStatus';
import { Select } from '../ui/Select';
import { Sources } from '../ui/Sources';
import { nameFromText } from '../agent/fileNames';
import { Markdown } from '../ui/Markdown';
import { useOutside } from '../ui/useOutside';
import { deliverable, runInfo, runText } from '../agent/workflow';
import { DETACH, dropPending, follow, pendingFor, pendingJobs, type PendingJob } from '../agent/background';
import { notifyDone } from '../notify';
import { parseCommands } from '../agent/commands';
import { friendlyNote } from '../agent/friendly';
import { MAX_FILES, meta, sizeLabel, toAttachments, type Attachment } from '../agent/attachments';
import { consumeFileQuota, FILE_ANALYSIS_LIMIT, formatQuotaReset, getFileQuota, type FileQuota } from '../agent/fileQuota';
import type { OutFile } from '../agent/deliver';
import type { ChatTurn } from '../models/text';
import { getSettings, saveSettings } from '../settings';
import { platform } from '../platform';
import { Icon } from '../ui/Icon';
import { detectLocal, runLocal } from '../agent/local';
import { RepoPicker, TagRow } from '../ui/RepoPicker';
import { atQuery, loadKept, saveKept, toggleTag, type Tag, type TagMode } from '../repo/tags';
import { startRepoReading, readNextRepoReadingChunk, getRepoReadingState, appendRepoReadingNote, rollbackRepoReadingChunk, type RepoReadingState, REPO_READING_CHUNK_CHARS } from '../repo/context';
import { loadGithubToken, dispatchMonyGistAgent, dispatchGithubWorkflow, setGithubRepoVariable, github } from '../repo/github';
import { loadVercelToken, vcProjects, vcDeployments, setVercelProjectVariable } from '../repo/vercel';
import { GeneratedCommitMenu } from '../ui/GeneratedCommitMenu';
import { detectChatAction, type ChatAction } from '../chat/platformActions';
import { unzipSync, strFromU8 } from 'fflate';
import { requestSite } from '../security/api';
import { BuildRequestDialog, type BuildDispatchResult } from '../ui/BuildRequestDialog';
import { useDialog } from '../ui/Dialog';

const OLD_KEY = 'chat.v3';
const PROMPTS = [
  'Write a detailed business plan for a small bakery in Lagos',
  'Explain how mortgages work, with worked examples',
  'Explain how to use responsive layouts and accessibility together',
  'Create a 7-day study plan for exam revision as a table',
  'Write a detailed launch plan for a small business',
  'Compare common frontend architecture patterns with examples',
  'Write a professional cover letter for a sales role as a Word document',
  'Draft a technical README for a new application',
  'Compare React and Vue for a small team, in a table',
  'Build a responsive dashboard with a clean design',
  'Summarise a long article into key points (attach it with +)',
  'Create a step-by-step debugging checklist for a failing build',
  'Design a database schema for a small inventory application',
];
const logs = new Map<string, RunLog>();
const outFiles = new Map<string, OutFile>();
const keepArtifact = (id: string, file: OutFile) => { outFiles.set(id, file); void putArtifact(id, file).catch(() => {}); };
const sent = new Map<string, Attachment[]>();
const sentPrompts = new Map<string, string>();
const GLYPH: Record<string, string> = { pdf: 'PDF', docx: 'DOC', text: 'TXT', office: 'DOC', archive: 'ZIP', binary: 'FILE' };
/** Messages as they come back from storage: files built last time are gone, and a request that was still running is checked against the job list. */
function revive(all: Msg[]): Msg[] {
  return all.map((m) => {
    if (m.state !== 'working') return m;
    if (pendingFor(m.id)) return m; // still running on the server: it is picked up again below
    return { ...m, state: 'error' as const, note: 'This request was interrupted. Send it again.' };
  });
}
/** The chat from before conversations were kept in IndexedDB. Moved over once, then removed. */
function takeLegacy(): Msg[] {
  try {
    const raw = localStorage.getItem(OLD_KEY) ?? localStorage.getItem('chat.v2'); if (!raw) return [];
    const all = JSON.parse(raw) as Msg[]; return Array.isArray(all) ? all : [];
  } catch { return []; }
}

/** Every answered question in this chat, so a follow-up like "make it shorter" has something to refer to. Only text answers count. */
function historyOf(ms: Msg[]): ChatTurn[] {
  const turns: ChatTurn[] = [];
  for (let i = 1; i < ms.length; i++) {
    const a = ms[i]; const u = ms[i - 1];
    if (a.role === 'assistant' && a.state === 'done' && a.text && u.role === 'user' && u.text) turns.push({ role: 'user', text: u.text }, { role: 'assistant', text: a.text });
  }
  // Keep all history in IndexedDB; send only a plan-aware recent window to the provider.
  const maxPairs = 8;
  return turns.slice(-maxPairs * 2);
}
/** On explicit continuity requests, recall relevant recent chats and recover saved artifacts locally. */
async function recallPreviousChats(prompt: string, currentId: string, log?: RunLog): Promise<ChatTurn[]> {
  const continuityCue = /\b(continue|previous|earlier|last time|last chat|same project|same repo|that project|my project|the app|our app|the code|generated file|the zip|we discussed|we talked|we were|as before|remember|revisit|resume|pick up|recover|update it|fix it again|the issue|this bug)\b/i;
  const shortFollowUp = prompt.trim().length < 100 && /\b(it|that|this|same|again|why|how|continue|fix|update|change|finish|improve)\b/i.test(prompt);
  if (!continuityCue.test(prompt) && !shortFollowUp) return [];
  try {
    log?.step('Searching previous chats and generated files for continuity…');
    const chats=(await allChats()).filter(c=>c.id!==currentId&&c.messages?.length).sort((a,b)=>b.updatedAt-a.updatedAt).slice(0,12);
    const terms=new Set(prompt.toLowerCase().split(/[^a-z0-9]+/).filter(w=>w.length>3));
    const ranked=chats.map(c=>{const txt=`${c.title} ${c.messages.map(m=>m.text||'').join(' ')}`.toLowerCase();let score=0;for(const w of terms)if(txt.includes(w))score++;return {c,score};}).sort((a,b)=>b.score-a.score||b.c.updatedAt-a.c.updatedAt).slice(0,3);
    const result:ChatTurn[]=[];let budget=11000;
    for(const {c} of ranked){log?.step(`Checking earlier chat: ${c.title.slice(0,72)}…`);result.push({role:'user',text:`[Relevant earlier MonyGist chat: ${c.title}]`});for(const m of c.messages.filter(m=>m.state==='done'&&m.text).slice(-5)){if(budget<=0)break;const content=m.text.slice(-Math.min(2500,budget));result.push({role:m.role==='assistant'?'assistant':'user',text:content});budget-=content.length;if(m.role==='assistant'&&m.fileOut&&budget>500){log?.step(`Recovering generated file: ${m.fileOut.name}…`);const artifact=await getArtifact(m.id);if(artifact){let recovered='';if(/\.zip$/i.test(artifact.name)){try{const entries=unzipSync(new Uint8Array(await artifact.blob.arrayBuffer()));recovered=Object.entries(entries).filter(([n,b])=>!n.endsWith('/')&&b.length<200000&&!b.some(x=>x===0)).map(([n,b])=>`--- ${n} ---\n${strFromU8(b).slice(0,1600)}`).join('\n\n').slice(0,Math.min(3500,budget));}catch{}}else if(artifact.blob.size<100000)recovered=(await artifact.blob.text()).slice(0,Math.min(3500,budget));if(recovered){log?.step(`Recovered readable content from ${artifact.name}`);result.push({role:'assistant',text:`[Recovered contents from previous generated artifact: ${artifact.name}]\n${recovered}`});budget-=recovered.length;}else log?.step(`No readable content recovered from ${artifact.name}`);}}}if(budget<=0)break;}
    return result;
  }catch{return [];}
}

function Chip({ a, onRemove }: { a: Attachment; onRemove?: () => void }) {
  return (
    <span className="attach-chip" title={`${a.name} · ${sizeLabel(a.size)}`}>
      <span className="attach-glyph" aria-hidden="true">{GLYPH[a.kind] ?? 'FILE'}</span>
      <span className="attach-name">{a.name}</span>
      {onRemove && <button className="attach-x" aria-label={`Remove ${a.name}`} onClick={onRemove}><Icon name="close" size={12} /></button>}
    </span>
  );
}

function Reply({ m }: { m: Msg }) {
  const isText = m.kind === 'text' && !!m.text;
  return (
    <>
      {isText ? <Markdown text={m.text} /> : m.text && <p className="reply">{m.text}</p>}
      {m.notes?.map((n, i) => <p key={i} className="reply-note">{n}</p>)}
      {m.note && <div className={`friendly-note${m.state === 'error' ? '' : ' soft'}`} role="status"><p>{m.note}</p>{m.providers && <a href="#/providers">Open AI Providers</a>}</div>}
      <Sources sources={m.sources} />
    </>
  );
}

export function Home() {
  const dialog=useDialog();
  const [messages, setMessages] = useState<Msg[]>([]);
  const [repoReading, setRepoReading] = useState<RepoReadingState | null>(null);
  const [ready, setReady] = useState(false);
  const [buildDialogPrompt, setBuildDialogPrompt] = useState('');

  const idRef = useRef('');
  const runningId = useRef('');
  const created = useRef(0);
  const fromLoad = useRef<Msg[] | null>(null);
  const flush = useRef<(() => void) | null>(null);
  const [idea, setIdea] = useState('');
  // Tagged repositories persist in the composer until manually removed or replaced.
  const [tags, setTags] = useState<Tag[]>(() => loadKept());
  const [at, setAt] = useState<{ query: string; start: number; end: number } | null>(null);
  const [picking, setPicking] = useState(false);
  const changeTags = (next: Tag[]) => { setTags(next); saveKept(next); };
  const toggleRepo = (repo: string, mode: TagMode) => {
    changeTags(toggleTag(tags, repo, mode));
    // The "@word" that opened the list is taken out of the message the first time a box is ticked.
    if (at) { setIdea((v) => `${v.slice(0, at.start)}${v.slice(at.end)}`.replace(/^\s+/, '')); setAt(null); }
  };
  const [modelChoice, setModelChoice] = useState(() => getSettings().textModel);
  const [files, setFiles] = useState<Attachment[]>([]);
  const [fileNote, setFileNote] = useState('');
  const [serverQuota, setServerQuota] = useState<FileQuota | null>(null);
  const [editing, setEditing] = useState<{ userId: string; assistantId: string; before: Msg[] } | null>(null);
  const [menu, setMenu] = useState(false);
  const [drag, setDrag] = useState(false);
  const [copied, setCopied] = useState('');
  const [active, setActive] = useState(false);
  const [focused, setFocused] = useState(false);
  const [lift, setLift] = useState(0);
  const [, tick] = useState(0);
  const input = useRef<HTMLTextAreaElement>(null);
  const thread = useRef<HTMLDivElement>(null);
  const abort = useRef<AbortController | null>(null);
  const plus = useRef<HTMLDivElement>(null);
  const fileIn = useRef<HTMLInputElement>(null);
  const prompts = useMemo(() => [...PROMPTS].sort(() => Math.random() - 0.5), []);
  const providerCount = new Set(FNS.flatMap((f) => defaultKeys(f).map((k) => k.provider))).size;
  const backendModels = useMemo(() => listKeys().filter((k) => k.source === 'backend' && k.model && k.defaults?.text !== undefined), [tick]);

  const closeMenu = useCallback(() => setMenu(false), []);
  useOutside(plus, menu, closeMenu);

  // ---- conversations live in IndexedDB: no size cap, and every chat stays in the History menu ----
  const loadChat = useCallback(async (id: string) => {
    let msgs: Msg[] = []; let cid = id; created.current = 0;
    try {
      const c = id ? await getChat(id) : undefined;
      if (c) { msgs = revive(c.messages); created.current = c.createdAt; }
      else if (id) cid = ''; // the pointer led to a chat that no longer exists
      else {
        const legacy = takeLegacy();
        if (legacy.length) {
          cid = uid(); const now = Date.now(); const first = legacy.find((m) => m.role === 'user');
          await putChat({ id: cid, title: titleFrom(first?.text ?? ''), createdAt: now, updatedAt: now, messages: legacy });
          try { localStorage.removeItem(OLD_KEY); localStorage.removeItem('chat.v2'); } catch { /* storage blocked */ }
          msgs = revive(legacy); created.current = now; announceChats();
        }
      }
    } catch { msgs = []; cid = ''; }
    idRef.current = cid; setCurrentChatId(cid); fromLoad.current = msgs; setMessages(msgs); setRepoReading(cid ? await getRepoReadingState(cid).catch(()=>undefined) ?? null : null); setReady(true);
  }, []);
  useEffect(() => { void loadChat(currentChatId()); }, [loadChat]);
  useEffect(() => {
    const f = (e: Event) => {
      abort.current?.abort(runningId.current && pendingFor(runningId.current) ? DETACH : undefined);
      outFiles.clear(); sent.clear();
      setIdea(''); setFiles([]); setFileNote(''); setMenu(false);
      void loadChat((e as CustomEvent<{ id: string | null }>).detail?.id ?? '');
    };
    window.addEventListener(CHAT_OPEN, f); return () => window.removeEventListener(CHAT_OPEN, f);
  }, [loadChat]);

  useEffect(() => {
    if (!ready || !messages.length || messages === fromLoad.current) return;
    const id = idRef.current; if (!id) return;
    const save = () => {
      flush.current = null;
      const first = messages.find((m) => m.role === 'user'); const now = Date.now();
      void putChat({ id, title: titleFrom(first?.text || first?.files?.[0]?.name || ''), createdAt: created.current || now, updatedAt: now, messages }).then(() => announceChats()).catch(() => {});
    };
    flush.current = save; const t = setTimeout(save, 500);
    return () => clearTimeout(t);
  }, [messages, ready]);
  // Leaving the page or the app must not lose the last few seconds.
  useEffect(() => {
    const f = () => flush.current?.();
    const v = () => { if (document.visibilityState === 'hidden') f(); };
    document.addEventListener('visibilitychange', v); window.addEventListener('pagehide', f);
    return () => { document.removeEventListener('visibilitychange', v); window.removeEventListener('pagehide', f); f(); };
  }, []);

  // Rise with the on-screen keyboard (browsers that do not resize the page themselves).
  useEffect(() => {
    const vv = window.visualViewport; if (!vv) return;
    const f = () => { setLift(Math.max(0, Math.round(window.innerHeight - vv.height - vv.offsetTop))); };
    f(); vv.addEventListener('resize', f); vv.addEventListener('scroll', f);
    return () => { vv.removeEventListener('resize', f); vv.removeEventListener('scroll', f); };
  }, []);

  // Grow with the text, up to about 40% of the visible height.
  useEffect(() => {
    const el = input.current; if (!el) return;
    const vh = window.visualViewport?.height ?? window.innerHeight;
    const cap = Math.max(112, Math.min(300, Math.round(vh * 0.4)));
    el.style.height = 'auto'; el.style.height = `${Math.min(el.scrollHeight, cap)}px`; el.style.overflowY = el.scrollHeight > cap ? 'auto' : 'hidden';
  }, [idea, lift]);

  // Keep the newest message in view while work is running.
  const working = active || messages.some((m) => m.state === 'working');
  const toEnd = (smooth = false) => { const el = thread.current; if (el) el.scrollTo({ top: el.scrollHeight, behavior: smooth ? 'smooth' : 'auto' }); };
  useEffect(() => { toEnd(true); }, [messages.length, lift]);
  useEffect(() => {
    if (!working) return;
    const t = setInterval(() => { const el = thread.current; if (el && el.scrollHeight - el.scrollTop - el.clientHeight < 160) el.scrollTop = el.scrollHeight; }, 400);
    return () => clearInterval(t);
  }, [working]);

  const patch = (id: string, p: Partial<Msg>) => setMessages((ms) => ms.map((m) => (m.id === id ? { ...m, ...p } : m)));

  // ---- attachments (+ button, paste, drop) ----
  const addFiles = (list: FileList | File[] | null | undefined) => {
    const picked = Array.from(list ?? []); if (!picked.length) return;
    const quota = serverQuota;
    const room = Math.max(0, Math.min(MAX_FILES - files.length, quota?.premium ? MAX_FILES : quota?.remaining ?? MAX_FILES));
    const { added, skipped } = toAttachments(picked.slice(0, room), files);
    if (added.length) setFiles((f) => [...f, ...added]);
    const quotaNote = quota && !quota.premium && quota.remaining === 0 && quota.resetAt ? `File-analysis allowance used. You can attach and analyze files again after ${formatQuotaReset(quota.resetAt)}.` : picked.length > room ? (quota?.resetAt ? `Only ${room} file(s) can be added now. Your allowance resets ${formatQuotaReset(quota.resetAt)}.` : `Only ${room} file(s) can be added to this message; the per-message limit is ${MAX_FILES}.`) : '';
    setFileNote([quotaNote, skipped.length ? `${skipped.slice(0, 2).join('. ')}${skipped.length > 2 ? ` (and ${skipped.length - 2} more)` : ''}.` : ''].filter(Boolean).join(' '));
    setMenu(false); input.current?.focus();
  };
  useEffect(() => { if (!fileNote || /allowance|analysis/i.test(fileNote)) return; const t = setTimeout(() => setFileNote(''), 7000); return () => clearTimeout(t); }, [fileNote]);
  // The server owns quota and Premium status; refresh the display and expiry without trusting local storage.
  const refreshFileQuota = useCallback(async () => { try { const q = await getFileQuota(); setServerQuota(q); if (q.premium || (q.remaining !== null && q.remaining > 0)) setFileNote((n) => /allowance|analysis/i.test(n) ? '' : n); } catch { setServerQuota(null); } }, []);
  useEffect(() => { void refreshFileQuota(); const t = setInterval(() => { tick((n) => n + 1); void refreshFileQuota(); }, 60_000); return () => clearInterval(t); }, [refreshFileQuota]);
  const pick = (el: HTMLInputElement | null) => { setMenu(false); if (el) { el.value = ''; el.click(); } };

  // ---- jobs that kept running on the server while the app was closed, or while another chat was open ----
  const live = useRef(new Set<string>());
  const following = useRef(new Map<string, AbortController>());
  const settle = useCallback(async (p: PendingJob, change: Partial<Msg>) => {
    if (idRef.current === p.chatId) { patch(p.msgId, change); return; }
    try { const c = await getChat(p.chatId); if (c) { await putChat({ ...c, updatedAt: Date.now(), messages: c.messages.map((m) => (m.id === p.msgId ? { ...m, ...change } : m)) }); announceChats(); } } catch { /* chat removed */ }
  }, []);
  const resumeJobs = useCallback(() => {
    for (const p of pendingJobs()) {
      if (live.current.has(p.msgId) || following.current.has(p.id)) continue;
      const ctl = new AbortController(); following.current.set(p.id, ctl);
      const log = new RunLog(); log.step('Finishing your answer…'); logs.set(p.msgId, log);
      void (async () => {
        let last = 0;
        try {
          const r = await follow(p.id, { signal: ctl.signal, onText: p.wanted.file ? undefined : (t) => { const now = Date.now(); if (idRef.current !== p.chatId || now - last < 150) return; last = now; patch(p.msgId, { kind: 'text', text: t }); } });
          const here = idRef.current === p.chatId;
          const del = here ? await deliverable(r.text, p.wanted, p.prompt, []) : { file: null, notes: p.wanted.file ? ['You were in another chat when this finished, so the file was not built. Ask me to make it from this answer.'] : [] };
          if (del.file) keepArtifact(p.msgId, del.file);
          const notes = [...p.notes, ...del.notes, ...(r.truncated ? ['The answer reached the model\'s length limit. Ask me to continue and I will pick up from here.'] : [])];
          await settle(p, { state: 'done', kind: 'text', text: p.wanted.file && del.file ? `**${del.file.name} is ready.** Download the attached file to review its contents.` : r.text, notes: notes.length ? notes : undefined, sources: p.sources, fileOut: del.file ? { name: del.file.name, size: del.file.blob.size } : undefined });
          dropPending(p.msgId); log.say('ok', 'done');
          void notifyDone({ kind: 'text', title: 'Your answer is ready', body: `${p.modelName} finished “${titleFrom(p.prompt, 'your request').slice(0, 60)}”.`, route: '/' });
        } catch (e) {
          if (ctl.signal.aborted && ctl.signal.reason === DETACH) return;
          const expired = e instanceof Error && /session has expired/i.test(e.message);
          if (expired) return; // keep the job; it is picked up the next time the app opens signed in
          const n = friendlyNote(e, { task: 'text', step: log.lastStep() });
          dropPending(p.msgId);
          await settle(p, { state: 'error', kind: 'text', note: n.cancelled ? 'Stopped.' : n.text, providers: n.providers });
        } finally { following.current.delete(p.id); tick((n) => n + 1); }
      })();
    }
  }, [settle]);
  useEffect(() => {
    if (!ready) return;
    const t = setTimeout(resumeJobs, 800);
    const v = () => { if (document.visibilityState === 'visible') resumeJobs(); };
    document.addEventListener('visibilitychange', v);
    return () => { clearTimeout(t); document.removeEventListener('visibilitychange', v); };
  }, [ready, resumeJobs, messages.length]);
  const stopAll = () => { abort.current?.abort(); following.current.forEach((c) => c.abort()); };

  const run = async (id: string, prompt: string, log: RunLog, atts: Attachment[], history: ChatTurn[]) => {
    const chatIdForRun=idRef.current;
    const ctl = new AbortController(); abort.current = ctl; const signal = ctl.signal; live.current.add(id); runningId.current = id;
    let partial = '';
    try {
      const repoTagged = /^Repositories:\s/m.test(prompt) || atts.some(a => a.name.startsWith('repo-reading-chunk-'));
      const agentPrompt = repoTagged ? `You are acting as MonyGist's repository engineering agent. Treat the attached repository context as source material, inspect the repository file list and every supplied relevant file before answering, trace dependencies and related flows, and propose or implement a complete root-cause fix rather than a superficial snippet. Be explicit about files, tests, build checks and anything that requires GitHub Actions execution. Never claim changes were committed or builds passed unless an available tool actually did it.\n\n${prompt}` : prompt;
      const { text, flags } = parseCommands(agentPrompt);
      if (flags.models) { await runInfo(prompt, log, signal); patch(id, { state: 'done', text: 'These are the models your connected providers offer right now.' }); return; }
      // Local text/document jobs (zip, convert, merge, "make that a PDF") are handled here: no model, no key, no catalog check.
      const local = detectLocal(text, atts, history);
      if (local) {
        log.step('Building your file on this device…');
        const lr = log.start('cmd', `local ${local.kind} --to ${local.format}`);
        const out = await runLocal(local, atts); log.done(lr, `${out.file.name} · ${sizeLabel(out.file.blob.size)}`); log.say('ok', 'done');
        keepArtifact(id, out.file);
        patch(id, { state: 'done', kind: 'text', text: out.text, notes: out.notes.length ? out.notes : undefined, fileOut: { name: out.file.name, size: out.file.blob.size } });
        return;
      }
      // Recall prior chats and recover locally stored generated files for continuity requests.
      const recalled = await recallPreviousChats(prompt, idRef.current, log);
      let contextualHistory = recalled.length ? [...recalled, ...history] : history;
      const repoChunkRequest=atts.some(a=>a.name.startsWith('repo-reading-chunk-'));
      if(repoChunkRequest){
        // Chunk summaries are carried in the persistent investigation notes/current prompt; exclude duplicate raw chunk exchanges.
        const kept:ChatTurn[]=[]; let skipAssistant=false;
        for(const turn of contextualHistory){
          if(turn.role==='user' && /(?:Continue the saved repository investigation|Continue repository reading · chunk|Repository @[^\n]+ is being inspected|repository is too large to read in one request)/i.test(turn.text)){skipAssistant=true;continue;}
          if(turn.role==='assistant' && skipAssistant){skipAssistant=false;continue;}
          skipAssistant=false; kept.push(turn);
        }
        contextualHistory=kept.slice(-8);
      }
      // Text-only routing: every prompt is handled by a text model, including legacy media prompts.
      let last = 0;
      const out = await runText({ prompt, files: atts, web: true, history: contextualHistory, job: { chatId: idRef.current, msgId: id }, prefer: flags.prefer ?? getSettings().priority, signal, log, onText: (t) => {
        partial = t; const now = Date.now(); if (now - last < 90) return; last = now; patch(id, { kind: 'text', text: t });
      }});
      if (out.file) keepArtifact(id, out.file);
      log.say('ok', 'done');
      patch(id, { state: 'done', kind: 'text', text: out.text, notes: out.notes.length ? out.notes : undefined, sources: out.sources?.length ? out.sources : undefined, fileOut: out.file ? { name: out.file.name, size: out.file.blob.size } : undefined });
      if (chatIdForRun) { const reading = await getRepoReadingState(chatIdForRun).catch(()=>undefined); if (reading?.pendingChunk) { await appendRepoReadingNote(chatIdForRun, reading.pendingChunk, out.text); const updated=await getRepoReadingState(chatIdForRun); if(idRef.current===chatIdForRun)setRepoReading(updated??null); } }
      return;
    } catch (e) {
      if(chatIdForRun){ const restored=await rollbackRepoReadingChunk(chatIdForRun).catch(()=>undefined); if(restored&&idRef.current===chatIdForRun) setRepoReading(restored); }
      log.settle('failed');
      const n = friendlyNote(e, { task: 'text', step: log.lastStep() });
      log.say(n.cancelled ? 'warn' : 'err', n.cancelled ? 'cancelled' : (e instanceof Error ? e.message : 'failed'));
      patch(id, { state: 'error', kind: 'text', text: partial, note: n.text, providers: n.providers });
    } finally { abort.current = null; live.current.delete(id); if (runningId.current === id) runningId.current = ''; setActive(false); tick((n) => n + 1); }
  };

  /** Starts a request. With `replace`, the answer to an earlier message is redone in place instead of adding a new exchange. */
  const begin = (prompt: string, atts: Attachment[], replace?: { id: string; before: Msg[]; userId?: string }, displayPrompt = prompt) => {
    const id = replace?.id ?? uid(); const log = new RunLog(); logs.set(id, log); outFiles.delete(id);
    const history = historyOf(replace ? replace.before : messages);
    if (replace) {
      if (replace.userId) { sent.set(replace.userId, atts); sentPrompts.set(replace.userId,prompt); setMessages((ms) => ms.map((m) => m.id === replace.userId ? { ...m, text: displayPrompt, files: atts.map(meta) } : m.id === id ? { id, role: 'assistant', text: '', state: 'working' } : m)); }
      else setMessages((ms) => ms.map((m) => (m.id === id ? { id, role: 'assistant', text: '', state: 'working' } : m)));
    }
    else { if (!idRef.current) { idRef.current = uid(); created.current = Date.now(); setCurrentChatId(idRef.current); } const userId = uid(); sent.set(userId, atts); sentPrompts.set(userId,prompt); setMessages((ms) => [...ms, { id: userId, role: 'user', text: displayPrompt, files: atts.map(meta) }, { id, role: 'assistant', text: '', state: 'working' }]); }
    setActive(true); void run(id, prompt, log, atts, history);
  };
  const appendActionExchange = (prompt: string, answer: string) => {
    if (!idRef.current) { idRef.current = uid(); created.current = Date.now(); setCurrentChatId(idRef.current); }
    const userId=uid(), assistantId=uid(); sent.set(userId,[]);
    setMessages(ms=>[...ms,{id:userId,role:'user',text:prompt,files:[]},{id:assistantId,role:'assistant',text:answer,state:'done',kind:'text'}]);
    tick(n=>n+1);
  };
  useEffect(() => {
    if (!ready) return;
    const key='monygist.chat.failure-draft'; const raw=localStorage.getItem(key); if(!raw)return;
    localStorage.removeItem(key);
    try { const draft=JSON.parse(raw) as {repo:string;branch?:string;title:string;error:string;log:string;analysis:string};
      if(!draft.repo||!draft.title)return;
      const tagged=tags.some(t=>t.repo===draft.repo)?tags.map(t=>t.repo===draft.repo?{repo:draft.repo,mode:'keep' as const}:t):toggleTag(tags,draft.repo,'keep');setTags(tagged);saveKept(tagged);const contextTags=tagged.map(t=>t.repo===draft.repo?{...t,branch:draft.branch}:t);
      const report=`Cloud build failure context for **${draft.repo}${draft.branch?` @ ${draft.branch}`:''}**\n\n**${draft.title}**\n\n### Error summary\n${draft.error}\n\n### Build log excerpt\n\`\`\`\n${(draft.log||'').slice(0,12000)}\n\`\`\`\n\n### Log-derived context\n${(draft.analysis||'The failure log was imported. Send your request for an AI diagnosis and repair.').slice(0,14000)}`;
      appendActionExchange(`Cloud build failure log imported from Deployments for ${draft.repo}`,report);
      setIdea(`Fix the failed build in ${draft.repo}. Use the imported diagnosis and logs, inspect affected repository files, correct the root cause, run relevant checks, and create a ZIP patch for manual GitHub upload. If I have Pro, offer automated commit after confirmation.`);
      setFileNote('The build logs were imported and MonyGist is generating an explanation. A repair request is prefilled for you to send after the explanation.');
      void (async()=>{let prompt=report;let attachments:Attachment[]=[];try{const gh=await loadGithubToken();if(gh&&idRef.current){const reading=await startRepoReading(gh,idRef.current,contextTags,`Diagnose the imported failed build logs for ${draft.repo}; identify affected files and likely root cause.`);const chunk=await readNextRepoReadingChunk(gh,reading);setRepoReading(chunk.state);attachments=[chunk.attachment];prompt=`Repositories: ${contextTags.map(t=>`@${t.repo}`).join(', ')}\n\n${report}\n\n${chunk.hasMore?'The repository is too large to read in one request. Explain that you are reading it in chunks, analyze this first chunk against the build logs, show evidence and what remains unread, and ask the user to reply Continue. End with a “Next files to prioritize” list using only paths shown in the chunk. Do not claim a confirmed root cause without evidence.':'Analyze the imported build logs and repository context with evidence, identify likely affected files and root cause, and give clear corrective steps. Do not write code or commit anything.'}`;}}catch{/* log-only diagnosis is still useful without repo context */}begin(prompt,attachments,undefined,`Analyze imported build failure for ${draft.repo} · repository context${attachments.length?' attached':''}`);})();
    } catch { localStorage.removeItem(key); }
  },[ready]);
  const runChatAction = async (prompt: string, action: ChatAction): Promise<boolean> => {
    setActive(true); setFileNote('Confirming and running the requested platform action…');
    try {
      let result='';
      if (action.kind==='github-variable' || action.kind==='github-workflow' || action.kind==='github-runs') {
        if (!tags.length) { result='Tag a GitHub repository with @ in the composer first. For a generated project, use Commit to GitHub to choose an existing repository or create one.'; }
        else {
          const token=await loadGithubToken(); if(!token)throw new Error('Connect GitHub in Codelab before using GitHub chat actions.');
          const full=tags[0].repo;
          if(action.kind==='github-variable') {
            if(!await dialog.confirm(`Write the non-sensitive GitHub Actions variable ${action.name} to ${full}? This value will be stored as a plain repository variable.`,{title:'Write GitHub variable'})) result='Cancelled. No GitHub variable was changed.';
            else {await setGithubRepoVariable(token,full,action.name,action.value);result=`Saved the non-sensitive GitHub Actions variable **${action.name}** in **${full}**.`;}
          } else if(action.kind==='github-workflow') {
            if(!await dialog.confirm(`Dispatch workflow ${action.workflow} in ${full}${action.branch?` on ${action.branch}`:''}?`,{title:'Dispatch workflow'})) result='Cancelled. No workflow was dispatched.';
            else {await dispatchGithubWorkflow(token,full,action.workflow,action.branch);result=`Queued workflow **${action.workflow}** in **${full}**${action.branch?` on branch **${action.branch}**`:''}. It runs on GitHub even when MonyGist is closed.`;}
          } else {
            const data=await github<{workflow_runs?:{name:string;status:string;conclusion:string|null;html_url:string;head_branch:string}[]}>(token,`/repos/${full}/actions/runs?per_page=5`);
            result=(data.workflow_runs||[]).map(r=>`- [${r.name}](${r.html_url}) · ${r.status}${r.conclusion?` / ${r.conclusion}`:''} · ${r.head_branch}`).join('\n')||`No workflow runs found in ${full}.`;
          }
        }
      } else if(action.kind==='vercel-variable' || action.kind==='vercel-deployments') {
        const token=await loadVercelToken(); if(!token)throw new Error('Connect Vercel in Deployments before using Vercel chat actions.');
        const projects=await vcProjects(token); const savedId=localStorage.getItem('pothub.vercel.project')||''; const project=projects.find(p=>p.id===savedId)||projects.find(p=>tags[0]&&p.repo.toLowerCase()===tags[0].repo.toLowerCase())||projects[0];
        if(!project)throw new Error('No Vercel project is connected. Connect Vercel in Deployments first.');
        if(action.kind==='vercel-variable') {
          if(!await dialog.confirm(`Write the non-sensitive Vercel project variable ${action.name} to ${project.name} across Production, Preview and Development?`,{title:'Write Vercel variable'})) result='Cancelled. No Vercel variable was changed.';
          else {await setVercelProjectVariable(token,project.id,project.team,action.name,action.value);result=`Saved the non-sensitive Vercel variable **${action.name}** to **${project.name}** for Production, Preview and Development.`;}
        } else {
          const deps=await vcDeployments(token,project);result=deps.slice(0,5).map(d=>`- [${d.state}](${d.url}) · ${d.target||'deployment'} · ${d.branch||d.sha.slice(0,7)} · ${new Date(d.created).toLocaleString()}`).join('\n')||`No deployments found for ${project.name}.`;
        }
      }
      appendActionExchange(prompt,result); setFileNote(''); return true;
    } catch(e) { appendActionExchange(prompt,`**Action failed:** ${e instanceof Error?e.message:'Platform action failed.'}`);setFileNote('');return true; }
    finally {setActive(false);tick(n=>n+1);}
  };

  const send = async (value = idea) => {
    const prompt = value.trim(); if ((!prompt && !files.length) || active) return;
    const atts = files;
    const buildIntent = /\b(build|compile|generate)\b.*\b(apk|aab|android app|android package)\b|\b(apk|aab)\b.*\b(build|compile|generate)\b/i.test(prompt);
    if (buildIntent && !editing && !atts.length) {
      if (!tags.length) { appendActionExchange(prompt, 'To build an APK/AAB, tag the GitHub repository first using **@** in the composer. Then send the build request again.'); setIdea(''); return; }
      setBuildDialogPrompt(prompt); setIdea(''); return;
    }
    const action=detectChatAction(prompt); if(action && !editing) { await runChatAction(prompt,action); setIdea('');setFiles([]);setFileNote('');return; }
    // Tagged repository reading is now resumable: only one bounded chunk is read per turn.
    let sendPrompt = prompt; let sendAtts = atts; let displayPrompt = prompt;
    const isContinue = /^continue(?:\b|[.!\s])/i.test(prompt) || /^(?:read (?:the )?(?:next|remaining) (?:chunk|part|files?)|next chunk|next part|access the rest)(?:[.!\s]*)$/i.test(prompt);
    const restartReading = /\b(?:restart|start over|new repo(?:sitory)? scan|new issue analysis)\b/i.test(prompt);
    const contextController=(tags.length||isContinue)?new AbortController():null;
    if(contextController){abort.current=contextController;setActive(true);}
    let contextChatId=idRef.current;
    try {
      let chatId = idRef.current;
      if (!chatId) { chatId = uid(); idRef.current = chatId; created.current = Date.now(); setCurrentChatId(chatId); }
      contextChatId=chatId;
      const savedReading = await getRepoReadingState(chatId).catch(()=>undefined);
      if (isContinue && savedReading && !savedReading.complete) {
        const token = await loadGithubToken(); if (!token) throw new Error('Continuing repository reading requires the connected GitHub session. Reconnect GitHub in Codelab.');
        setFileNote(`Reading repository chunk ${savedReading.chunkNumber+1}…`);
        const chunk = await readNextRepoReadingChunk(token, savedReading, contextController?.signal);
        const notes = savedReading.notes.length ? savedReading.notes.join('\n\n') : 'No prior findings summary is saved yet; use the earlier chat responses as context.';
        sendPrompt = `Continue the saved repository investigation for the original issue: ${savedReading.question}\n\nPreviously read findings (persistent notes):\n${notes}\n\nYou are reading chunk ${chunk.chunkNumber}. Use these notes to guide what to inspect, avoid repeating earlier findings, and connect this chunk to the original issue. ${chunk.hasMore ? 'Keep the chunk update concise; explain what this chunk reveals, its relationship to the issue and what remains unread. Tell the user the repository is being read in chunks and ask them to reply Continue to read the next chunk. End with a short “Next files to prioritize” list using only paths from the remaining-path candidates provided in the chunk.' : 'This is the final repository chunk. Combine all previous notes and current evidence into a consolidated analysis, identify confirmed causes versus hypotheses, and give the recommended solution. Do not ask to Continue unless the output itself is cut off.'}`;
        sendAtts = [...atts, chunk.attachment]; displayPrompt=`Continue repository reading · chunk ${chunk.chunkNumber} · ${chunk.repoLabel}`; setRepoReading(chunk.state);
      } else if (savedReading && tags.length && !restartReading && tags.map(t=>t.repo).join(',')===savedReading.repos.map(r=>r.repo).join(',')) {
        const notes=savedReading.notes.join('\n\n')||'Previous chunk findings are available in this chat history.';
        sendPrompt=`Follow-up question about the saved repository investigation (${savedReading.repos.map(r=>r.repo).join(', ')}): ${prompt}\n\nSaved investigation findings:\n${notes}\n\n${savedReading.complete?'All eligible repository files have been read for the saved investigation. Answer the follow-up using the combined findings and evidence.':'Answer using only material already inspected and clearly state if this follow-up requires reading more repository files. The user can reply Continue to inspect the next chunk.'} Do not restart the reading or claim uninspected files were checked.`;
      } else if (tags.length && !isContinue) {
        const token = await loadGithubToken();
        if (!token) throw new Error('Tagged repositories need GitHub. Open Codelab and connect GitHub, or remove the tag.');
        setFileNote(`Preparing repository reading plan for ${tags.map((t) => t.repo).join(', ')}…`);
        const reading = await startRepoReading(token, chatId, tags, prompt, contextController?.signal);
        const estimatedSize=reading.repos.reduce((n,r)=>n+r.totalBytes,0);
        if(estimatedSize>REPO_READING_CHUNK_CHARS) setFileNote('This repository is too large to read in one request. MonyGist will read it in chunks for better results; starting with chunk 1.');
        const chunk = await readNextRepoReadingChunk(token, reading, contextController?.signal);
        const large = chunk.hasMore;
        sendPrompt = `Repository ${chunk.repoLabel} is being inspected for this question: ${prompt}\n\n${large ? 'The repository is too large to read in one request. Tell the user clearly that it will be inspected in smaller chunks for better results. Explain this is chunk 1, give concise progress findings (keep this chunk response focused), summarize what this chunk reveals and its relationship to the issue, note that remaining files have not yet been read, and ask the user to reply Continue to access the rest. End with a short “Next files to prioritize” list using only paths from the remaining-path candidates provided. Do not claim a final root cause unless this chunk contains sufficient direct evidence.' : 'This repository fits in the current reading request. Analyze the provided repository material with evidence, relate it to the issue, and provide a complete answer.'}`;
        sendAtts = [...atts, chunk.attachment]; setRepoReading(chunk.state);
      }
    } catch (e) { if(contextChatId){const restored=await rollbackRepoReadingChunk(contextChatId).catch(()=>undefined);if(restored&&idRef.current===contextChatId)setRepoReading(restored);} if(contextController){abort.current=null;setActive(false);} setFileNote(e instanceof Error ? e.message : 'The repository could not be read.'); return; }
    let postSendQuotaNote = '';
    if (atts.length) {
      try {
        const quota = await consumeFileQuota(atts.length); setServerQuota(quota);
        if (!quota.premium && quota.remaining === 0 && quota.resetAt) postSendQuotaNote = `You have used all ${FILE_ANALYSIS_LIMIT} file analyses for this 24-hour inactivity window. You can come back after ${formatQuotaReset(quota.resetAt)}.`;
      } catch (e) {
        const message = e instanceof Error ? e.message : 'File allowance could not be verified.';
        if(contextChatId){const restored=await rollbackRepoReadingChunk(contextChatId).catch(()=>undefined);if(restored&&idRef.current===contextChatId)setRepoReading(restored);}
        try { const latest = await getFileQuota(); setServerQuota(latest); if (!latest.premium) setFileNote(latest.remaining === 0 && latest.resetAt ? `Free file-analysis allowance reached. You can come back after ${formatQuotaReset(latest.resetAt)}.` : message); else setFileNote(message); }
        catch { setFileNote(message); }
        if(contextController){abort.current=null;setActive(false);}
        return;
      }
    }
    if(contextController && (contextController.signal.aborted || (contextChatId && contextChatId!==idRef.current))){const restored=await rollbackRepoReadingChunk(contextChatId).catch(()=>undefined);if(restored&&idRef.current===contextChatId)setRepoReading(restored);abort.current=null;setActive(false);setFileNote('Repository reading was cancelled before sending. Open the original chat and Continue to resume.');return;}
    if(contextController){abort.current=null;}
    if (editing) { begin(sendPrompt, sendAtts, { id: editing.assistantId, before: editing.before, userId: editing.userId }, prompt); setEditing(null); }
    else begin(sendPrompt, sendAtts, undefined, displayPrompt);
    setIdea(''); setFiles([]); setFileNote(postSendQuotaNote); setMenu(false); setPicking(false); setAt(null);
    // Coding requests also enqueue a repo-owned GitHub Actions job. The app is not needed after dispatch.
    const cloudRepairIntent = /\b(fix|repair|debug|implement|build|refactor|update|upgrade|patch|resolve|make .*work|add .*feature|code)\b/i.test(prompt) && tags.length > 0;
    if (cloudRepairIntent) {
      void (async () => {
        try {
          const entitlement = await requestSite<{ premium?: boolean }>('/api/billing/status');
          if (!entitlement.premium) { setFileNote('Cloud repair agent is a Pro feature. Your coding answer is still available in chat; upgrade to Pro to queue background GitHub repair, verification, and commits.'); return; }
          const ghToken = await loadGithubToken(); if (!ghToken) return;
          const queueTargets = tags.slice(0, 3);
          const outcomes = await Promise.allSettled(queueTargets.map((tag) => dispatchMonyGistAgent(ghToken, tag.repo, prompt)));
          const queued = outcomes.filter((x) => x.status === 'fulfilled').length; const installed = outcomes.filter((x) => x.status === 'fulfilled' && x.value.installed).length;
          const failures = outcomes.filter((x) => x.status === 'rejected').map((x) => x.reason instanceof Error ? x.reason.message : 'Dispatch failed');
          if (queued) setFileNote(`${queued} GitHub cloud repair job${queued === 1 ? '' : 's'} queued. They continue when MonyGist is closed. ${installed ? `MonyGist installed its agent workflow in ${installed} repo(s). ` : ''}Configure MONYGIST_API_KEY (repository secret), MONYGIST_PROVIDER and MONYGIST_MODEL (repository variables) in each repo. ${failures.length ? `Some dispatches failed: ${failures.join('; ')}` : ''}`);
          else if (failures.length) setFileNote(`Cloud job dispatch failed: ${failures.join('; ')}. Ensure the repository has .github/workflows/monygist-agent.yml and Actions are enabled.`);
        } catch (e) { setFileNote(e instanceof Error ? e.message : 'Could not queue cloud repair.'); }
      })();
    }
    // Repository tags remain attached to the composer across sends.
  };
  /** Regenerate / retry / resend: run the same request again where it stands. */
  const redo = (assistantId: string) => {
    if (active) return; const i = messages.findIndex((m) => m.id === assistantId); const u = messages[i - 1];
    if (i < 1 || u?.role !== 'user') return;
    const atts = sent.get(u.id) ?? []; const redoPrompt=sentPrompts.get(u.id) ?? u.text;
    if (u.files?.length && !atts.length) { setIdea(u.text); setFileNote('Those files are no longer in memory. Attach them again, then send.'); input.current?.focus(); return; }
    begin(redoPrompt, atts, { id: assistantId, before: messages.slice(0, i - 1) }, u.text);
  };
  const flash = (k: string) => { setCopied(k); setTimeout(() => setCopied((c) => (c === k ? '' : c)), 1500); };
  const copyText = (key: string, t: string) => { void navigator.clipboard?.writeText(t).then(() => flash(key)).catch(() => flash(`${key}!`)); };
  const download = async (m: Msg) => {
    let out = outFiles.get(m.id);
    if (!out && m.fileOut) { const saved = await getArtifact(m.id); if (saved) { out = { blob: saved.blob, name: saved.name, mime: saved.mime }; outFiles.set(m.id, out); } }
    if (out) { await platform.saveFile(out.blob, out.name); return; }
    if (m.text) await platform.saveFile(new Blob([m.text], { type: 'text/markdown' }), `${nameFromText(m.text)}.md`);
  };
  const newChat = () => openChat(null);
  const coarse = typeof matchMedia === 'function' && matchMedia('(pointer: coarse)').matches;
  const track = [...prompts, ...prompts];
  const canSend = !!idea.trim() || files.length > 0;

  return (
    <>
    {buildDialogPrompt && <BuildRequestDialog tags={tags} prompt={buildDialogPrompt} onClose={()=>setBuildDialogPrompt('')} onQueued={(result:BuildDispatchResult)=>{setBuildDialogPrompt('');appendActionExchange(buildDialogPrompt, `**Cloud build queued for ${result.repository||tags[0]?.repo}.**\n\n${result.message||'The build runs on GitHub-hosted workers while the app is closed.'}\n\n**Build preferences:** APK/AAB request, framework detection, selected native capabilities and quality checks are applied to the worker job. [Open GitHub Actions](${result.workflowUrl||''}) to follow the timeline, view logs, download artifacts or inspect a failed build. If it fails, ask MonyGist to analyze the build logs and repair the tagged repository; the repair bundle can be exported for manual upload, or Pro can automate commit/repair workflows.`);}} />}
    <section className={`chat-home${drag ? ' dragging' : ''}`} style={{ '--kb': `${lift}px` } as CSSProperties}
      onDragOver={(e) => { if (e.dataTransfer.types.includes('Files')) { e.preventDefault(); setDrag(true); } }}
      onDragLeave={(e) => { if (e.currentTarget === e.target) setDrag(false); }}
      onDrop={(e) => { if (e.dataTransfer.files.length) { e.preventDefault(); addFiles(e.dataTransfer.files); } setDrag(false); }}>
      <header className="chat-top">
        <div className="usage"><span className="muted">{messages.length ? 'Chat' : 'New chat'}</span></div>
        {messages.length > 0 && <button className="chat-new" aria-label="New chat" title="New chat" onClick={newChat}><Icon name="newChat" size={18} /></button>}
      </header>

      <div className="chat-thread" ref={thread} aria-live="polite">
        {!ready ? null : messages.length === 0 ? (
          <div className="chat-empty">
            <h2>What can I help you with?</h2>
            <p className="muted small">Ask, write, research, code or analyse a document.</p>
            {providerCount === 0 && <p className="muted small">File conversion works without any key. When you want writing or research, <a href="#/providers">add an AI key</a>.</p>}
          </div>
        ) : messages.map((m) => m.role === 'user' ? (
          <div key={m.id} className="chat-message user">
            <div className="message-content">
              {(sent.get(m.id)?.length ?? m.files?.length ?? 0) > 0 && (
                <div className="msg-files">
                  {sent.get(m.id) ? sent.get(m.id)!.map((a) => <Chip key={a.id} a={a} />) : m.files!.map((f, i) => <span key={i} className="attach-chip"><span className="attach-glyph" aria-hidden="true">{GLYPH[f.kind] ?? 'FILE'}</span><span className="attach-name">{f.name}</span></span>)}
                </div>
              )}
              {m.text}
            </div>
            <div className="msg-actions">
              {m.text && <button className="ia" aria-label="Copy" title="Copy" onClick={() => copyText(m.id, m.text)}><Icon name={copied === m.id ? 'check' : 'copy'} size={16} /></button>}
              {m.text && <button className="ia" aria-label="Edit message" title="Edit" onClick={() => { const i = messages.findIndex((x) => x.id === m.id); const next = messages[i + 1]; if (next?.role === 'assistant') setEditing({ userId: m.id, assistantId: next.id, before: messages.slice(0, i) }); setIdea(m.text); setFiles(sent.get(m.id) ?? []); input.current?.focus(); }}><Icon name="pencil" size={16} /></button>}
              <button className="ia" aria-label="Send again" title="Send again" disabled={active} onClick={() => { const i = messages.findIndex((x) => x.id === m.id); if (messages[i + 1]) redo(messages[i + 1].id); }}><Icon name="refresh" size={16} /></button>
            </div>
          </div>
        ) : (
          <div key={m.id} className="chat-message assistant">
            <div className="assistant-body">
              <Reply m={m} />
              {m.state === 'working' && <FadeStatus log={logs.get(m.id)} fallback={'Getting started…'} />}
              {m.state !== 'working' && (
                <div className="msg-actions">
                  {m.kind === 'text' && m.text && <button className="ia" aria-label="Copy" title="Copy" onClick={() => copyText(m.id, m.text)}><Icon name={copied === m.id ? 'check' : 'copy'} size={16} /></button>}
                  {m.text && m.state === 'done' && (/\.zip$/i.test(m.fileOut?.name || outFiles.get(m.id)?.name || '')
                    ? <><span className="artifact-ready" role="status">Project bundle ready · download or commit to GitHub</span><button className="btn file" aria-label={`Download ${m.fileOut?.name||'project ZIP'}`} title={`Download ${m.fileOut?.name||'project ZIP'}`} onClick={()=>void download(m)}><Icon name="download" size={16}/><span>Download ZIP</span></button></>
                    : outFiles.has(m.id) ? <button className="primary file" aria-label={`Download ${outFiles.get(m.id)!.name}`} title={`Download ${outFiles.get(m.id)!.name}`} onClick={() => void download(m)}><Icon name="file" size={16} /><span>{outFiles.get(m.id)!.name}</span></button>
                    : <button className="ia" aria-label={'Save as file'} title={'Save as file'} onClick={() => void download(m)}><Icon name="download" size={16} /></button>)}
                  {m.fileOut && <GeneratedCommitMenu artifactId={m.id} artifactName={m.fileOut.name} />}
                  {m.kind === 'text' && m.state === 'done' && /length limit|cut short/.test((m.notes ?? []).join(' ')) && <button className="ia" aria-label="Continue" title="Continue where it stopped" disabled={active} onClick={() => send('Continue exactly where you stopped.')}><Icon name="continue" size={16} /></button>}
                  {repoReading && !repoReading.complete && m.state === 'done' && messages.filter(x=>x.role==='assistant'&&x.state==='done').at(-1)?.id===m.id && <button className="btn sm" disabled={active} onClick={()=>send('Continue')}><Icon name="continue" size={15}/> Read next repository chunk</button>}
                  <button className="ia" aria-label={m.state === 'error' ? 'Try again' : 'Regenerate'} title={m.state === 'error' ? 'Try again' : 'Regenerate'} disabled={active} onClick={() => redo(m.id)}><Icon name="refresh" size={16} /></button>
                </div>
              )}
            </div>
          </div>
        ))}
      </div>

      <div className="chat-bottom">
        {ready && messages.length === 0 && !focused && !idea.trim() && !files.length && (
          <div className="marquee" aria-label="Suggested prompts">
            <div className="marquee-track">
              {track.map((p, i) => <button key={`${p}-${i}`} className="suggestion" tabIndex={i < prompts.length ? 0 : -1} aria-hidden={i >= prompts.length} onClick={() => { setIdea(p); input.current?.focus(); }}>{p}</button>)}
            </div>
          </div>
        )}
        {editing && <div className="notice" role="status">Editing this request. Sending will update its existing reply instead of adding a new conversation entry. <button className="btn" onClick={() => { setEditing(null); setIdea(''); setFiles([]); }}>Cancel edit</button></div>}
        {fileNote && <p className="attach-note" role="status">{fileNote}</p>}
        {repoReading && !repoReading.complete && <div className="notice" role="status"><strong>Repository reading in progress · chunk {repoReading.chunkNumber}</strong><span>Findings and the reading cursor are saved in this chat. Use Continue to inspect the next relevant files.</span></div>}
        <div className="chat-composer">
          {files.length > 0 && (
            <div className="attach-row" aria-label="Attached files">
              {files.map((a) => <Chip key={a.id} a={a} onRemove={() => setFiles((f) => f.filter((x) => x.id !== a.id))} />)}
            </div>
          )}
          <TagRow tags={tags} onRemove={(repo) => changeTags(tags.filter((t) => t.repo !== repo))} />
          {picking && <RepoPicker query={at?.query ?? ''} tags={tags} onToggle={toggleRepo} onClose={() => { setPicking(false); setAt(null); }} />}
          <div className="composer-row">
            <div className="composer-input-row">
            <textarea ref={input} value={idea} rows={1} enterKeyHint="send" placeholder={files.length ? 'Add a message about your files…' : tags.length ? 'Ask about the tagged repositories…' : 'Ask, write, research or code… (@ to tag a repo)'} aria-label="Message"
              onChange={(e) => { const v = e.target.value; setIdea(v); const q = atQuery(v, e.target.selectionStart ?? v.length); setAt(q); setPicking(!!q); }} onFocus={() => { setFocused(true); setTimeout(() => toEnd(), 250); }} onBlur={() => setFocused(false)}
              onPaste={(e) => { if (e.clipboardData.files.length) { e.preventDefault(); addFiles(e.clipboardData.files); } }}
              onKeyDown={(e) => { if (e.key === 'Enter' && !e.shiftKey && !coarse) { e.preventDefault(); send(); } }} />
            </div>
            <div className="composer-controls-row">
            <div className="plus-wrap" ref={plus}>
              <button className="plus-button" type="button" aria-label="Attach any file or media" aria-haspopup="menu" aria-expanded={menu} disabled={files.length >= MAX_FILES || (!!serverQuota && !serverQuota.premium && (serverQuota.remaining ?? 0) <= 0)} onClick={() => setMenu((o) => !o)}><Icon name="plus" size={22} /></button>
              {menu && (
                <div className="plus-menu" role="menu">
                  <button role="menuitem" onClick={() => pick(fileIn.current)}><b aria-hidden="true"><Icon name="file" size={18} /></b><span>Attach files<small>Code, text and documents</small></span></button>
                  <button role="menuitem" onClick={() => { setIdea((v) => `${v ? `${v}\n\n` : ''}Research this thoroughly using current web sources. Compare reliable sources, verify key claims, include dates and cite every factual claim.`); setMenu(false); input.current?.focus(); }}><b aria-hidden="true"><Icon name="globe" size={18} /></b><span>Deep research<small>Search, verify and cite sources</small></span></button>
                  <button role="menuitem" onClick={() => { setIdea((v) => `${v ? `${v}\n\n` : ''}Act as a senior software engineer. Inspect all relevant context, plan first, solve root causes, deliver complete working code for every changed file, include setup commands and explain decisions. Do not omit or truncate code.`); setMenu(false); input.current?.focus(); }}><b aria-hidden="true"><Icon name="code" size={18} /></b><span>Developer mode<small>Complete code, tests and explanations</small></span></button>
                  <button role="menuitem" onClick={() => { setIdea((v) => `${v ? `${v}\n\n` : ''}Use Engineering Agent workflow. First inspect the full relevant project context and existing conventions. Diagnose the root cause before editing. Make a concise plan listing affected files, dependencies, risks, and acceptance criteria. Execute the plan with coordinated, minimal changes; avoid unrelated rewrites and conflicting edits. Review your own diff for regressions and security issues. Run the available type checks, tests, and build commands; fix failures caused by your changes and rerun checks. If a check cannot run, explain the exact blocker and never claim it passed. Deliver a clear summary, files changed, checks actually run, and remaining risks. Keep internal reasoning hidden; show only concise task progress and useful conclusions.`); setMenu(false); input.current?.focus(); }}><b aria-hidden="true"><Icon name="star" size={18} /></b><span>Engineering agent<small>Plan · implement · verify · report</small></span></button>
                  <button role="menuitem" onClick={() => { setIdea((v) => `${v ? `${v}\n\n` : ''}Create a complete downloadable document. Choose the most suitable file format, include the full content, validate the structure and avoid placeholders.`); setMenu(false); input.current?.focus(); }}><b aria-hidden="true"><Icon name="file" size={18} /></b><span>Create a file<small>Document, code or structured data</small></span></button>
                  <a role="menuitem" href="#/codelab" onClick={() => setMenu(false)}><b aria-hidden="true"><Icon name="code" size={18} /></b><span>Codelab<small>Edit and commit GitHub projects</small></span></a>
                  <a role="menuitem" href="#/deployments" onClick={() => setMenu(false)}><b aria-hidden="true"><Icon name="play" size={18} /></b><span>Deployments<small>Analyze and fix failed builds</small></span></a>
                </div>
              )}
              <input ref={fileIn} type="file" accept="*/*" multiple hidden onChange={(e) => { addFiles(e.target.files); e.target.value = ''; }} />
            </div>
            <div className="composer-model-row"><Select label="Choose model" value={modelChoice} onChange={(value) => { setModelChoice(value); saveSettings({ ...getSettings(), textModel: value }); }} options={[{ value: 'auto', label: 'Auto' }, ...backendModels.map((k) => ({ value: `${k.provider}::${k.model}`, label: k.model ?? k.provider }))]} /></div>
            {working
              ? <button className="send-button stop" aria-label="Stop" onClick={stopAll}><Icon name="stop" size={18} /></button>
              : <button className="send-button" aria-label="Send" disabled={!canSend} onClick={() => send()}><Icon name="send" size={20} /></button>}
            </div>
          </div>
        </div>
      </div>
          </section>
    </>
  );
}