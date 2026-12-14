import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import vm from 'node:vm';
import ts from 'typescript';

// Run the real launch component with separate native-animation and JS clocks.
// Account readiness gates the reveal; catalog/render work cannot stall its fade.
function harness() {
  const hooks = [], effects = [], running = [], callbacks = []; let cursor = 0, now = 0, hideCount = 0;
  let resolveMotion, rejectMotion;
  const motion = new Promise((resolve, reject) => { resolveMotion = resolve; rejectMotion = reject; });
  const node = read => ({ read, interpolate: ({ inputRange, outputRange }) => node(() => {
    const value = read();
    let i = 0; while (i < inputRange.length - 2 && value > inputRange[i + 1]) i++;
    const f = Math.max(0, Math.min(1, (value - inputRange[i]) / (inputRange[i + 1] - inputRange[i])));
    return outputRange[i] + f * (outputRange[i + 1] - outputRange[i]);
  }) });
  class Value {
    constructor(value) { this.value = value; }
    setValue(value) { this.value = value; }
    interpolate(config) { return node(() => this.value).interpolate(config); }
  }
  const timing = (value, config) => {
    const item = { value, config, started: false, stopped: false };
    return {
      start(callback) { Object.assign(item, { started: true, start: now, from: value.value, callback }); running.push(item); },
      stop() { item.stopped = true; },
    };
  };
  const state = initial => {
    const i = cursor++;
    if (!(i in hooks)) hooks[i] = typeof initial === 'function' ? initial() : initial;
    return [hooks[i], value => { hooks[i] = typeof value === 'function' ? value(hooks[i]) : value; }];
  };
  const effect = (fn, deps) => {
    const i = cursor++;
    if (!(i in hooks) || deps?.some((dep, index) => dep !== hooks[i].deps?.[index])) effects.push(() => {
      hooks[i]?.cleanup?.(); hooks[i] = { deps, cleanup: fn() };
    });
  };
  const react = { useState: state, useRef: value => state(() => ({ current: value }))[0], useEffect: effect, useLayoutEffect: effect,
    useCallback: (fn, deps) => { const i = cursor++; if (!(i in hooks) || deps.some((dep, index) => dep !== hooks[i].deps[index])) hooks[i] = { fn, deps }; return hooks[i].fn; } };
  const animated = { Value, View: 'AnimatedView', timing,
    add: (a, b) => node(() => (a.read?.() ?? a.value) + (b.read?.() ?? b.value)),
    delay: duration => timing(new Value(0), { duration, toValue: 0, useNativeDriver: false }),
    sequence: steps => {
      let index = 0; return { start(callback) { const next = result => { if (result.finished && ++index < steps.length) steps[index].start(next); else callback?.(result); }; steps[0].start(next); }, stop() { steps[index]?.stop(); } };
    },
  };
  const modules = {
    '../lib/i18n': { useI18n: () => ({ t: message => message }) },
    './AppLogo': { AppLogo: 'AppLogo' },
    react, 'react/jsx-runtime': { jsx: (type, props) => ({ type, props }), jsxs: (type, props) => ({ type, props }) },
    'react-native': { Animated: animated, AccessibilityInfo: { isReduceMotionEnabled: () => motion },
      Easing: { linear: x => x, cubic: x => x ** 3, out: fn => x => 1 - fn(1 - x), inOut: fn => x => x < 0.5 ? fn(x * 2) / 2 : 1 - fn((1 - x) * 2) / 2 },
      StyleSheet: { create: s => s, absoluteFill: {} }, Image: 'Image', View: 'View' },
    'expo-splash-screen': { preventAutoHideAsync: async () => {}, setOptions() {}, hide() { hideCount++; }, hideAsync: async () => { hideCount++; } },
  };
  const output = ts.transpileModule(fs.readFileSync('src/components/OpeningFade.tsx', 'utf8'), { compilerOptions: { module: ts.ModuleKind.CommonJS, jsx: ts.JsxEmit.ReactJSX } }).outputText;
  const exports = {};
  vm.runInNewContext(output, { exports, require: name => { if (name.includes('assets/')) return 1; if (!(name in modules)) throw new Error(`Unmocked ${name}`); return modules[name]; } });
  const render = (ready = true) => { cursor = 0; const tree = exports.OpeningFade({ ready }); while (effects.length) effects.shift()(); return tree; };
  const advanceNative = ms => {
    now += ms;
    for (const item of running) {
      if (item.stopped || !item.config.useNativeDriver) continue;
      const f = Math.min(1, (now - item.start) / item.config.duration);
      item.value.value = item.from + (item.config.toValue - item.from) * (item.config.easing?.(f) ?? f);
      if (f === 1) { item.stopped = true; callbacks.push(() => item.callback?.({ finished: true })); }
    }
  };
  const opacity = tree => { const entry = [tree.props.style].flat().find(s => s?.opacity !== undefined)?.opacity; return entry?.read?.() ?? entry?.value ?? entry; };
  return { render, running, advanceNative, opacity, resolveMotion, rejectMotion, hideCount: () => hideCount,
    flushJS: () => { while (callbacks.length) callbacks.shift()(); }, cleanup: () => hooks.forEach(h => h?.cleanup?.()) };
}

test('opening starts on layout even if the accessibility query never resolves', () => {
  const h = harness(), tree = h.render(); tree.props.onLayout();
  assert.equal(h.hideCount(), 1);
  assert.equal(h.running.length, 1, 'An unresolved accessibility promise cannot keep the logo on screen');
  assert.ok(h.running[0].config.duration <= 180, 'A ready screen must not wait behind a fixed logo hold');
  h.cleanup();
});

test('opening disappears on the native clock while JavaScript callbacks are blocked', async () => {
  const h = harness(), tree = h.render(); tree.props.onLayout();
  h.resolveMotion(false); await Promise.resolve();
  h.advanceNative(2500); // Even beyond the OLD 1,970 ms budget; no JS stage callbacks.
  assert.equal(h.opacity(tree), 0, 'No JS timer, sequence callback or React render between hold and fade');
  assert.equal(tree.props.pointerEvents, 'none', 'A transparent overlay cannot intercept Home while JS catches up');
  h.flushJS(); assert.equal(h.render(), null); h.cleanup();
});

test('repeat layout and unrelated renders do not restart the launch animation', async () => {
  const h = harness(), tree = h.render(); tree.props.onLayout();
  h.resolveMotion(false); await Promise.resolve(); h.advanceNative(80);
  const before = h.opacity(tree);
  h.render().props.onLayout(); h.render().props.onLayout();
  assert.equal(h.running.length, 1); assert.equal(h.hideCount(), 1);
  assert.equal(h.opacity(tree), before);
  h.advanceNative(250); assert.equal(h.opacity(tree), 0); h.cleanup();
});

test('Reduce Motion reveals the destination without a logo hold', async () => {
  const h = harness(), tree = h.render(); tree.props.onLayout();
  h.resolveMotion(true); await Promise.resolve();
  assert.equal(h.opacity(tree), 0); assert.equal(h.render(), null); h.cleanup();
});

test('failed accessibility lookup does not leave the opening stuck', async () => {
  const h = harness(), tree = h.render(); tree.props.onLayout();
  h.rejectMotion(new Error('Accessibility bridge unavailable')); await Promise.resolve(); await Promise.resolve();
  h.advanceNative(700); assert.equal(h.opacity(tree), 0); h.cleanup();
});

test('slow account restoration keeps the logo opaque, then reveals on the native clock', () => {
  const h = harness(), tree = h.render(false); tree.props.onLayout();
  h.advanceNative(2500); h.flushJS();
  assert.equal(h.opacity(tree), 1, 'No connection screen or blank frame during account restoration');
  assert.ok(h.render(false));
  h.render(true); h.advanceNative(80);
  assert.equal(h.opacity(tree), .5);
  h.advanceNative(80);
  assert.equal(h.opacity(tree), 0, 'The final reveal does not depend on a JS completion callback');
  h.flushJS(); assert.equal(h.render(true), null); h.cleanup();
});

test('Reduce Motion waits for the account and then reveals immediately', async () => {
  const h = harness(), tree = h.render(false); tree.props.onLayout();
  h.resolveMotion(true); await Promise.resolve();
  assert.equal(h.opacity(tree), 1); assert.ok(h.render(false));
  h.render(true); assert.equal(h.opacity(tree), 0); assert.equal(h.render(true), null); h.cleanup();
});
