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

// 4. Native Termux RUN_COMMAND bridge. The app sends commands to Termux and receives
// stdout/stderr/exit code through a one-shot PendingIntent callback. This is only
// enabled in the Android APK; web builds do not pretend to have a local shell.
const appGradle = path.resolve('android/app/build.gradle');
const appGradleKts = path.resolve('android/app/build.gradle.kts');
let appId = 'app.pothubself.vercel';
for (const gradlePath of [appGradle, appGradleKts]) {
  if (!fs.existsSync(gradlePath)) continue;
  const gradle = fs.readFileSync(gradlePath, 'utf8');
  const match = gradle.match(/applicationId\s*(?:=\s*)?["']([^"']+)["']/);
  if (match) appId = match[1];
  break;
}
const javaDir = path.resolve('android/app/src/main/java', ...appId.split('.'));
fs.mkdirSync(javaDir, { recursive: true });
const pluginJava = `package ${appId};

import android.app.PendingIntent;
import android.content.Intent;
import android.content.pm.PackageManager;
import android.os.Build;
import android.os.Bundle;
import android.os.Handler;
import android.os.Looper;
import com.getcapacitor.JSObject;
import com.getcapacitor.Plugin;
import com.getcapacitor.PluginCall;
import com.getcapacitor.PluginMethod;
import com.getcapacitor.annotation.CapacitorPlugin;
import java.util.concurrent.ConcurrentHashMap;
import java.util.concurrent.atomic.AtomicInteger;

@CapacitorPlugin(name = "TermuxBridge")
public class TermuxBridgePlugin extends Plugin {
    private static final String TERMUX_PERMISSION = "com.termux.permission.RUN_COMMAND";
    private static final AtomicInteger NEXT_ID = new AtomicInteger(1000);
    private static final ConcurrentHashMap<Integer, PluginCall> PENDING = new ConcurrentHashMap<>();

    @PluginMethod
    public void runCommand(PluginCall call) {
        String command = call.getString("command", "").trim();
        String workdir = call.getString("workingDirectory", "~/");
        if (command.isEmpty()) { call.reject("Enter a Termux command."); return; }
        if (command.length() > 12000) { call.reject("Command exceeds the 12,000 character safety limit."); return; }
        try {
            getContext().getPackageManager().getPackageInfo("com.termux", 0);
        } catch (PackageManager.NameNotFoundException missing) {
            call.reject("Termux is not installed. Install the official Termux app, open it once, then retry.");
            return;
        }
        if (getContext().checkSelfPermission(TERMUX_PERMISSION) != PackageManager.PERMISSION_GRANTED) {
            call.reject("Allow 'Run commands in Termux environment' for MonyGist in Android app permissions, then enable allow-external-apps=true in Termux's ~/.termux/termux.properties and retry.");
            return;
        }
        int id = NEXT_ID.incrementAndGet();
        Intent callback = new Intent(getContext(), TermuxBridgeResultReceiver.class);
        callback.setAction(getContext().getPackageName() + ".TERMUX_RESULT");
        callback.putExtra(TermuxBridgeResultReceiver.EXTRA_EXECUTION_ID, id);
        int flags = PendingIntent.FLAG_ONE_SHOT | (Build.VERSION.SDK_INT >= Build.VERSION_CODES.S ? PendingIntent.FLAG_MUTABLE : 0);
        PendingIntent resultIntent = PendingIntent.getBroadcast(getContext(), id, callback, flags);

        Intent intent = new Intent();
        intent.setClassName("com.termux", "com.termux.app.RunCommandService");
        intent.setAction("com.termux.RUN_COMMAND");
        intent.putExtra("com.termux.RUN_COMMAND_PATH", "/data/data/com.termux/files/usr/bin/bash");
        intent.putExtra("com.termux.RUN_COMMAND_ARGUMENTS", new String[]{"-lc", command});
        intent.putExtra("com.termux.RUN_COMMAND_WORKDIR", workdir.isEmpty() ? "~/" : workdir);
        intent.putExtra("com.termux.RUN_COMMAND_BACKGROUND", true);
        intent.putExtra("com.termux.RUN_COMMAND_COMMAND_LABEL", "MonyGist Codelab");
        intent.putExtra("com.termux.RUN_COMMAND_COMMAND_DESCRIPTION", "Command sent from the Codelab terminal");
        intent.putExtra("com.termux.RUN_COMMAND_PENDING_INTENT", resultIntent);
        PENDING.put(id, call);
        call.setKeepAlive(true);
        try {
            getContext().startService(intent);
        } catch (Exception error) {
            PENDING.remove(id);
            call.setKeepAlive(false);
            call.reject("Could not start Termux. Check Termux installation, RUN_COMMAND permission and allow-external-apps setting. " + error.getMessage());
        }
    }

    static void deliverResult(int id, Bundle result) {
        PluginCall call = PENDING.remove(id);
        if (call == null) return;
        new Handler(Looper.getMainLooper()).post(() -> {
            call.setKeepAlive(false);
            if (result == null) { call.reject("Termux returned no command result. Check that Termux is version 0.109 or newer."); return; }
            int internalError = result.getInt("err", -1);
            String internalMessage = result.getString("errmsg", "");
            if (internalError != -1) { call.reject(internalMessage.isEmpty() ? "Termux could not execute the command." : internalMessage); return; }
            JSObject output = new JSObject();
            output.put("stdout", result.getString("stdout", ""));
            output.put("stderr", result.getString("stderr", ""));
            output.put("exitCode", result.getInt("exitCode", -1));
            output.put("errorCode", internalError);
            output.put("errorMessage", internalMessage);
            call.resolve(output);
        });
    }
}
`;
const receiverJava = `package ${appId};

import android.content.BroadcastReceiver;
import android.content.Context;
import android.content.Intent;
import android.os.Bundle;

public class TermuxBridgeResultReceiver extends BroadcastReceiver {
    static final String EXTRA_EXECUTION_ID = "monygist_execution_id";
    @Override public void onReceive(Context context, Intent intent) {
        if (intent == null) return;
        int id = intent.getIntExtra(EXTRA_EXECUTION_ID, -1);
        Bundle result = intent.getBundleExtra("result");
        TermuxBridgePlugin.deliverResult(id, result);
    }
}
`;
fs.writeFileSync(path.join(javaDir, 'TermuxBridgePlugin.java'), pluginJava);
fs.writeFileSync(path.join(javaDir, 'TermuxBridgeResultReceiver.java'), receiverJava);

let manifestXml = fs.readFileSync(manifest, 'utf8');
if (!manifestXml.includes('android:name="com.termux.permission.RUN_COMMAND"')) {
  manifestXml = manifestXml.replace(/<manifest([^>]*)>/, '<manifest$1>\n    <uses-permission android:name="com.termux.permission.RUN_COMMAND" />');
}
if (!manifestXml.includes('<package android:name="com.termux"')) {
  if (/<queries\s*>/.test(manifestXml)) manifestXml = manifestXml.replace(/<queries\s*>/, '<queries>\n        <package android:name="com.termux" />');
  else manifestXml = manifestXml.replace(/<application\b/, '<queries>\n        <package android:name="com.termux" />\n    </queries>\n    <application');
}
if (!manifestXml.includes('android:name=".TermuxBridgeResultReceiver"')) {
  manifestXml = manifestXml.replace(/<application\b[^>]*>/, match => `${match}\n        <receiver android:name=".TermuxBridgeResultReceiver" android:enabled="true" android:exported="false" />`);
}
fs.writeFileSync(manifest, manifestXml);

const mainActivity = path.resolve('android/app/src/main/java', ...appId.split('.'), 'MainActivity.java');
if (fs.existsSync(mainActivity)) {
  let java = fs.readFileSync(mainActivity, 'utf8');
  if (!java.includes('TermuxBridgePlugin.class')) {
    if (!java.includes('import com.getcapacitor.BridgeActivity;')) java = java.replace(/package [^;]+;/, match => `${match}\n\nimport com.getcapacitor.BridgeActivity;`);
    java = java.replace(/(import com\.getcapacitor\.BridgeActivity;)/, `$1\nimport ${appId}.TermuxBridgePlugin;`);
    if (/public class MainActivity extends BridgeActivity\s*\{\s*\}/.test(java)) {
      java = java.replace(/public class MainActivity extends BridgeActivity\s*\{\s*\}/, 'public class MainActivity extends BridgeActivity {\n    @Override\n    public void onCreate(android.os.Bundle savedInstanceState) {\n        registerPlugin(TermuxBridgePlugin.class);\n        super.onCreate(savedInstanceState);\n    }\n}');
    } else if (/public class MainActivity extends BridgeActivity\s*\{/.test(java)) {
      if (/void onCreate\s*\(/.test(java)) {
        java = java.replace(/(void onCreate\s*\([^)]*\)\s*\{)/, '$1\n        registerPlugin(TermuxBridgePlugin.class);');
      } else {
        java = java.replace(/public class MainActivity extends BridgeActivity\s*\{/, 'public class MainActivity extends BridgeActivity {\n    @Override\n    public void onCreate(android.os.Bundle savedInstanceState) {\n        registerPlugin(TermuxBridgePlugin.class);\n        super.onCreate(savedInstanceState);\n    }');
      }
    } else {
      console.warn('Termux bridge Java files and manifest are installed, but MainActivity registration needs a manual merge.');
    }
    fs.writeFileSync(mainActivity, java);
  }
  console.log('Installed and registered the native Termux RUN_COMMAND bridge.');
} else {
  console.warn('Termux bridge Java files and manifest are installed; MainActivity.java was not found for plugin registration.');
}
