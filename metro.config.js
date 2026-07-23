const { getDefaultConfig } = require('expo/metro-config');

const config = getDefaultConfig(__dirname);

// Add web platform support
config.resolver.platforms = ['native', 'web', 'ios', 'android'];

// Configure asset extensions for web
config.resolver.assetExts.push(
  // Add common web assets
  'png', 'jpg', 'jpeg', 'gif', 'webp', 'svg',
  'ttf', 'otf', 'woff', 'woff2', 'eot',
  'mp4', 'webm', 'wav', 'mp3', 'm4a', 'aac', 'oga'
);

// Configure source extensions for web
config.resolver.sourceExts.push('jsx', 'ts', 'tsx', 'web.js', 'web.jsx', 'web.ts', 'web.tsx');

module.exports = config;