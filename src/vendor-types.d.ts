declare const __BUILD_ID__: string;
declare const __APP_VERSION__: string;

declare module 'libsodium-wrappers-sumo' {
  const sodium: any;
  export default sodium;
}

// pdf.js is loaded on demand, only when a PDF is attached; its legacy build runs on older Android WebViews too.
declare module 'pdfjs-dist/legacy/build/pdf.mjs';
declare module 'pdfjs-dist/legacy/build/pdf.worker.min.mjs?url' { const url: string; export default url; }

// Minimal typing for blakejs so the build never depends on the package shipping its own declarations.
declare module 'blakejs' {
  export function blake2b(input: Uint8Array | string, key?: Uint8Array | null, outlen?: number): Uint8Array;
}
