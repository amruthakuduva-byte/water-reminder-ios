// Learn more https://docs.expo.io/guides/customizing-metro
const { getDefaultConfig } = require('expo/metro-config');

const config = getDefaultConfig(__dirname);
// Let the app bundle 3D model files (.glb) if we ever load one directly.
config.resolver.assetExts.push('glb', 'gltf');

module.exports = config;
