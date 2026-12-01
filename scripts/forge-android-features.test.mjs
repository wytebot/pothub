import { test } from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { execFileSync } from 'node:child_process';
import { validateWebSource, parsePublicGithubUrl } from '../api/forge.js';
const root=path.resolve('.');
const script=(name)=>path.join(root,'scripts',name);

test('Forge URL validation rejects local/private and unsafe targets',()=>{
 assert.equal(validateWebSource('https://example.com'), 'https://example.com/');
 for(const url of ['http://example.com','https://localhost','https://127.0.0.1','https://192.168.1.1','https://172.18.0.2','https://169.254.2.1','https://[::1]','https://user:pass@example.com'])assert.equal(validateWebSource(url),null,url);
 assert.equal(parsePublicGithubUrl('https://github.com/owner/repo.git'),'owner/repo');
});

test('URL-only Capacitor wrapper generation creates local Vite routing source',()=>{
 const temp=fs.mkdtempSync(path.join(os.tmpdir(),'forge-url-test-'));try{
 const source=path.join(temp,'source');execFileSync(process.execPath,[script('forge-prepare-url.mjs')],{env:{...process.env,FORGE_SOURCE_DIR:source,FORGE_SOURCE_URL:'https://example.org/shop'}});
 const pkg=JSON.parse(fs.readFileSync(path.join(source,'package.json'),'utf8'));const config=JSON.parse(fs.readFileSync(path.join(source,'capacitor.config.json'),'utf8'));const js=fs.readFileSync(path.join(source,'src/main.js'),'utf8');
 assert.equal(pkg.scripts.build,'vite build');assert.ok(pkg.dependencies['@capacitor/app']);assert.equal(config.webDir,'dist');assert.equal(config.server,undefined);assert.match(js,/appUrlOpen/);assert.match(js,/getLaunchUrl/);assert.match(js,/example\.org/);
 }finally{fs.rmSync(temp,{recursive:true,force:true});}
});

test('Capacitor source App Links wiring generates intent, helper, and entry import',()=>{
 const temp=fs.mkdtempSync(path.join(os.tmpdir(),'forge-app-links-'));try{
 fs.mkdirSync(path.join(temp,'src'),{recursive:true});fs.mkdirSync(path.join(temp,'android/app/src/main'),{recursive:true});
 fs.writeFileSync(path.join(temp,'package.json'),JSON.stringify({name:'test-app',dependencies:{'@capacitor/core':'^6.0.0'}}));
 fs.writeFileSync(path.join(temp,'capacitor.config.json'),JSON.stringify({appId:'com.example.app',appName:'Test',webDir:'dist'}));
 fs.writeFileSync(path.join(temp,'src/main.tsx'),"import React from 'react';\ncreateRoot(document.getElementById('root')!).render(<App/>);\n");
 fs.writeFileSync(path.join(temp,'android/app/src/main/AndroidManifest.xml'),'<manifest xmlns:android="http://schemas.android.com/apk/res/android"><application><activity android:name=".MainActivity"></activity></application></manifest>');
 execFileSync(process.execPath,[script('forge-native-setup.mjs')],{env:{...process.env,FORGE_SOURCE_DIR:temp,FORGE_NATIVE_FEATURES:'camera,location,push',FORGE_APP_LINK_HOST:'links.example.com',FORGE_AUTO_LINKS:'1'}});
 const manifest=fs.readFileSync(path.join(temp,'android/app/src/main/AndroidManifest.xml'),'utf8');const entry=fs.readFileSync(path.join(temp,'src/main.tsx'),'utf8');const pkg=JSON.parse(fs.readFileSync(path.join(temp,'package.json'),'utf8'));const bridge=fs.readFileSync(path.join(temp,'src/monygist-native-capabilities.ts'),'utf8');
 assert.match(manifest,/android:autoVerify="true"/);assert.match(manifest,/android:host="links\.example\.com"/);assert.match(entry,/installMonygistAppLinks/);assert.ok(pkg.dependencies['@capacitor/app']);assert.match(bridge,/askCapabilityConsent/);assert.match(bridge,/captureCameraPhoto/);assert.match(bridge,/getCurrentLocation/);assert.match(bridge,/registerPushNotifications/);
 }finally{fs.rmSync(temp,{recursive:true,force:true});}
});
