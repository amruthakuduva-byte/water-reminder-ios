// Learn more https://docs.expo.io/guides/customizing-metro
const path = require('path');
const { getDefaultConfig } = require('expo/metro-config');

const config = getDefaultConfig(__dirname);
// Let the app bundle 3D model files (.glb) if we ever load one directly.
config.resolver.assetExts.push('glb', 'gltf');

// Always use three.js's modern build. Its older "require" build calls a Node-only
// function (process.emitWarning) that doesn't exist on the phone and crashes on launch.
// This also makes sure the app and react-three-fiber share one copy of three.js.
const threeModule = path.join(__dirname, 'node_modules/three/build/three.module.js');
const defaultResolve = config.resolver.resolveRequest;
config.resolver.resolveRequest = (context, moduleName, platform) => {
  if (moduleName === 'three') return { type: 'sourceFile', filePath: threeModule };
  return defaultResolve ? defaultResolve(context, moduleName, platform) : context.resolveRequest(context, moduleName, platform);
};

module.exports = config;
