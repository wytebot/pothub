# Developer Tools 0.16.35 follow-up

Fixed the broken internal Developer Tools route state and made Android signing helper discoverable as a featured Android Keystore Generator. Static information fallback page removed.

**Important:** this generator currently produces PEM key and certificate output plus OpenSSL/keytool commands to create PKCS12/JKS. It does not itself create a binary `.jks` or `.p12` file. Private material is generated locally and excluded from history.
