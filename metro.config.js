const { getDefaultConfig } = require('expo/metro-config');

const config = getDefaultConfig(__dirname);

// The browser build runs expo-sqlite on WebAssembly. It also needs these two headers so the page may share memory.
config.resolver.assetExts.push('wasm');
config.server = {
  ...config.server,
  enhanceMiddleware: (middleware) => (req, res, next) => {
    res.setHeader('Cross-Origin-Embedder-Policy', 'credentialless');
    res.setHeader('Cross-Origin-Opener-Policy', 'same-origin');
    return middleware(req, res, next);
  },
};

module.exports = config;
