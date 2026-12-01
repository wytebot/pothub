import fs from 'node:fs';
import path from 'node:path';
const manifest = path.resolve('android/app/src/main/AndroidManifest.xml');
if (!fs.existsSync(manifest)) {
  console.error('Android platform not found. Run `npx cap add android` once, then `npm run android:sync`.');
  process.exitCode = 1;
} else {
  let xml = fs.readFileSync(manifest, 'utf8');
  const scheme = 'app.pothubself.vercel';
  const filter = `\n        <!-- Native GitHub OAuth return: code/state are exchanged server-side after app receives callback. -->\n        <intent-filter>\n            <action android:name="android.intent.action.VIEW" />\n            <category android:name="android.intent.category.DEFAULT" />\n            <category android:name="android.intent.category.BROWSABLE" />\n            <data android:scheme="${scheme}" android:host="oauth" android:path="/github" />\n        </intent-filter>`;
  if (!xml.includes(`android:scheme="${scheme}" android:host="oauth" android:path="/github"`)) {
    const activityEnd = xml.match(/<\/activity>/);
    if (!activityEnd) throw new Error('Could not find Capacitor MainActivity in AndroidManifest.xml');
    xml = xml.replace('</activity>', `${filter}\n    </activity>`);
    fs.writeFileSync(manifest, xml);
    console.log('Added native GitHub OAuth callback intent filter.');
  } else console.log('Native GitHub OAuth intent filter already present.');
}
