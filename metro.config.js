const { getDefaultConfig } = require('expo/metro-config');

const config = getDefaultConfig(__dirname);

// content.db jest dostarczana jako asset
config.resolver.assetExts.push('db');

// Build natywny nie powinien trafiać do bundlera
config.resolver.blockList = [].concat(config.resolver.blockList ?? [], [
  /[\/]app[\/]build[\/].*/,
]);

module.exports = config;
