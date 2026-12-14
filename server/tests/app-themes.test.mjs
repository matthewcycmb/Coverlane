import test from 'node:test';
import assert from 'node:assert/strict';
import { APP_THEMES, LIGHT_THEME, appearancePreference, resolveAppTheme } from '../../src/lib/app-themes.ts';
import { onboardingDestination, resumedSelections } from '../../src/lib/onboarding-state.ts';

test('appearance preferences preserve legacy settings and restore every saved palette', () => {
  for (const theme of [...APP_THEMES, LIGHT_THEME]) {
    const saved = JSON.parse(JSON.stringify({ appearance: theme.id }));
    const preference = appearancePreference(saved.appearance);
    assert.equal(resolveAppTheme(preference, 'dark'), theme);
    assert.equal(resolveAppTheme(preference, 'light'), theme);
  }
  for (const invalid of [null, undefined, {}, 'unknown', 5]) assert.equal(appearancePreference(invalid), 'dark');
  assert.equal(resolveAppTheme('system', 'light'), LIGHT_THEME);
  assert.equal(resolveAppTheme('system', 'dark'), APP_THEMES[0]);
  assert.equal(resolveAppTheme('system', null), APP_THEMES[0]);
});

test('theme step resumes with the original music choices and does not replay for completed accounts', () => {
  const progress = { step: 'theme', artists: ['a', 'b', 'c'], sounds: ['acoustic', 'electric'] };
  assert.equal(onboardingDestination(progress), 'theme');
  assert.deepEqual(resumedSelections(progress), { artists: ['a', 'b', 'c'], sounds: ['acoustic', 'guitar'] });
  assert.equal(onboardingDestination({ ...progress, completed_at: '2026-12-03' }), null);
});

function luminance(hex) {
  const rgb = hex.slice(1).match(/../g).map(value => parseInt(value, 16) / 255).map(value => value <= .04045 ? value / 12.92 : ((value + .055) / 1.055) ** 2.4);
  return .2126 * rgb[0] + .7152 * rgb[1] + .0722 * rgb[2];
}
test('all palettes keep text and controls readable across both player gradient endpoints', () => {
  for (const { name, colors } of [...APP_THEMES, LIGHT_THEME]) {
    for (const [fg, bg] of [['text', 'bg'], ['muted', 'bg'], ['muted', 'card'], ['muted', 'elevated'], ['muted', 'stage'], ['onAccent', 'accent'], ['playerText', 'player'], ['playerMuted', 'player'], ['playerText', 'card'], ['playerMuted', 'card']]) {
      const a = luminance(colors[fg]), b = luminance(colors[bg]);
      assert.ok((Math.max(a, b) + .05) / (Math.min(a, b) + .05) >= 4.5, `${name}: ${fg} on ${bg}`);
    }
    for (const surface of ['player', 'card']) {
      const a = luminance(colors.accent), b = luminance(colors[surface]);
      assert.ok((Math.max(a, b) + .05) / (Math.min(a, b) + .05) >= 3, `${name}: controls on ${surface}`);
    }
  }
});
