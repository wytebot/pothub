import { useEffect, useRef, useState, type ReactNode } from 'react';
import { Icon } from './ui/Icon';
import { OfflineBanner } from './ui/OfflineBanner';
import { Home } from './pages/Home';
import { Storage } from './pages/Storage';
import { Providers } from './pages/Providers';
import { Legal } from './pages/Legal';
import { Support } from './pages/Support';
import { Settings } from './pages/Settings';
import { SiteTools } from './pages/SiteTools';
import { Codelab } from './pages/Codelab';
import { Deployments } from './pages/Deployments';
import { Billing } from './pages/Billing';
import { ForgeBuild } from './pages/ForgeBuild';
import { VercelBackend } from './pages/VercelBackend';
import { GithubBackend } from './pages/GithubBackend';
import { DeveloperTools, developerToolSearchEntries } from './pages/DeveloperTools';
import { ConnectEverything } from './pages/ConnectEverything';
import { getStorageInfo } from './storage/quota';
import { useMe, signInWithGoogle, signOut } from './auth/session';
import { applyUpdate, checkForUpdate, UPDATE_READY } from './version';
import { DialogProvider, useDialog } from './ui/Dialog';

type IconName = Parameters<typeof Icon>[0]['name'];
interface Route { path: string; label: string; icon?: IconName; el: ReactNode; }

const primary: Route[] = [
  { path: '/', label: 'Home', icon: 'home', el: <Home /> },
  { path: '/providers', label: 'AI Providers', icon: 'key', el: <Providers /> },
  { path: '/connect', label: 'Connect everything', icon: 'plug', el: <ConnectEverything /> },
  { path: '/sites', label: 'Configured websites', icon: 'link', el: <SiteTools /> },
  { path: '/codelab', label: 'Codelab', icon: 'code', el: <div /> },
  { path: '/deployments', label: 'Deployments', icon: 'play', el: <Deployments /> },
  { path: '/billing', label: 'Premium', icon: 'star', el: <Billing /> },
  { path: '/forge', label: 'App Builder', icon: 'download', el: <ForgeBuild /> },
  { path: '/developer-tools', label: 'Developer Tools', icon: 'code', el: <DeveloperTools /> },
  { path: '/github-backend', label: 'GitHub Environments', icon: 'code', el: <GithubBackend /> },
  { path: '/vercel-backend', label: 'Vercel Backend', icon: 'globe', el: <VercelBackend /> },
];
const secondary: Route[] = [
  { path: '/settings', label: 'Settings', el: <Settings /> },
  { path: '/legal', label: 'Legal documents', el: <Legal /> },
  { path: '/privacy', label: 'Privacy information', el: <Legal id="privacy" /> },
  { path: '/terms', label: 'Terms of service', el: <Legal id="terms" /> },
  { path: '/support', label: 'Support', el: <Support /> },
  { path: '/about', label: 'About', el: <About /> },
  { path: '/storage', label: 'Storage information', el: <Storage /> },
];
const all = [...primary, ...secondary];
const searchEntries: Array<{path:string;label:string;icon:string;description:string;keywords:string}> = [
  { path: '/', label: 'Dashboard', icon: 'home', description: 'Workspace overview and shortcuts', keywords: 'home workspace dashboard overview' },
  { path: '/codelab', label: 'CodeLab', icon: 'code', description: 'Edit repositories, review files, run local developer tools', keywords: 'github repository code editor edit commit branch pull request files terminal sandbox remote shell npm pkg install termux-style cli engines audit check preview branch create pull requests security review sandbox runner repository settings' },
  { path: '/deployments', label: 'Deployments & logs', icon: 'play', description: 'GitHub and Vercel deployment history, build steps, logs and AI analysis', keywords: 'deploy deployment build logs failure debug ai repair artifacts actions vercel github github actions vercel deployments logs analysis artifacts repair' },
  { path: '/forge', label: 'Android App Builder', icon: 'download', description: 'Build APK or AAB from a repository you select using your connected GitHub account', keywords: 'android apk aab app builder build capacitor flutter react native signing build output quality checklist native capabilities quality preferences engines output formats' },
  { path: '/developer-tools', label: 'Developer Tools', icon: 'code', description: '50 local utilities and AI-powered developer tools with IndexedDB history', keywords: 'base64 jwt keystore generator encoding decoding crypto json csv regex hash hmac aes uuid sql css html color timestamp developer tool' },
  { path: '/github-backend', label: 'GitHub Environment', icon: 'code', description: 'Repository secrets, variables and environment settings', keywords: 'github environment secret variable configuration' },
  { path: '/vercel-backend', label: 'Vercel Backend', icon: 'globe', description: 'Serverless backend projects and environment variables', keywords: 'vercel backend serverless api env secrets' },
  { path: '/providers', label: 'AI Providers', icon: 'key', description: 'Manage AI provider connections, models and routing', keywords: 'ai key provider model openai gemini anthropic openrouter api keys models agents routing configuration' },
  { path: '/connect', label: 'Integrations', icon: 'plug', description: 'Connect supported accounts and services', keywords: 'connect integrations accounts plugins services integrations connectors connected apps' },
  { path: '/sites', label: 'Configured websites', icon: 'link', description: 'Website diagnosis, saved sites and crawling tools', keywords: 'website site crawl diagnosis SEO inspect configured web saved websites diagnosis crawler site tools' },
  { path: '/billing', label: 'Billing & Premium', icon: 'star', description: 'Plans, payments, Premium status and recovery', keywords: 'billing payment premium plan subscription recovery code premium plans payment account recovery recovery code plan pricing' },
  { path: '/settings', label: 'Settings', icon: 'sliders', description: 'Account and app settings', keywords: 'settings account preference profile preferences storage theme notifications' },
  { path: '/storage', label: 'Storage information', icon: 'folder', description: 'Local device storage and usage', keywords: 'storage indexeddb space quota files cache' },
  { path: '/support', label: 'Support', icon: 'file-text', description: 'Help and support information', keywords: 'help support' },
  { path: '/about', label: 'About & updates', icon: 'file', description: 'Version information and update check', keywords: 'version update about release' },
  { path: '/legal', label: 'Legal documents', icon: 'file-text', description: 'Legal information', keywords: 'legal documents privacy terms' },
  { path: '/privacy', label: 'Privacy information', icon: 'key', description: 'Privacy details', keywords: 'privacy data security' },
  { path: '/terms', label: 'Terms of service', icon: 'file-text', description: 'Terms and conditions', keywords: 'terms service conditions' },
];
searchEntries.push(...developerToolSearchEntries);

function useRoute() {
  const [h, setH] = useState(() => location.hash.slice(1) || '/');
  useEffect(() => { const f = () => setH(location.hash.slice(1) || '/'); addEventListener('hashchange', f); return () => removeEventListener('hashchange', f); }, []);
  return h;
}

function AppInner() {
  const dialog=useDialog();
  const path = useRoute();
  const me = useMe();
  const [drawer, setDrawer] = useState(false);
  const [searchOpen, setSearchOpen] = useState(false);
  const [searchQuery, setSearchQuery] = useState('');
  const [searchActive, setSearchActive] = useState(0);
  const searchInput = useRef<HTMLInputElement>(null);
  const searchButton = useRef<HTMLButtonElement>(null);
  const [more, setMore] = useState(() => { try { return localStorage.getItem('ui.more') === '1'; } catch { return false; } });
  const [low, setLow] = useState(false);
  const [pull, setPull] = useState(0);
  const pullStart = useRef<{ y: number; x: number; eligible: boolean; tracking: boolean } | null>(null);
  const pullBusy = useRef(false);
  const [update, setUpdate] = useState('');
  const [guestSignInBusy, setGuestSignInBusy] = useState(false);
  const [installPrompt, setInstallPrompt] = useState<Event & { prompt?: () => Promise<void>; userChoice?: Promise<{ outcome: string }> } | null>(null);
  const [installed, setInstalled] = useState(false);
  const [signOutBusy, setSignOutBusy] = useState(false);
  const routePath = path.split('?')[0].startsWith('/sites/') ? '/sites' : path.split('?')[0].startsWith('/developer-tools/') ? '/developer-tools' : path.split('?')[0]; // the old backlink, diagnosis and crawl pages now live inside Configured websites
  const requestedRoute: Route = all.find((r) => r.path === routePath) ?? (path.startsWith('/legal/') ? { path: '/legal', label: 'Legal documents', el: <Legal id={path.slice(7)} /> } : primary[0]);
  const guestAccessible = new Set(['/', '/providers', '/developer-tools', '/legal', '/privacy', '/terms', '/support', '/about']);
  const route: Route = !me && !guestAccessible.has(requestedRoute.path) ? primary[0] : requestedRoute;

  useEffect(() => setDrawer(false), [path]);
  useEffect(() => { const installedEvt = () => setInstalled(true); const before = (e: Event) => { e.preventDefault(); setInstallPrompt(e as Event & { prompt?: () => Promise<void>; userChoice?: Promise<{ outcome: string }> }); }; window.addEventListener('appinstalled', installedEvt); window.addEventListener('beforeinstallprompt', before); return () => { window.removeEventListener('appinstalled', installedEvt); window.removeEventListener('beforeinstallprompt', before); }; }, []);
  const installApp = async () => { if (!installPrompt?.prompt) return; await installPrompt.prompt(); const choice = installPrompt.userChoice ? await installPrompt.userChoice : undefined; if (choice?.outcome === 'accepted') setInstalled(true); setInstallPrompt(null); };
  useEffect(() => { const f = (e: Event) => setUpdate((e as CustomEvent<{ id: string }>).detail?.id ?? 'new'); window.addEventListener(UPDATE_READY, f); return () => window.removeEventListener(UPDATE_READY, f); }, []);
  useEffect(() => { document.title = `${route.label} · MonyGist`; }, [route]);
  useEffect(() => { getStorageInfo().then((i) => setLow(i.supported && i.quota > 0 && i.usage / i.quota > 0.85)).catch(() => {}); }, [path]);
  useEffect(() => { if (!drawer) return; const k = (e: KeyboardEvent) => e.key === 'Escape' && setDrawer(false); addEventListener('keydown', k); return () => removeEventListener('keydown', k); }, [drawer]);
  useEffect(() => { if (!searchOpen) return; const previous = document.body.style.overflow; document.body.style.overflow = 'hidden'; const timer = window.setTimeout(() => searchInput.current?.focus(), 20); return () => { document.body.style.overflow = previous; window.clearTimeout(timer); }; }, [searchOpen]);
  useEffect(() => { setSearchOpen(false); }, [path]);
  useEffect(() => { const key = (e: KeyboardEvent) => { if ((e.ctrlKey || e.metaKey) && e.key.toLowerCase() === 'k') { e.preventDefault(); setSearchOpen(true); setSearchQuery(''); setSearchActive(0); } if (e.key === 'Escape' && searchOpen) { e.preventDefault(); setSearchOpen(false); window.setTimeout(() => searchButton.current?.focus(), 0); } }; window.addEventListener('keydown', key); return () => window.removeEventListener('keydown', key); }, [searchOpen]);

  // Render a public, crawlable guest workspace while Firebase restores the session. Protected navigation is hidden for guests.
  const searchResults = searchEntries.filter(entry => me ? true : guestAccessible.has(entry.path) || entry.path.startsWith('/developer-tools/tool/')).filter(entry => `${entry.label} ${entry.description} ${entry.keywords}`.toLowerCase().includes(searchQuery.trim().toLowerCase())).slice(0, 50);
  const openSearchResult = (path: string) => { setSearchOpen(false); location.hash = `#${path}`; };
  if (me === undefined) return <div className="shell app-startup"><main className="main" aria-live="polite"><div className="startup-status"><span className="startup-mark">M</span><p>Restoring your workspace…</p></div></main></div>;

  const link = (r: Route) => (
    <a key={r.path} href={`#${r.path}`} className={`nav-link${r.path === route.path ? ' current' : ''}`} aria-current={r.path === route.path ? 'page' : undefined}>
      {r.icon ? <Icon name={r.icon} /> : <span className="nav-gap" />}{r.label}
    </a>
  );

  return (
    <div className={'shell'}>
      <header className="topbar">
        <button className="icon-btn" aria-label="Open navigation" aria-expanded={drawer} onClick={() => setDrawer(true)}><Icon name="menu" size={20} /></button>
        <span className="brand">MonyGist</span>
        <button ref={searchButton} type="button" className="global-search-trigger" onClick={() => { setSearchOpen(true); setSearchQuery(''); setSearchActive(0); }} aria-label="Search workspace"><Icon name="search" size={16}/><span>Search</span><kbd>Ctrl/⌘K</kbd></button>
        {installPrompt && !installed && <button className="btn pwa-install" onClick={() => void installApp()}>Install app</button>}
        {!me ? <button className="guest-signin" disabled={guestSignInBusy} onClick={async () => { setGuestSignInBusy(true); try { const r = await signInWithGoogle(); if (!r.ok && r.message) await dialog.alert(`Sign-in failed\n\n${r.message}\n\nCheck your connection, Google sign-in configuration, and whether this app/browser is allowed to open the sign-in window.`, 'Sign-in failed'); } catch (e) { await dialog.alert(e instanceof Error ? e.message : 'Sign-in could not be started.', 'Sign-in failed'); } finally { setGuestSignInBusy(false); } }}>{guestSignInBusy ? 'Signing in…' : 'Sign in'}</button> : <details className="header-tools"><summary>Tools <Icon name="chevron" size={14}/></summary><div className="header-tools-pop"><a href="#/sites">Configured websites</a><a href="#/codelab">Codelab</a><a href="#/billing">Premium & billing</a></div></details>}
      </header>
      {searchOpen && <div className="global-search-scrim" onMouseDown={e => { if (e.target === e.currentTarget) setSearchOpen(false); }}><section className="global-search-dialog" role="dialog" aria-modal="true" aria-labelledby="global-search-title"><div className="global-search-head"><Icon name="search" size={18}/><input ref={searchInput} role="combobox" aria-expanded={true} aria-controls="global-search-results" aria-activedescendant={searchResults[searchActive]?`global-search-result-${searchActive}`:undefined} value={searchQuery} onChange={e => { setSearchQuery(e.target.value); setSearchActive(0); }} onKeyDown={e => { if(e.key==='ArrowDown'){e.preventDefault();setSearchActive(i=>searchResults.length?Math.min(i+1,searchResults.length-1):0);}else if(e.key==='ArrowUp'){e.preventDefault();setSearchActive(i=>searchResults.length?Math.max(i-1,0):0);}else if(e.key==='Enter'&&searchResults[searchActive]){e.preventDefault();openSearchResult(searchResults[searchActive].path);}}} placeholder="Search pages, tools, integrations…" aria-label="Search workspace"/><button type="button" className="global-search-close" onClick={()=>{setSearchOpen(false);window.setTimeout(()=>searchButton.current?.focus(),0);}} aria-label="Close search"><Icon name="close" size={18}/></button></div><div id="global-search-results" className="global-search-results" role="listbox"><h2 id="global-search-title">{searchQuery?'Results':'Quick access'}</h2>{searchResults.length?searchResults.map((entry,i)=><button type="button" role="option" aria-selected={i===searchActive} id={`global-search-result-${i}`} className="global-search-result" key={entry.path} onMouseEnter={()=>setSearchActive(i)} onClick={()=>openSearchResult(entry.path)}><span className="global-search-icon"><Icon name={entry.icon as IconName} size={18}/></span><span className="global-search-copy"><strong>{entry.label}</strong><small>{entry.description}</small></span><span className="global-search-enter">↵</span></button>):<p className="global-search-empty">No matching workspace pages. Search by a feature name or keyword.</p>}</div><footer className="global-search-footer"><span><kbd>↑</kbd><kbd>↓</kbd> Navigate</span><span><kbd>↵</kbd> Open</span><span><kbd>Esc</kbd> Close</span><span>Local search · No API call</span></footer></section></div>}
      {drawer && <div className="drawer-scrim" onClick={() => setDrawer(false)} />}
      <nav className={`sidebar${drawer ? ' open' : ''}`} aria-label="Main">
        <div className="brand desk">MonyGist</div><button type="button" className="nav-link drawer-search" onClick={()=>{setSearchOpen(true);setSearchQuery('');setSearchActive(0);setDrawer(false);}}><Icon name="search" size={18}/>Search workspace</button>
        <div className="nav-group">{(me ? primary : primary.filter((r) => r.path === '/' || r.path === '/providers' || r.path === '/developer-tools')).map(link)}</div>
        {me && <div className="nav-group bottom">
          <button className="nav-link more-toggle" aria-expanded={more} aria-controls="more-nav" onClick={() => setMore((m) => { const next = !m; try { localStorage.setItem('ui.more', next ? '1' : '0'); } catch { /* navigation still works if storage is blocked */ } return next; })}>
            <span className={`chev${more ? ' up' : ''}`}><Icon name="chevron" size={16} /></span>More
          </button>
          {more && <div id="more-nav">{secondary.map(link)}<button type="button" className="nav-link signout-link" disabled={signOutBusy} onClick={async () => { setSignOutBusy(true); try { await signOut(); setDrawer(false); } finally { setSignOutBusy(false); } }}>{signOutBusy ? 'Signing out…' : 'Sign out'}</button></div>}
        </div>}
      </nav>
      <main className="main" id="main"
        onTouchStart={(e) => { const t=e.touches[0]; pullStart.current={y:t.clientY,x:t.clientX,eligible:e.currentTarget.scrollTop<=2,tracking:false}; }}
        onTouchMove={(e) => { const t=pullStart.current; if(!t?.eligible || pullBusy.current)return; const p=e.touches[0]; const dy=p.clientY-t.y, dx=p.clientX-t.x; if(!t.tracking){ if(Math.abs(dx)>Math.abs(dy)*1.15 || dy<0){t.eligible=false;return;} if(dy>24 && dy>Math.abs(dx)*1.4)t.tracking=true; } if(t.tracking)setPull(Math.max(0,Math.min(190,dy))); }}
        onTouchEnd={() => { const shouldRefresh=!!pullStart.current?.tracking && pull>=150; setPull(0); pullStart.current=null; if(shouldRefresh&&!pullBusy.current){pullBusy.current=true; window.location.reload();} }}
        onTouchCancel={() => { setPull(0); pullStart.current=null; }}>
        {pull > 10 && <div className="ptr" style={{ height: pull / 2 }}>{pull >= 150 ? 'Release to refresh' : 'Pull to refresh'}</div>}
        <OfflineBanner />
        {update && <div className="notice" role="status">A new version of MonyGist is ready. <button className="btn" onClick={() => void applyUpdate(update)}>Update now</button></div>}
        {low && <div className="notice warn" role="alert">Device storage is almost full. <a href="#/storage">Review storage</a> and export projects you want to keep.</div>}
        <div key={route.path} className="route">{route.path === '/codelab' ? null : route.el}{!me && route.path === '/' && <PublicExplore onSignIn={() => { void signInWithGoogle(); }} />}</div>
        <div className={`codelab-session${route.path === '/codelab' ? ' visible' : ''}`} aria-hidden={route.path !== '/codelab'}><Codelab /></div>
      </main>
    </div>
  );
}

function About() {
  const dialog = useDialog();
  const [checking, setChecking] = useState(false);
  const check = async () => {
    setChecking(true);
    try {
      const id = await checkForUpdate();
      if (id) await applyUpdate(id);
      else await dialog.alert('You are already running the latest deployed version.', 'No update available');
    } catch (e) { await dialog.alert(e instanceof Error ? e.message : 'Could not check for updates.', 'Update check failed'); }
    finally { setChecking(false); }
  };
  return <section className="page"><h1>About</h1><div className="panel stack small">
    <p>MonyGist, version {__APP_VERSION__}. A text-first AI workspace for chat, writing, research and development.</p>
    <p className="muted">Build ID: <code>{__BUILD_ID__}</code></p>
    <button className="btn" disabled={checking} onClick={() => void check()}>{checking ? 'Checking deployment…' : 'Check for deployed updates'}</button>
  </div></section>;
}

function PublicExplore({ onSignIn }: { onSignIn: () => void }) {
  return <section className="public-explore" aria-label="Explore MonyGist features">
    <div className="public-explore-head"><p className="eyebrow">EXPLORE MONYGIST</p><h2>One workspace for research, code, files and websites.</h2><p>Explore the workspace without an account. Sign in to unlock saved projects, site tools, integrations and protected workspace features.</p></div>
    <div className="public-feature-grid">
      <article><h3>AI-assisted work</h3><p>Use configured providers for research, code analysis, troubleshooting and focused project tasks.</p></article>
      <article><h3>Deep research & sources</h3><p>Research current topics with relevant web results, structured explanations and consolidated citations.</p></article>
      <article><h3>Code & development</h3><p>Debug projects, understand code, plan edits and work through implementation steps.</p></article>
      <article><h3>File analysis</h3><p>Read supported documents and project files locally. Free accounts get 20 file analyses every five hours; Premium has unlimited analyses.</p></article>
      <article><h3>Website diagnosis</h3><p>Inspect site issues, review actionable recommendations and manage configured websites.</p></article>
      <article><h3>Publisher crawling & citations</h3><p>Opt in to content discovery so relevant articles can be surfaced and linked as research sources.</p></article>
      <article><h3>Developer workspace</h3><p>GitHub repository workspace, file tools and project-oriented workflows across mobile and desktop layouts.</p></article>
      <article><h3>Native app conveniences</h3><p>Android file picker and share flows, refresh gestures, offline awareness, device-safe storage and notification support where enabled.</p></article>
    </div><div className="public-explore-footer"><span>Available on web and Android · Mobile-first, desktop-ready</span><button className="btn" onClick={onSignIn}>Sign in to unlock features</button></div>
  </section>;
}

export function App(){ return <DialogProvider><AppInner /></DialogProvider>; }
