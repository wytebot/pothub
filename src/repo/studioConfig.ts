// App Builder Studio: everything the Studio page can configure, the catalogue behind it, and the single JSON
// document (`studio_config`) that is sent to the GitHub Actions build. Pure functions only, so it is easy to test.

export type PermissionKey = 'notifications' | 'location' | 'camera' | 'microphone' | 'contacts' | 'vibrate' | 'bluetooth' | 'nearby_wifi' | 'audio_settings' | 'biometric_hardware' | 'calendar' | 'phone_state' | 'storage_media' | 'body_sensors' | 'wake_lock' | 'internet' | 'network_state' | 'nfc';
export const PERMISSION_KEYS: PermissionKey[] = ['notifications', 'location', 'camera', 'microphone', 'contacts', 'vibrate', 'bluetooth', 'nearby_wifi', 'audio_settings', 'biometric_hardware', 'calendar', 'phone_state', 'storage_media', 'body_sensors', 'wake_lock', 'internet', 'network_state', 'nfc'];
export const PERMISSIONS: { key: PermissionKey; label: string; detail: string }[] = [
  { key: 'notifications', label: 'Notifications', detail: 'Allow the app to post Android notifications from supported native calls' },
  { key: 'location', label: 'Location', detail: 'Use Android location permission for the site' },
  { key: 'camera', label: 'Camera', detail: 'Site can use the camera (declared as optional so Play still lists the app on every phone)' },
  { key: 'microphone', label: 'Microphone', detail: 'Allow the site to request the microphone' },
  { key: 'contacts', label: 'Contacts access', detail: 'Declare READ_CONTACTS for apps that read the address book. Prefer the Android contact picker when selecting one contact; it avoids broad address-book access.' },
  { key: 'vibrate', label: 'Vibration', detail: 'Allow vibration from supported web APIs' },
  { key: 'bluetooth', label: 'Bluetooth', detail: 'Connect to nearby Bluetooth devices when the app genuinely needs it (Android 12+ runtime prompts are handled by the native plugin)' },
  { key: 'nearby_wifi', label: 'Nearby Wi-Fi devices', detail: 'Discover/connect to nearby Wi-Fi devices when supported by your implementation' },
  { key: 'audio_settings', label: 'Audio settings', detail: 'Change audio routing/settings only for apps that provide audio tools' },
  { key: 'biometric_hardware', label: 'Biometric hardware', detail: 'Declare biometric hardware support for a real biometric feature' },
  { key: 'calendar', label: 'Calendar access', detail: 'Read/write calendar events; use Android calendar intents when possible' },
  { key: 'phone_state', label: 'Phone state', detail: 'Read phone state only for legitimate telephony features' },
  { key: 'storage_media', label: 'Photos and videos', detail: 'Use Android photo picker or media permissions for shared media' },
  { key: 'body_sensors', label: 'Body sensors', detail: 'Access supported health/fitness sensors when genuinely required' },
  { key: 'wake_lock', label: 'Keep screen awake', detail: 'Keep CPU awake during a foreground task; requires a real use case' },
  { key: 'internet', label: 'Internet access', detail: 'Allow network requests (normally already present in Capacitor apps)' },
  { key: 'network_state', label: 'Network state', detail: 'Read connectivity state (normally added by network plugin)' },
  { key: 'nfc', label: 'NFC / contactless hardware', detail: 'Declare NFC hardware access for apps that read NFC tags or support contactless workflows; implement the NFC feature in app code.' },
];

/** Plugin ids -> npm packages. `official` plugins follow the Capacitor major version of the project. */
export const PLUGINS: Record<string, { pkg: string; label: string; official: boolean }> = {
  camera: { pkg: '@capacitor/camera', label: 'Camera/photo picker', official: true },
  geolocation: { pkg: '@capacitor/geolocation', label: 'Geolocation', official: true },
  localNotifications: { pkg: '@capacitor/local-notifications', label: 'Local notifications', official: true },
  firebaseAuth: { pkg: '@capacitor-firebase/authentication', label: 'Firebase sign-in (provider setup required)', official: true },
  pushNotifications: { pkg: '@capacitor/push-notifications', label: 'Remote push registration (FCM setup required)', official: true },
  biometric: { pkg: '@aparajita/capacitor-biometric-auth', label: 'Biometric authentication', official: false },
  secureStorage: { pkg: '@aparajita/capacitor-secure-storage', label: 'Encrypted Android Keystore storage', official: false },
  clipboard: { pkg: '@capacitor/clipboard', label: 'Clipboard', official: true },
  device: { pkg: '@capacitor/device', label: 'Device and battery info', official: true },
  filesystem: { pkg: '@capacitor/filesystem', label: 'Filesystem and downloads (app-private Documents by default)', official: true },
  haptics: { pkg: '@capacitor/haptics', label: 'Haptics', official: true },
  network: { pkg: '@capacitor/network', label: 'Network status/events', official: true },
  share: { pkg: '@capacitor/share', label: 'Share out', official: true },
  app: { pkg: '@capacitor/app', label: 'App links, back button and lifecycle', official: true },
  browser: { pkg: '@capacitor/browser', label: 'Open browser', official: true },
  statusBar: { pkg: '@capacitor/status-bar', label: 'Status bar', official: true },
  screenOrientation: { pkg: '@capacitor/screen-orientation', label: 'Screen orientation', official: true },
  preferences: { pkg: '@capacitor/preferences', label: 'Preferences storage', official: true },
  keyboard: { pkg: '@capacitor/keyboard', label: 'Keyboard control', official: true },
  dialog: { pkg: '@capacitor/dialog', label: 'Action sheets and alerts', official: true },
  actionSheet: { pkg: '@capacitor/action-sheet', label: 'Native action sheet', official: true },
  localFilesystem: { pkg: '@capacitor/filesystem', label: 'Local files and media', official: true },
};
/** The "Capacitor source-build bridge" list, in the order the Studio shows it. */
export const BRIDGE_ORDER = ['camera', 'geolocation', 'localNotifications', 'firebaseAuth', 'pushNotifications', 'biometric', 'secureStorage', 'clipboard', 'device', 'filesystem', 'haptics', 'network', 'share', 'app', 'browser', 'statusBar', 'screenOrientation', 'preferences', 'keyboard', 'dialog', 'actionSheet'];

export type Feature = { id: string; title: string; desc: string; plugins: string[]; manifest: string[]; autowire?: string; shareTarget?: boolean; googleServices?: boolean };
export const FEATURES: Feature[] = [
  { id: 'biometric', title: 'Biometric unlock', desc: 'Fingerprint / face / device PIN gate for private areas (adds USE_BIOMETRIC). Local unlock only.', plugins: ['biometric'], manifest: ['android.permission.USE_BIOMETRIC'] },
  { id: 'shareTarget', title: 'Incoming Share Target', desc: 'Receive shared text, links and supported files from Android apps (standalone/Capacitor)', plugins: ['app'], manifest: [], shareTarget: true },
  { id: 'localReminders', title: 'Local reminders', desc: 'Adds POST_NOTIFICATIONS and scheduled reminders through the Local Notifications plugin; your site’s standard Notification API is routed to it automatically.', plugins: ['localNotifications'], manifest: ['android.permission.POST_NOTIFICATIONS'], autowire: 'notifications' },
  { id: 'firebaseSignIn', title: 'Native Firebase sign-in', desc: 'Capacitor source builds only. Google needs Firebase Android configuration (google-services.json); Apple provider support depends on provider/plugin setup.', plugins: ['firebaseAuth'], manifest: [], googleServices: true },
  { id: 'remotePush', title: 'Remote push notifications', desc: 'Capacitor source builds only. Requires matching google-services.json, Firebase Messaging, and server-side token delivery.', plugins: ['pushNotifications'], manifest: ['android.permission.POST_NOTIFICATIONS'], googleServices: true },
  { id: 'pullToRefresh', title: 'Pull to refresh', desc: 'Capacitor source builds only. Adds a pull-down gesture that reloads the current page; your site can override it by calling window.PothubNative.enable({ onRefresh }).', plugins: [], manifest: [], autowire: 'pullToRefresh' },
  { id: 'edgeSwipeBack', title: 'Edge swipe to go back', desc: 'Capacitor source builds only. Swiping in from the screen edge goes back through your site history. Your site can customise it with window.PothubNative.enable({ onBack }).', plugins: [], manifest: [], autowire: 'edgeSwipeBack' },
  { id: 'shareSheet', title: 'Native Share Sheet', desc: 'Your site’s navigator.share() opens Android’s share sheet (text, links and files). No site code needed.', plugins: ['share'], manifest: [], autowire: 'share' },
  { id: 'fileAccess', title: 'Native File Access', desc: 'Adds the filesystem plugin. Needs a call from your site code; downloads are covered by Native Downloads.', plugins: ['filesystem'], manifest: [] },
  { id: 'downloads', title: 'Native Downloads', desc: 'Download links (<a download>, blob and data links) save the file and open Android’s save/share sheet. No site code needed.', plugins: ['filesystem', 'share'], manifest: [], autowire: 'downloads' },
  { id: 'networkEvents', title: 'Network Status Events', desc: 'navigator.onLine and the online/offline events follow Android’s validated connection.', plugins: ['network'], manifest: ['android.permission.ACCESS_NETWORK_STATE'], autowire: 'network' },
  { id: 'deviceInfo', title: 'Device Information', desc: 'Adds the device plugin; model, OS and battery details are available through window.Capacitor.Plugins.Device.', plugins: ['device'], manifest: [] },
  { id: 'haptics', title: 'Haptic Feedback', desc: 'navigator.vibrate() produces Android haptic feedback. Richer effects use the Haptics plugin.', plugins: ['haptics'], manifest: ['android.permission.VIBRATE'], autowire: 'vibrate' },
  { id: 'deepLinks', title: 'Deep Link Handling', desc: 'Links to your site’s address open the matching page inside the app.', plugins: ['app'], manifest: [], autowire: 'deepLinks' },
  { id: 'scheduledNotifications', title: 'Scheduled Local Notifications', desc: 'Your site’s standard Notification API posts Android notifications (permission is requested by Notification.requestPermission()).', plugins: ['localNotifications'], manifest: ['android.permission.POST_NOTIFICATIONS'], autowire: 'notifications' },
  { id: 'nativeCamera', title: 'Native camera and gallery', desc: 'Camera capture and system photo picker with runtime permission handling.', plugins: ['camera'], manifest: ['android.permission.CAMERA'] },
  { id: 'nativeLocation', title: 'Precise and approximate location', desc: 'Foreground GPS/location access through Capacitor Geolocation.', plugins: ['geolocation'], manifest: ['android.permission.ACCESS_COARSE_LOCATION','android.permission.ACCESS_FINE_LOCATION'] },
  { id: 'secureStorage', title: 'Encrypted secure storage', desc: 'Store small secrets using Android Keystore-backed secure storage through the Capacitor secure-storage plugin.', plugins: ['secureStorage'], manifest: [] },
  { id: 'nativeClipboard', title: 'Native clipboard', desc: 'Read and write clipboard data through the native bridge.', plugins: ['clipboard'], manifest: [] },
  { id: 'nativeBrowser', title: 'In-app browser / OAuth', desc: 'Open secure browser tabs and return to the app through deep links.', plugins: ['browser','app'], manifest: [] },
  { id: 'nativeKeyboard', title: 'Native keyboard controls', desc: 'Keyboard resize, visibility and accessory controls.', plugins: ['keyboard'], manifest: [] },
  { id: 'nativeDialogs', title: 'Native dialogs and action sheets', desc: 'Android-native alert, confirm, prompt and action sheet UI.', plugins: ['dialog','actionSheet'], manifest: [] },
  { id: 'screenOrientation', title: 'Native screen orientation', desc: 'Lock portrait/landscape when a screen needs it.', plugins: ['screenOrientation'], manifest: [] },
];

export type LinkMode = 'internal' | 'external' | 'other';
export type LinkRule = { pattern: string; mode: LinkMode };
export const LINK_PRESETS: { label: string; rules: LinkRule[] }[] = [
  { label: 'Phone calls', rules: [{ pattern: 'tel:', mode: 'other' }] },
  { label: 'Email', rules: [{ pattern: 'mailto:', mode: 'other' }] },
  { label: 'Text messages', rules: [{ pattern: 'sms:', mode: 'other' }] },
  { label: 'WhatsApp', rules: [{ pattern: 'whatsapp:', mode: 'other' }, { pattern: 'wa.me', mode: 'other' }] },
  { label: 'Google Maps', rules: [{ pattern: 'maps.google.com', mode: 'other' }, { pattern: 'geo:', mode: 'other' }] },
];
export const LINK_MODES: { id: LinkMode; title: string; desc: string }[] = [
  { id: 'internal', title: 'Internal', desc: 'Stays inside the app. Your own domains and custom domains: the app also opens when someone taps a link to them.' },
  { id: 'external', title: 'External', desc: 'Opens in the phone’s browser, so the user leaves the app.' },
  { id: 'other', title: 'Other', desc: 'Handed to Android, which opens the right app: tel:, mailto:, sms:, WhatsApp, Maps, UPI…' },
];

export type SignInMode = 'none' | 'custom_tab' | 'firebase';
export const SIGN_IN_MODES: { id: SignInMode; label: string }[] = [
  { id: 'none', label: 'No native auth handoff' },
  { id: 'custom_tab', label: 'Browser (Custom Tab) handoff back to the app' },
  { id: 'firebase', label: 'Native Firebase sign-in' },
];
export const ENGINES = [
  { id: 'capacitor', title: 'Capacitor / native app (recommended)', desc: 'Buildable source repositories use Capacitor + Android Gradle and bundled native plugins.' },
  { id: 'twa', title: 'Trusted Web Activity', desc: 'Use the Chrome-rendered site shell. Requires assetlinks.json for a fullscreen experience; native Capacitor plugins are not bundled into this mode.' },
] as const;
export const DISPLAYS = [
  { id: 'standard', title: 'Standard', desc: 'Status and navigation bars stay visible' },
  { id: 'fullscreen', title: 'Fullscreen', desc: 'Hides the status and navigation bars; swipe from an edge to peek at them' },
  { id: 'sticky', title: 'Sticky fullscreen', desc: 'Bars stay hidden and re-hide on their own after a peek (games, readers, video)' },
] as const;
export const ORIENTATIONS = [['default', 'Any (follow the phone)'], ['portrait', 'Portrait'], ['landscape', 'Landscape']] as const;
export const MIN_SDKS = [[22, 'Android 5.1 (API 22)'], [23, 'Android 6.0 (API 23)'], [24, 'Android 7.0 (API 24)'], [26, 'Android 8.0 (API 26)'], [28, 'Android 9 (API 28)'], [29, 'Android 10 (API 29)'], [30, 'Android 11 (API 30)'], [31, 'Android 12 (API 31)'], [33, 'Android 13 (API 33)']] as const;
export const OUTPUTS = [['apk', 'APK only · Capacitor Android']] as const;

export type Shortcut = { name: string; path: string };
export type StudioDraft = {
  sourceUrl: string; ref: string; lastRepo: string; output: string; buildType: string; quality: string[];
  appName: string; packageName: string; versionName: string; versionCode: string; minVersionCode: string; launcherName: string;
  permissions: PermissionKey[]; features: string[]; plugins: string[];
  apiBaseUrl: string; apiPrefixes: string; signInMode: SignInMode; returnScheme: string; fallbackUrl: string; ackCompat: boolean;
  integration: string; integrationNotes: string; linkRules: LinkRule[];
  engine: 'capacitor' | 'twa'; display: 'standard' | 'fullscreen' | 'sticky'; predictiveBack: boolean; sha256: string;
  themeColor: string; backgroundColor: string; splashImageUrl: string; deviceTarget: 'phone' | 'tablet' | 'tv' | 'automotive' | 'wear'; startUrl: string; orientation: 'default' | 'portrait' | 'landscape'; minSdk: number; trustedDomains: string; shortcuts: Shortcut[];
  lastBuild: { sha: string; cfg: string; at: number } | null;
};
export const DEFAULT_DRAFT: StudioDraft = {
  sourceUrl: '', ref: '', lastRepo: '', output: 'apk', buildType: 'release', quality: [],
  appName: '', packageName: '', versionName: '', versionCode: '', minVersionCode: '', launcherName: '',
  permissions: [], features: [], plugins: [],
  apiBaseUrl: '', apiPrefixes: '/api', signInMode: 'none', returnScheme: '', fallbackUrl: '', ackCompat: false,
  integration: 'rest_api', integrationNotes: '', linkRules: [],
  engine: 'capacitor', display: 'standard', predictiveBack: false, sha256: '',
  themeColor: '', backgroundColor: '', splashImageUrl: '', deviceTarget: 'phone', startUrl: '/', orientation: 'default', minSdk: 24, trustedDomains: '', shortcuts: [],
  lastBuild: null,
};

export type StudioConfig = {
  v: 1; permissions: PermissionKey[]; features: string[]; plugins: { id: string; pkg: string; official: boolean }[];
  api: { baseUrl: string; prefixes: string[] }; signIn: { mode: SignInMode; scheme: string }; fallbackUrl: string;
  links: LinkRule[]; engine: string; display: string; predictiveBack: boolean; sha256: string;
  theme: string; background: string; splash: { imageUrl: string }; deviceTarget: string; startUrl: string; orientation: string; minSdk: number; trusted: string[]; shortcuts: Shortcut[];
  launcherName: string; minVersionCode: string; site: string; autowire: string[]; shareTarget: boolean; googleServices: boolean; manifest: string[];
};

export const HEX = /^#[0-9a-fA-F]{6}$/;
export const schemeFromPackage = (pkg: string) => (pkg || 'app').toLowerCase().replace(/[^a-z0-9.+-]/g, '').replace(/^[^a-z]+/, '') || 'app';
const hostOf = (u: string) => { try { return new URL(u).hostname.toLowerCase(); } catch { return ''; } };
export const splitLines = (t: string) => t.split(/[\n,]+/).map((x) => x.trim()).filter(Boolean);

/** Free-host aware package suggestion, e.g. wytebot.github.io -> app.wytebot.github */
export function packageFromHost(host: string): string {
  const h = host.replace(/^www\./, '').toLowerCase();
  const platforms = ['github.io', 'vercel.app', 'netlify.app', 'pages.dev', 'web.app', 'firebaseapp.com', 'onrender.com', 'herokuapp.com', 'fly.dev', 'railway.app', 'surge.sh', 'workers.dev'];
  const clean = (x: string) => x.toLowerCase().replace(/[^a-z0-9]/g, '');
  const p = platforms.find((x) => h.endsWith('.' + x));
  const parts = p ? ['app', clean(h.slice(0, -(p.length + 1)).split('.').join('')), clean(p.split('.')[0])] : h.split('.').reverse().map(clean);
  return parts.filter(Boolean).map((x) => (/^[a-z]/.test(x) ? x : `a${x}`)).join('.');
}

export function buildStudioConfig(d: StudioDraft): StudioConfig {
  const feats = FEATURES.filter((f) => d.features.includes(f.id));
  const plugins = new Set<string>(d.plugins.filter((p) => PLUGINS[p]));
  feats.forEach((f) => f.plugins.forEach((p) => plugins.add(p)));
  if (d.signInMode === 'custom_tab') { plugins.add('browser'); plugins.add('app'); }
  if (d.signInMode === 'firebase') plugins.add('firebaseAuth');
  const manifest = [...new Set(feats.flatMap((f) => f.manifest))];
  const site = hostOf(d.sourceUrl) || hostOf(d.fallbackUrl);
  const trusted = [...new Set([site, hostOf(d.fallbackUrl), ...splitLines(d.trustedDomains).map(hostOf)].filter(Boolean))];
  return {
    v: 1, permissions: PERMISSION_KEYS.filter((k) => d.permissions.includes(k)), features: feats.map((f) => f.id), plugins: BRIDGE_ORDER.filter((p) => plugins.has(p)).map((id) => ({ id, pkg: PLUGINS[id].pkg, official: PLUGINS[id].official })),
    api: { baseUrl: d.apiBaseUrl.trim().replace(/\/$/, ''), prefixes: splitLines(d.apiPrefixes) }, signIn: { mode: d.signInMode, scheme: (d.returnScheme.trim() || schemeFromPackage(d.packageName)).toLowerCase() }, fallbackUrl: d.fallbackUrl.trim(),
    links: d.linkRules.filter((r) => r.pattern.trim()).slice(0, 30).map((r) => ({ pattern: r.pattern.trim(), mode: r.mode })), engine: 'capacitor', display: d.display, predictiveBack: d.predictiveBack, sha256: d.sha256.trim().toUpperCase(),
    theme: d.themeColor.trim(), background: d.backgroundColor.trim(), splash: { imageUrl: d.splashImageUrl.trim() }, deviceTarget: d.deviceTarget, startUrl: d.startUrl.trim() || '/', orientation: d.orientation, minSdk: d.minSdk, trusted, shortcuts: d.shortcuts.filter((s) => s.name.trim() && s.path.trim()).slice(0, 4).map((s) => ({ name: s.name.trim().slice(0, 25), path: s.path.trim() })),
    launcherName: d.launcherName.trim().slice(0, 30), minVersionCode: d.minVersionCode.trim(), site, autowire: [...new Set(feats.map((f) => f.autowire).filter(Boolean) as string[])], shareTarget: feats.some((f) => f.shareTarget), googleServices: feats.some((f) => f.googleServices) || d.signInMode === 'firebase', manifest,
  };
}
/** Stable fingerprint of everything that changes the built app, used for the "build settings current" chip. */
export function configFingerprint(d: StudioDraft): string {
  const s = JSON.stringify([buildStudioConfig(d), d.appName, d.packageName, d.versionName, d.versionCode, d.output, d.buildType]);
  let h = 5381; for (let i = 0; i < s.length; i++) h = ((h << 5) + h + s.charCodeAt(i)) | 0;
  return (h >>> 0).toString(36);
}

export function validateStudio(d: StudioDraft): string {
  if (d.themeColor && !HEX.test(d.themeColor)) return 'Theme color must look like #0d1117.';
  if (d.backgroundColor && !HEX.test(d.backgroundColor)) return 'Background (splash) color must look like #0d0d0d.';
  if (d.splashImageUrl.trim() && !/^https:\/\//i.test(d.splashImageUrl.trim())) return 'Splash image must use a public HTTPS URL.';
  if (d.apiBaseUrl.trim() && !/^https:\/\/[^\s/]+/i.test(d.apiBaseUrl.trim())) return 'API base URL must start with https://.';
  if (d.fallbackUrl.trim() && !/^https:\/\/[^\s/]+/i.test(d.fallbackUrl.trim())) return 'Web fallback URL must start with https://.';
  if (d.returnScheme.trim() && !/^[a-z][a-z0-9+.-]*$/i.test(d.returnScheme.trim())) return 'Return URL scheme may only contain letters, digits, +, - and . and must start with a letter.';
  if (d.startUrl.trim() && !/^\/|^https:\/\//.test(d.startUrl.trim())) return 'Start URL must be a path like / or a full https:// address.';
  for (const t of splitLines(d.trustedDomains)) if (!/^https:\/\/[^\s/]+/i.test(t)) return `Trusted domain “${t}” must start with https://.`;
  for (const r of d.linkRules) if (r.pattern.trim() && /\s/.test(r.pattern.trim())) return `Link rule “${r.pattern}” cannot contain spaces.`;
  for (const s of d.shortcuts) if ((s.name || s.path) && (!s.name.trim() || !s.path.trim().startsWith('/'))) return 'Each app shortcut needs a name and a path starting with /.';
  if (d.sha256.trim() && !/^([0-9A-F]{2}:){31}[0-9A-F]{2}$/i.test(d.sha256.trim())) return 'Google Play app-signing SHA-256 must be 32 hex pairs separated by colons.';
  return '';
}

// ---- compatibility analyzer (browser port of .github/wybuild/compat-analyzer.mjs) ----
export type Finding = { id: string; level: 'blocking' | 'warning'; file: string; line: number; message: string };
export type CompatReport = { status: 'red' | 'amber' | 'green'; blocking: number; warnings: number; files: number; findings: Finding[] };
const RULES: [string, RegExp, 'blocking' | 'warning', string][] = [
  ['same-origin-api', /(?:fetch|axios\.(?:get|post|put|delete|patch))\s*\(\s*[`'"]\/api\/|href\s*=\s*[`'"]\/api\//, 'blocking', 'Same-origin /api request needs an API base URL or a native-compatible backend.'],
  ['relative-fetch', /fetch\s*\(\s*[`'"]\/(?!\/)/, 'warning', 'Relative fetch URL may resolve to the bundled localhost origin.'],
  ['relative-xhr', /\.open\s*\(\s*[`'"](?:GET|POST|PUT|PATCH|DELETE)[`'"]\s*,\s*[`'"]\/(?!\/)/i, 'warning', 'Relative XMLHttpRequest URL may target localhost.'],
  ['websocket-relative', /new\s+WebSocket\s*\(\s*[`'"]\//, 'warning', 'WebSocket URL should be an explicit wss:// backend URL.'],
  ['eventsource-relative', /new\s+EventSource\s*\(\s*[`'"]\//, 'warning', 'EventSource URL may target localhost.'],
  ['form-relative', /<form[^>]+action\s*=\s*["']\//i, 'warning', 'Form action is relative and may navigate within the bundled app.'],
  ['cookie-session', /document\.cookie|credentials\s*:\s*["']include|express-session|next-auth|Set-Cookie/i, 'warning', 'Cookie/session auth may not work cross-origin in a native WebView.'],
  ['oauth-popup', /signInWithPopup|signInWithRedirect|accounts\.google\.com|window\.open\s*\(/, 'blocking', 'Popup/embedded OAuth is fragile in WebViews; use Custom Tab/native handoff.'],
  ['origin-redirect', /window\.location\.origin[^\n]{0,120}(?:redirect|callback|oauth)|(?:redirect|callback|oauth)[^\n]{0,120}window\.location\.origin/i, 'warning', 'Redirect URI is based on localhost in a bundled app.'],
  ['browser-router', /BrowserRouter|createBrowserRouter/, 'warning', 'BrowserRouter deep paths may fail on refresh/deep links without native route handling.'],
  ['service-worker', /serviceWorker\.register|navigator\.serviceWorker/, 'warning', 'Service-worker offline caching does not provide backend availability in a native bundle.'],
  ['third-party-cookies', /third.party.cookie|SameSite\s*=\s*None/i, 'warning', 'Third-party cookie assumptions are unreliable on Android WebView.'],
  ['remote-fonts-cdn', /fonts\.googleapis\.com|fonts\.gstatic\.com|<script[^>]+src=["']https?:\/\//i, 'warning', 'Remote fonts/CDN scripts may fail offline; bundle critical assets locally.'],
  ['root-navigation', /window\.location\.href\s*=\s*[`'"]\//, 'warning', 'Root-relative navigation can leave the SPA or target the local bundle.'],
  ['next-server-features', /(?:pages|app)\/api\/|getServerSideProps|middleware\.ts|next-auth/i, 'blocking', 'Next.js server routes/SSR/middleware are not included in a static export.'],
];
export const isAnalyzable = (p: string) => /\.(?:[cm]?[jt]sx?|html|vue|svelte)$/i.test(p) && !/(?:^|\/)(?:node_modules|dist|build|\.next|\.github|android|ios|public\/assets|coverage)\//.test(p) && !/\.(?:test|spec)\./.test(p) && !/\.min\./.test(p);
export function analyzeCompat(files: { path: string; content: string }[], opts: { apiBaseUrl?: string; signInMode?: SignInMode } = {}): CompatReport {
  const findings: Finding[] = [];
  for (const f of files) {
    if (/(?:^|\/)(?:pages|app)\/api\//i.test(f.path) || /(?:^|\/)middleware\.(?:ts|js|mjs)$/i.test(f.path)) findings.push({ id: 'next-server-features', level: 'blocking', file: f.path, line: 1, message: 'Next.js API routes or middleware are server-side and are not included in a static export.' });
    const lines = f.content.split(/\r?\n/);
    for (const [id, re, level, message] of RULES) {
      if (id === 'same-origin-api' && opts.apiBaseUrl) continue; // the API origin is configured, requests are rewritten to it
      if (id === 'oauth-popup' && opts.signInMode && opts.signInMode !== 'none') { /* handled by the chosen handoff, keep as warning */ }
      for (let i = 0; i < lines.length; i++) if (re.test(lines[i])) findings.push({ id, level: id === 'oauth-popup' && opts.signInMode && opts.signInMode !== 'none' ? 'warning' : level, file: f.path, line: i + 1, message });
    }
  }
  if (!files.length) findings.push({ id: 'analyzer-no-files', level: 'warning', file: '<repository>', line: 1, message: 'No source files were found to analyze; the result is inconclusive and is not reported as green.' });
  const unique = [...new Map(findings.map((x) => [`${x.id}:${x.file}:${x.line}`, x])).values()];
  const blocking = unique.filter((x) => x.level === 'blocking').length;
  const warnings = unique.length - blocking;
  return { status: blocking ? 'red' : unique.length ? 'amber' : 'green', blocking, warnings, files: files.length, findings: unique.sort((a, b) => (a.level === b.level ? 0 : a.level === 'blocking' ? -1 : 1)) };
}

// ---- project kind -> feature compatibility ----
export type ProjectKind = 'capacitor' | 'web-build' | 'flutter' | 'react-native' | 'android' | 'unknown';
export function projectKind(paths: string[], pkgJson: string | null): ProjectKind {
  if (paths.includes('pubspec.yaml')) return 'flutter';
  if (pkgJson) { try { const p = JSON.parse(pkgJson); const deps = { ...(p.dependencies || {}), ...(p.devDependencies || {}) }; if (deps['react-native']) return 'react-native'; if (deps['@capacitor/core'] || paths.some((x) => /^capacitor\.config\./.test(x))) return 'capacitor'; if (p.scripts?.build) return 'web-build'; } catch { /* fall through */ } }
  if (paths.includes('gradlew') || paths.includes('android/gradlew')) return 'android';
  return 'unknown';
}
export const supportsNativePlugins = (k: ProjectKind) => k === 'capacitor' || k === 'web-build';
