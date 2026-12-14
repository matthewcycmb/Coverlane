const { withDangerousMod, withXcodeProject, IOSConfig } = require('expo/config-plugins');
const fs = require('node:fs/promises');
const path = require('node:path');
// Keep the old Graphite name in the binary for installations using that alternate.
const icons = require('../assets/app-icons/catalog.json').flatMap(icon =>
  [icon.nativeName, ...(icon.legacyNativeNames || [])].filter(Boolean).map(nativeName => ({ ...icon, nativeName })));

// Asset catalogs let Xcode generate the correct iPhone/iPad icon resources and
// CFBundleAlternateIcons entries. Generated ios/ files stay owned by Prebuild.
module.exports = function withAppIcons(config) {
  config = withXcodeProject(config, mod => {
    const project = mod.modResults;
    const projectName = mod.modRequest.projectName || IOSConfig.XcodeUtils.getProjectName(mod.modRequest.projectRoot);
    const { target } = IOSConfig.XcodeUtils.getApplicationNativeTarget({ project, projectName });
    for (const [, build] of IOSConfig.XcodeUtils.getBuildConfigurationsForListId(project, target.buildConfigurationList)) {
      build.buildSettings.ASSETCATALOG_COMPILER_ALTERNATE_APPICON_NAMES = `"${icons.map(icon => icon.nativeName).join(' ')}"`;
      build.buildSettings.ASSETCATALOG_COMPILER_INCLUDE_ALL_APPICON_ASSETS = 'YES';
    }
    return mod;
  });
  return withDangerousMod(config, ['ios', async mod => {
    const name = mod.modRequest.projectName || IOSConfig.XcodeUtils.getProjectName(mod.modRequest.projectRoot);
    for (const icon of icons) {
      const directory = path.join(mod.modRequest.platformProjectRoot, name, 'Images.xcassets', `${icon.nativeName}.appiconset`);
      await fs.mkdir(directory, { recursive: true });
      await fs.copyFile(path.join(mod.modRequest.projectRoot, icon.file), path.join(directory, 'icon.png'));
      await fs.writeFile(path.join(directory, 'Contents.json'), JSON.stringify({ images: [{ filename: 'icon.png', idiom: 'universal', platform: 'ios', size: '1024x1024' }], info: { version: 1, author: 'expo' } }, null, 2));
    }
    return mod;
  }]);
};
