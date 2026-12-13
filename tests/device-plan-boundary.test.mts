import {test} from 'node:test';
import assert from 'node:assert/strict';
import plan from './device-profiles.cjs';

for (const [depth, profileCount] of [['smoke', 8], ['standard', 48], ['deep', 62]] as const) {
  test(depth + ' covers profiles, rotation, breakpoint scans and all negative controls', () => {
    const ids = plan.declaredDeviceCases(depth);
    assert.equal(new Set(ids).size, ids.length);
    assert.deepEqual(['profile:', 'orientation:', 'scan:'].map(prefix =>
      ids.filter(id => id.startsWith(prefix)).length), [profileCount, 2, plan.scanWidths(depth).length]);
    assert.deepEqual(ids.filter(id => id.startsWith('orientation:')), [
      'orientation:iphone-16e-portrait', 'orientation:galaxy-tab-s9-portrait',
    ]);
    assert.ok(ids.includes('scan:320') && ids.includes('scan:2560'));
    assert.deepEqual(ids.slice(-4), [
      'negative:overflow', 'negative:offscreen', 'negative:nan', 'negative:blockedClose',
    ]);
    ids.pop();
    assert.equal(plan.declaredDeviceCases(depth).length, ids.length + 1);
  });
}
test('smoke is a subset of the full layout suite', () => {
  const standard = new Set(plan.declaredDeviceCases('standard'));
  assert.deepEqual(plan.scanWidths('smoke'), [320, 699, 700, 899, 900, 2560]);
  for (const id of plan.declaredDeviceCases('smoke')) assert.ok(standard.has(id), id);
});
test('unknown device depth cannot fall back to the standard set', () => {
  assert.throws(() => plan.declaredDeviceCases('unknown'), /Expected smoke, standard or deep device depth/);
});
