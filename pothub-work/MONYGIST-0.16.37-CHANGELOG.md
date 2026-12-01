# MonyGist 0.16.37

- Codelab commits upload staged files in batches of up to 20 (instead of 4), with progress messaging.
- Developer Tools results now have format selection and download support for TXT, JSON, CSV, HTML, XML, Markdown, YAML and hex. These are exports/wrappers of the actual result, not a claim that each tool natively produces every format.
- Android Keystore Generator provides direct downloads of the generated PKCS#8 private-key PEM and self-signed certificate PEM separately. These are real cryptographic artifacts generated in-browser.
- The generator still does not directly produce a binary JKS or PKCS12 keystore; use its OpenSSL/keytool conversion commands to create those formats.
