# MonyGist 0.16.14

- Fixed the Vite build error "Top-level await is not available" from libsodium-wrappers-sumo: the build now uses the package's CommonJS entry instead of its Node-oriented ESM files.
