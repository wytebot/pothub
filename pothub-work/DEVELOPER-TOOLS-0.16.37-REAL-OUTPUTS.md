# Developer Tools result exports and real artifacts

Tool output download format selector: TXT, JSON, CSV, HTML, XML, Markdown, YAML, and HEX. JSON/CSV/XML/HTML/YAML/Markdown exports package or encode the original result. HEX exports the UTF-8 bytes of the result.

The Android keystore generator uses Web Crypto to generate an RSA signing keypair and a self-signed certificate locally. It can download the PKCS#8 private key and certificate as individual PEM files. It does not directly generate JKS or PKCS12 binary keystores; its OpenSSL and keytool instructions are required to convert the PEM artifacts into those keystore formats.

Codelab stages a single commit and uploads GitHub blobs in concurrent batches of up to 20 files. Each batch progress is displayed.
