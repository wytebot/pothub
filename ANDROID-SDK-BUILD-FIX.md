# Android SDK build failure fix

## Root cause
Build 47408422544 failed before Gradle started. The log shows `android-actions/setup-android@v3`
invoking `sdkmanager tools`, which fails because Google no longer publishes the legacy `tools`
SDK package.

## Changes
- Upgrade `android-actions/setup-android` to v4.
- Explicitly install `platform-tools`; command-line tools are provisioned by the setup action.
- Keep Android SDK license acceptance enabled while suppressing the very long license text.
- Update checkout, setup-node, setup-java, and upload-artifact actions to current major releases
  to avoid the Node.js 20 deprecation warnings shown in the failed run.
- Preserve the existing Capacitor project preparation, Gradle build, signing, and artifact collection.

## Verification
- Workflow text checked for the obsolete `setup-android@v3` and `sdkmanager tools` references.
- ZIP CRC/integrity and YAML syntax checked.
- A real GitHub Actions run is still required to verify the hosted runner, Gradle compilation,
  APK signing, and artifact upload. Those cannot be certified from a local ZIP inspection.
