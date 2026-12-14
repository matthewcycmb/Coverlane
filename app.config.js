const base = require('./app.json').expo;

module.exports = () => {
  const production = process.env.EAS_BUILD_PROFILE === 'production' || process.env.SONGIFY_RELEASE_CHANNEL === 'production';
  // Firebase client configuration only; never point this at a service-account key.
  const googleServicesFile = process.env.GOOGLE_SERVICES_JSON;
  const configured = { ...base, android: { ...base.android, ...(googleServicesFile ? { googleServicesFile } : {}) } };
  if (!production) return configured;
  const endpoint = process.env.EXPO_PUBLIC_API_URL;
  let url;
  try { url = new URL(endpoint); } catch { throw new Error('Set EXPO_PUBLIC_API_URL to the verified public HTTPS service before building production.'); }
  if (url.protocol !== 'https:' || url.username || url.password || /^(localhost|127\.|10\.|192\.168\.|172\.(1[6-9]|2\d|3[01])\.)/.test(url.hostname) || url.hostname.endsWith('.local')) {
    throw new Error('Production must use a public HTTPS API, without embedded credentials.');
  }
  if (process.env.EXPO_PUBLIC_API_TOKEN) throw new Error('Remove the local prototype pairing token from the production environment.');
  const { NSLocalNetworkUsageDescription: _local, NSAppTransportSecurity: _transport, ...infoPlist } = base.ios.infoPlist;
  return {
    ...configured,
    ios: { ...base.ios, infoPlist },
    plugins: base.plugins.map(plugin => Array.isArray(plugin) && plugin[0] === 'expo-build-properties'
      ? [plugin[0], { ...plugin[1], android: { ...plugin[1].android, usesCleartextTraffic: false } }]
      : plugin),
  };
};
