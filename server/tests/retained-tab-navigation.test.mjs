import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import vm from 'node:vm';
import ts from 'typescript';

// Run the actual tab-press callbacks, including their deferred animation-frame
// work. A switch must not dispatch a stack dismissal after restoring the tab.
function tabs(platform) {
  let path = '/collection/personal';
  const calls = [], frames = [];
  const jsx = (type, props) => ({ type, props });
  const NativeTabs = Object.assign(() => {}, { Trigger: Object.assign(() => {}, { Label: 'Label', Icon: 'Icon' }), BottomAccessory: 'Accessory' });
  const modules = {
    '../lib/i18n': { useI18n: () => ({ t: message => message }) },
    'react/jsx-runtime': { jsx, jsxs: jsx },
    'expo-router': { router: { dismissTo: destination => calls.push(['dismiss', destination]) }, usePathname: () => path },
    'expo-router/native-tabs': { NativeTabs },
    'react-native': { Keyboard: { dismiss() {} }, Pressable: 'Pressable', View: 'View', Text: 'Text', StyleSheet: { create: styles => styles } },
    'react-native-safe-area-context': { useSafeAreaInsets: () => ({ bottom: 0 }) },
    './MiniPlayer': { MiniPlayer: 'MiniPlayer' },
    '../lib/player': { usePlayer: () => ({}) },
    '../lib/theme': { useTheme: () => ({ colors: {} }) },
    './ui': { Icon: 'Icon', useTheme: () => ({ colors: {} }), useThemeStyles: make => make({}) },
  };
  const file = platform === 'ios' ? 'src/components/TabLayout.ios.tsx' : 'src/components/BottomNav.tsx';
  const output = ts.transpileModule(fs.readFileSync(file, 'utf8'), { compilerOptions: { module: ts.ModuleKind.CommonJS, jsx: ts.JsxEmit.ReactJSX } }).outputText;
  const exports = {};
  vm.runInNewContext(output, { exports, require: name => { assert.ok(name in modules, `Unmocked ${name}`); return modules[name]; }, requestAnimationFrame: fn => frames.push(fn) });
  const routes = ['(home)', '(search)', '(library)', '(profile)'].map(name => ({ name, key: name }));
  const walk = node => !node || typeof node !== 'object' ? [] : Array.isArray(node) ? node.flatMap(walk) : [node, ...walk(node.props?.children)];
  return {
    calls,
    press(name, from, activeIndex) {
      path = from;
      if (platform === 'ios') {
        const trigger = walk(exports.default()).find(node => node.type === NativeTabs.Trigger && node.props.name === name);
        // UIKit now handles an active Home reselection. Other tabs retain
        // their stacks; switching tabs must still avoid JS dismiss callbacks.
        if (name !== '(home)') assert.equal(trigger.props.disablePopToTop, true);
        trigger.props.listeners?.tabPress?.();
      } else {
        const tree = exports.BottomNav({ state: { index: activeIndex, routes }, descriptors: Object.fromEntries(routes.map(route => [route.key, { options: { title: route.name } }])), navigateToTab: key => calls.push(['switch', key]) });
        walk(tree).find(node => node.type === 'Pressable' && node.props.accessibilityLabel === name).props.onPress();
      }
      while (frames.length) frames.shift()();
    },
  };
}

for (const platform of ['ios', 'web']) {
  test(`${platform}: Library playlist → Home → Library preserves the saved playlist without a pop animation`, () => {
    const h = tabs(platform);
    h.press('(home)', '/collection/personal', 2);
    h.press('(library)', '/', 0);
    assert.deepEqual(h.calls.filter(([action]) => action === 'dismiss'), [], 'Switching tabs must not dismiss the restored playlist on the next frame');
    if (platform === 'web') assert.deepEqual(h.calls, [['switch', '(home)'], ['switch', '(library)']]);
  });
  test(`${platform}: reselecting Library keeps the current playlist`, () => {
    const h = tabs(platform);
    h.press('(library)', '/collection/personal', 2);
    assert.deepEqual(h.calls, []);
  });
}
