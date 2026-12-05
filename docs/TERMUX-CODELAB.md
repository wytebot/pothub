# Codelab Termux terminal

Codelab's Android terminal uses Termux's documented `RUN_COMMAND` service. Commands are executed by the installed Termux app on the device; MonyGist receives the command output and exit code through a one-shot Android `PendingIntent` callback.

## One-time Android setup

1. Install and open the official Termux app once. Use Termux 0.109 or newer for returned command results.
2. In Termux, create or edit `~/.termux/termux.properties` and set:

   ```properties
   allow-external-apps = true
   ```

3. Open Android Settings → Apps → MonyGist → Permissions → Additional permissions, then allow **Run commands in Termux environment**.
4. Reopen MonyGist and open Codelab → Sandbox. The three-dot menu contains common Termux setup and inspection commands.

If Android does not show the Termux permission, rebuild and reinstall the APK after running `npm run android:sync`. If Termux is missing, the permission is denied, or external commands are disabled, Codelab displays the Termux error instead of silently falling back to a cloud shell.

## Execution behavior

- Commands run through Termux's `bash -lc` in the user's Termux home directory.
- The current working directory is carried between commands. Shell variables and other process-local state are not; each command is a separate Termux execution.
- Package installs and files created in Termux remain in the user's Termux environment.
- The Termux API returns stdout, stderr and an exit code. Very large output may be truncated by Termux itself.
- The browser/PWA build cannot execute a device shell. This integration is available in the installed Android APK only.
- Commands are executed with the user's Termux permissions. Review destructive commands before sending them and do not paste secrets into shared logs or screenshots.

The integration follows Termux's official [RUN_COMMAND Intent documentation](https://github.com/termux/termux-app/wiki/RUN_COMMAND-Intent), including its permission and `allow-external-apps` requirements.
