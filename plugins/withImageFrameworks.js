const { withXcodeProject, IOSConfig } = require('expo/config-plugins');

// SDK 58's precompiled ExpoImage can link SPM frameworks without including them
// in CocoaPods' embed phase. Copy only the missing, actually linked dependencies
// from the installed package before Xcode signs the app. Generated ios/ stays CNG.
module.exports = function withImageFrameworks(config) {
  return withXcodeProject(config, mod => {
    const project = mod.modResults;
    const projectName = mod.modRequest.projectName || IOSConfig.XcodeUtils.getProjectName(mod.modRequest.projectRoot);
    const { uuid } = IOSConfig.XcodeUtils.getApplicationNativeTarget({ project, projectName });
    const name = '[Coverlane] Embed image frameworks';
    const phases = project.hash.project.objects.PBXShellScriptBuildPhase || {};
    if (!Object.values(phases).some(phase => phase && typeof phase === 'object' && phase.name?.replaceAll('"', '') === name)) {
      const phase = project.addBuildPhase([], 'PBXShellScriptBuildPhase', name, uuid, {
        shellPath: '/bin/sh',
        shellScript: 'set -eu\npython3 "$SRCROOT/../scripts/ios-native-package.py" embed-image-deps "$TARGET_BUILD_DIR/$WRAPPER_NAME" --root "$SRCROOT/.." --platform "$PLATFORM_NAME" --configuration "$CONFIGURATION" --arch "${ARCHS%% *}"',
      });
      phase.buildPhase.inputPaths = ['"$(TARGET_BUILD_DIR)/$(EXECUTABLE_PATH)"', '"$(TARGET_BUILD_DIR)/$(INFOPLIST_PATH)"'];
    }
    return mod;
  });
};
