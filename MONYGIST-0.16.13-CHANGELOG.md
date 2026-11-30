# MonyGist 0.16.13

- Fixed the Vite build error `Could not resolve "./libsodium-sumo.mjs"` from libsodium-wrappers-sumo: added libsodium-sumo as a direct dependency and aliased the wrapper's relative import to the real file in vite.config.ts.
