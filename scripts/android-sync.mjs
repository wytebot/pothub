// Run by `npm run android:sync` after `cap sync android`. Copies google-services.json and android-res/ into the
// generated Android project and adds the native GitHub OAuth callback intent filter. Safe to run again.
import fs from 'node:fs';
import path from 'node:path';

if (!fs.existsSync('android')) {
  console.error('No android/ folder yet. Run `npx cap add android` first, then `npm run android:sync`.');
  process.exit(1);
}

// 1. google-services.json (native Google sign-in)
if (!fs.existsSync('google-services.json')) {
  console.error('Missing google-services.json (download it from Firebase console > Project settings > Your apps > Android).');
  process.exit(1);
}
fs.mkdirSync('android/app', { recursive: true });
fs.copyFileSync('google-services.json', 'android/app/google-services.json');
console.log('Copied google-services.json -> android/app/google-services.json');

// 2. android-res/* (notification icon)
if (!fs.existsSync('android-res')) { console.error('Missing android-res/'); process.exit(1); }
fs.cpSync('android-res', 'android/app/src/main/res', { recursive: true });
console.log('Copied android-res -> android/app/src/main/res');

// 3. Native GitHub OAuth callback intent filter
const manifest = path.resolve('android/app/src/main/AndroidManifest.xml');
if (!fs.existsSync(manifest)) {
  console.error('Android platform not found. Run `npx cap add android` once, then `npm run android:sync`.');
  process.exit(1);
}
let xml = fs.readFileSync(manifest, 'utf8');
const scheme = 'app.pothubself.vercel';
const filter = `\n        <!-- Native GitHub OAuth return: code/state are exchanged server-side after app receives callback. -->\n        <intent-filter>\n            <action android:name="android.intent.action.VIEW" />\n            <category android:name="android.intent.category.DEFAULT" />\n            <category android:name="android.intent.category.BROWSABLE" />\n            <data android:scheme="${scheme}" android:host="oauth" android:path="/github" />\n        </intent-filter>`;
if (!xml.includes(`android:scheme="${scheme}" android:host="oauth" android:path="/github"`)) {
  if (!/<\/activity>/.test(xml)) throw new Error('Could not find Capacitor MainActivity in AndroidManifest.xml');
  xml = xml.replace('</activity>', `${filter}\n    </activity>`);
  fs.writeFileSync(manifest, xml);
  console.log('Added native GitHub OAuth callback intent filter.');
} else console.log('Native GitHub OAuth intent filter already present.');
