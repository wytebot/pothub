# MonyGist 0.16.35

- Removed the static public-information splash page from the HTML root. The React app now owns the root view immediately.
- Fixed Developer Tools route parsing: internal hash routes were stored without `#` but matched against patterns including `#`, so tool detail and history screens never resolved.
- Added a featured, direct-opening Android Keystore Generator card.
- Renamed the existing Android signing-material helper to make it searchable and discoverable. It generates PEM key/certificate material locally and provides PKCS12/JKS conversion commands; it does not create binary keystore files itself.
- Sensitive signing material remains excluded from IndexedDB history.
