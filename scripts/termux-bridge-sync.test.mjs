import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { spawnSync } from 'node:child_process';
import { fileURLToPath } from 'node:url';

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const syncScript = path.join(root, 'scripts/android-sync.mjs');

function fixture(mainActivity) {
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'monygist-termux-sync-'));
  fs.mkdirSync(path.join(dir, 'android/app/src/main/java/app/pothubself/vercel'), { recursive: true });
  fs.mkdirSync(path.join(dir, 'android/app/src/main/res'), { recursive: true });
  fs.mkdirSync(path.join(dir, 'android-res/drawable'), { recursive: true });
  fs.writeFileSync(path.join(dir, 'google-services.json'), '{"project_info":{}}');
  fs.writeFileSync(path.join(dir, 'android/app/build.gradle'), "android { defaultConfig { applicationId 'app.pothubself.vercel' } }");
  fs.writeFileSync(path.join(dir, 'android/app/src/main/AndroidManifest.xml'), '<manifest xmlns:android="http://schemas.android.com/apk/res/android"><application><activity android:name=".MainActivity"></activity></application></manifest>');
  fs.writeFileSync(path.join(dir, 'android/app/src/main/java/app/pothubself/vercel/MainActivity.java'), mainActivity);
  return dir;
}

function run(dir) {
  const result = spawnSync(process.execPath, [syncScript], { cwd: dir, encoding: 'utf8' });
  assert.equal(result.status, 0, result.stderr || result.stdout);
  return result.stdout;
}

test('android sync installs the Termux bridge and remains idempotent', () => {
  const dir = fixture('package app.pothubself.vercel;\nimport com.getcapacitor.BridgeActivity;\npublic class MainActivity extends BridgeActivity {}\n');
  try {
    run(dir);
    run(dir);
    const manifest = fs.readFileSync(path.join(dir, 'android/app/src/main/AndroidManifest.xml'), 'utf8');
    const activity = fs.readFileSync(path.join(dir, 'android/app/src/main/java/app/pothubself/vercel/MainActivity.java'), 'utf8');
    const plugin = fs.readFileSync(path.join(dir, 'android/app/src/main/java/app/pothubself/vercel/TermuxBridgePlugin.java'), 'utf8');
    assert.match(manifest, /com\.termux\.permission\.RUN_COMMAND/);
    assert.match(manifest, /<package android:name="com\.termux"\s*\/>/);
    assert.match(manifest, /TermuxBridgeResultReceiver/);
    assert.equal((activity.match(/registerPlugin\(TermuxBridgePlugin\.class\)/g) || []).length, 1);
    assert.match(plugin, /com\.termux\.RUN_COMMAND_PENDING_INTENT/);
    assert.match(plugin, /com\.termux\.RUN_COMMAND_COMMAND_LABEL/);
  } finally { fs.rmSync(dir, { recursive: true, force: true }); }
});

test('android sync registers the plugin inside an existing MainActivity onCreate', () => {
  const dir = fixture('package app.pothubself.vercel;\nimport com.getcapacitor.BridgeActivity;\npublic class MainActivity extends BridgeActivity {\n  @Override public void onCreate(android.os.Bundle state) { super.onCreate(state); }\n}\n');
  try {
    run(dir);
    const activity = fs.readFileSync(path.join(dir, 'android/app/src/main/java/app/pothubself/vercel/MainActivity.java'), 'utf8');
    assert.equal((activity.match(/void onCreate\s*\(/g) || []).length, 1);
    assert.equal((activity.match(/registerPlugin\(TermuxBridgePlugin\.class\)/g) || []).length, 1);
    assert.ok(activity.indexOf('registerPlugin(TermuxBridgePlugin.class)') < activity.indexOf('super.onCreate(state)'));
  } finally { fs.rmSync(dir, { recursive: true, force: true }); }
});
