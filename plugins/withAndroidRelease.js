const { withAppBuildGradle } = require('expo/config-plugins');

const signing = `
// Coverlane: local release signing. Secrets are supplied only through the build
// process environment, never written into the generated project or JS bundle.
def coverlaneStore = System.getenv('COVERLANE_ANDROID_KEYSTORE')
if (coverlaneStore) {
    android.signingConfigs.create('coverlaneRelease') {
        storeFile file(coverlaneStore)
        storePassword System.getenv('COVERLANE_ANDROID_STORE_PASSWORD')
        keyAlias System.getenv('COVERLANE_ANDROID_KEY_ALIAS')
        keyPassword System.getenv('COVERLANE_ANDROID_KEY_PASSWORD')
    }
    android.buildTypes.release.signingConfig = android.signingConfigs.coverlaneRelease
}
gradle.taskGraph.whenReady { graph ->
    if (graph.allTasks.any { it.project == project && it.name.toLowerCase().contains('release') }) {
        if (!coverlaneStore) throw new GradleException('Use scripts/build-android-local.mjs with a private signing file for release builds.')
        def endpoint = System.getenv('EXPO_PUBLIC_API_URL') ?: ''
        if (!endpoint.startsWith('https://') || System.getenv('EXPO_NO_DOTENV') != '1' || System.getenv('EXPO_PUBLIC_API_TOKEN')) {
            throw new GradleException('Android release requires hosted HTTPS, EXPO_NO_DOTENV=1, and no local API token.')
        }
    }
}
`;
module.exports = config => withAppBuildGradle(config, mod => {
  if (!mod.modResults.contents.includes('// Coverlane: local release signing.')) mod.modResults.contents += signing;
  return mod;
});
module.exports.signing = signing;
