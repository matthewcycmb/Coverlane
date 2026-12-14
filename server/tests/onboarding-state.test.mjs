import test from 'node:test';
import assert from 'node:assert/strict';
import { onboardingDestination, resumedSelections, toggleSelection, remainingPicksTime } from '../../src/lib/onboarding-state.ts';

test('new signups and restarted early onboarding start at birthday without old choices', () => {
  assert.equal(onboardingDestination(null), 'birthday');
  assert.equal(onboardingDestination({step: 'welcome'}), 'birthday');
  assert.equal(onboardingDestination({step: 'birthday'}), 'birthday');
  for (const step of ['birthday', 'gender', 'name', 'notifications']) {
    assert.deepEqual(resumedSelections({step, artists: ['a','b','c'], sounds: ['guitar']}), {artists: [], sounds: []});
  }
});
test('interrupted selection resumes exactly and completed listeners stay out of onboarding', () => {
  assert.equal(onboardingDestination({step: 'styles'}), 'styles');
  assert.equal(onboardingDestination({step: 'complete', completed_at: '2026-12-01'}), null);
  assert.deepEqual(resumedSelections({step: 'styles', artists: ['a','b','c'], sounds: ['electric','remixes']}), {artists: ['a','b','c'], sounds: ['guitar','remix']});
});
test('saved language-step progress resumes at the playlist with artist and cover choices intact', () => {
  const progress = { step: 'languages', artists: ['a', 'b', 'c', 'a'], sounds: ['electric', 'remixes'] };
  assert.equal(onboardingDestination(progress), 'playlist');
  assert.deepEqual(resumedSelections(progress), { artists: ['a', 'b', 'c'], sounds: ['guitar', 'remix'] });
  assert.equal(progress.step, 'languages', 'Reading an old record must not mutate it');
  assert.equal(onboardingDestination({ ...progress, completed_at: '2026-12-06' }), null);
});
test('functional selection updates preserve a burst of taps and normalize legacy styles', () => {
  let state = {artists: [], sounds: ['electric']};
  const updates = ['a','b','c','b'].map(value => draft => toggleSelection(draft, 'artists', value));
  state = updates.reduce((draft, update) => update(draft), state);
  assert.deepEqual(state.artists, ['a','c']);
  assert.deepEqual(toggleSelection(state, 'sounds', 'guitar').sounds, []);
  assert.deepEqual(toggleSelection(state, 'sounds', 'remix').sounds, ['guitar','remix']);
  assert.deepEqual(state.sounds, ['electric']);
});
test('Great picks minimum duration never adds a full extra delay to a slow save', () => {
  assert.equal(remainingPicksTime(1000, 1100), 1700);
  assert.equal(remainingPicksTime(1000, 2800), 0);
  assert.equal(remainingPicksTime(1000, 5000), 0);
});
