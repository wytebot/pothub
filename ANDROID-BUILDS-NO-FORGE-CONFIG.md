# Android App Builder: direct repository builds

The App Builder uses the GitHub connection already authorized in Codelab. Users select their repository and branch, configure APK/AAB output and optional app identity/version fields, and start a build. MonyGist installs or updates its Android workflow in the selected repository and dispatches it using the user's connected GitHub token.

There is no centralized Forge worker repository, worker branch, or dispatch-token environment-variable configuration. The build workflow, logs, and artifacts are in the user's selected GitHub repository Actions. Artifact downloads use the user's GitHub connection.

GitHub's `workflow` permission is needed to add or update the workflow file. If unavailable, MonyGist tells the user to reconnect GitHub and grant the permission. For release builds intended for Google Play, users must configure their own signing credentials in the repository; generated test signing does not replace their Play signing key.
