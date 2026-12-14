const { withAndroidManifest, withDangerousMod, AndroidConfig } = require('expo/config-plugins');
const fs = require('node:fs/promises');
const path = require('node:path');
const icons = require('../assets/app-icons/catalog.json');

function applyManifest(manifest, packageName) {
  const application = AndroidConfig.Manifest.getMainApplicationOrThrow(manifest);
  const activity = AndroidConfig.Manifest.getMainActivityOrThrow(manifest);
  const isLauncher = filter => filter.category?.some(item => item.$['android:name'] === 'android.intent.category.LAUNCHER');
  activity['intent-filter'] = (activity['intent-filter'] || []).filter(filter => !isLauncher(filter));
  const aliases = new Set(icons.map(icon => `${packageName}.${icon.nativeName || 'CoverlaneDefault'}`));
  application['activity-alias'] = [
    ...(application['activity-alias'] || []).filter(alias => !aliases.has(alias.$['android:name'])),
    ...icons.map(icon => ({
      $: {
        'android:name': `${packageName}.${icon.nativeName || 'CoverlaneDefault'}`,
        'android:targetActivity': activity.$['android:name'],
        'android:exported': 'true',
        'android:enabled': icon.nativeName ? 'false' : 'true',
        'android:label': '@string/app_name',
        'android:icon': `@mipmap/coverlane_${icon.id}`,
      },
      'intent-filter': [{ action: [{ $: { 'android:name': 'android.intent.action.MAIN' } }], category: [{ $: { 'android:name': 'android.intent.category.LAUNCHER' } }] }],
    })),
  ];
  return manifest;
}

module.exports = function withAndroidAppIcons(config) {
  config = withAndroidManifest(config, mod => {
    mod.modResults = applyManifest(mod.modResults, config.android.package);
    return mod;
  });
  return withDangerousMod(config, ['android', async mod => {
    const res = path.join(mod.modRequest.platformProjectRoot, 'app/src/main/res');
    await fs.mkdir(path.join(res, 'mipmap-anydpi-v26'), { recursive: true });
    await fs.mkdir(path.join(res, 'mipmap-nodpi'), { recursive: true });
    await fs.mkdir(path.join(res, 'drawable-nodpi'), { recursive: true });
    await fs.mkdir(path.join(res, 'values'), { recursive: true });
    await fs.writeFile(path.join(res, 'values', 'coverlane_icon_colors.xml'),
      `<?xml version="1.0" encoding="utf-8"?>\n<resources>${icons.map(icon => `<color name="coverlane_icon_bg_${icon.id}">${icon.color}</color>`).join('')}</resources>\n`);
    for (const icon of icons) {
      const name = `coverlane_${icon.id}`;
      // Reuse the approved artwork unchanged; its mark fits the adaptive safe
      // zone. The foreground's square edge matches the solid background.
      await fs.copyFile(path.join(mod.modRequest.projectRoot, icon.file), path.join(res, 'drawable-nodpi', `${name}.png`));
      await fs.copyFile(path.join(mod.modRequest.projectRoot, icon.file), path.join(res, 'mipmap-nodpi', `${name}.png`));
      await fs.writeFile(path.join(res, 'mipmap-anydpi-v26', `${name}.xml`),
        `<?xml version="1.0" encoding="utf-8"?>\n<adaptive-icon xmlns:android="http://schemas.android.com/apk/res/android"><background android:drawable="@color/coverlane_icon_bg_${icon.id}"/><foreground android:drawable="@drawable/${name}"/></adaptive-icon>\n`);
    }
    return mod;
  }]);
};
module.exports.applyManifest = applyManifest;
