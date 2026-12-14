const { withDangerousMod } = require('expo/config-plugins');
const fs = require('node:fs');
const path = require('node:path');

// Instagram does not expose a public Link-sticker insertion API. Keep the
// content URL pasteable so the user can add that sticker in its composer.
// A separate JS Clipboard write would erase the image/video handoff or race it.
function patchSource(source) {
  const marker = '// Coverlane: Story assets and pasteable link share one pasteboard item.';
  if (source.includes(marker)) return source;
  const needle = '[items setObject: attrURL forKey: @"com.instagram.sharedSticker.contentURL"];';
  if (source.split(needle).length !== 2) throw new Error('Review Instagram Stories link copying for this react-native-share version.');
  return source.replace(needle, `${needle}
        ${marker}
        [items setObject: [attrURL dataUsingEncoding:NSUTF8StringEncoding] forKey: @"public.utf8-plain-text"];
        NSURL *pasteableURL = [NSURL URLWithString:attrURL];
        if (pasteableURL) [items setObject: pasteableURL forKey: @"public.url"];`);
}

function applyPatch(projectRoot) {
  const file = path.join(projectRoot, 'node_modules/react-native-share/ios/InstagramStories.m');
  const source = fs.readFileSync(file, 'utf8');
  const patched = patchSource(source);
  if (patched !== source) fs.writeFileSync(file, patched);
}
module.exports = config => withDangerousMod(config, ['ios', async mod => {
  applyPatch(mod.modRequest.projectRoot);
  return mod;
}]);
module.exports.applyPatch = applyPatch;
module.exports.patchSource = patchSource;
