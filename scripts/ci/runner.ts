// Each product test runs once in its own process. A nonzero exit, signal or timeout
// fails the suite. Keep collecting independent failures for the same change.
import '../check-node.mts';
import {spawnSync} from 'node:child_process';
import {resolve} from 'node:path';
import {performance} from 'node:perf_hooks';

const root = resolve(import.meta.dirname, '../..');

const nativeUnit = new Set([
  'source-identity-boundary.test.mts',
  'device-probe-source.test.mts',
  'isolation-inputs.test.mts',
  'node-baseline.test.mts',
  'device-plan-boundary.test.mts',
  'native-tooling.test.mts',
  'source-link.test.mts',
  'save-metadata-boundary.test.mts',
  'modhub-performance.test.mts',
  'adapter-lifecycle.test.mts',
  'adapter-build-boundary.test.cjs',
]);
const unit = [
  ...nativeUnit,
  'shop-early-api.test.cjs',
  'visual-scope.test.cjs',
  'evolution-resource-contract.test.cjs',
  'device-profiles.test.cjs',
  'floating-preferences.test.cjs',
  'test-workflow.test.cjs',
  'status.test.cjs',
  'target-version.test.cjs',
  'wardrobe-data.test.cjs',
  'wardrobe-preview-boundary.test.cjs',
  'wardrobe-source-m2.test.cjs',
  'wardrobe-slot-mappings.test.cjs',
  'wardrobe-performance.test.cjs',
  'wardrobe-operations.test.cjs',
  'render-state.test.cjs',
  'startup-cache.test.cjs',
  'mouth-compat-adapter.cjs',
];
const runtime = [
  'ui-runtime-identity.cjs',
  'ui-runtime-inspector.cjs',
  'ui-runtime-surfaces.cjs',
  'ui-runtime-compat.cjs',
  'ui-runtime-regressions.cjs',
];
// PRs exercise the player-facing paths. Manual full runs include the same smoke cases.
const smoke = [
  'framework-startup.cjs',
  'native-theme-controls.cjs',
  'settings-ci.cjs',
  'shop-composition-fixture.cjs',
  'wardrobe-details-drawer.cjs',
  'save-transfer-lifecycle.cjs',
  'weather-dom-writes.cjs',
  'combat-select.cjs',
  'adapter-materials.cjs',
  'device-layouts.cjs',
];
const browser = [
  ...smoke,

  'evolution-owner-resources.cjs',
  'source-motion-lifecycle.cjs',
  'game-first-motion.cjs',
  'evolution-navigation.cjs',
  'attributes-material.cjs',
  'evolution-panels.cjs',
  'evolution-orbit.cjs',
  'panels-framework.cjs',
  'framework.cjs',
  'framework-connect.cjs',
  'framework-commands.cjs',
  'moody-historical-regressions.cjs',
  'moody-oracles.test.cjs',
  'shop-source.test.cjs',
  'save-revision-source.cjs',
  'foreground-plane.cjs',
  'header-weather.cjs',
  'weather-special.cjs',
  'official-game-motion.cjs',
  'kraft-work-adapters.cjs',
  'optimization-wardrobe.cjs',
  'optimization-date.cjs',
  'smartphone-adapter.cjs',
  'wardrobe-wear-motion.cjs',
  'sidebar-preview-recovery.cjs',
  'wardrobe-operation-yield.cjs',
  'wardrobe-preview-loading.cjs',
  'selection-motion.cjs',
  'shop-ripple-motion.cjs',
  'official-defaults.cjs',
  'combat-focused.cjs',
  'saves-viewport.cjs',
  'kraft-work-baseline.cjs',
  'device-probe.cjs',
];

const failures: string[] = [];

function run(args: string[], prerequisite = false) {
  const start = performance.now();
  const file = args.find(a => a.startsWith('tests/'))?.slice(6);
  const label = args.join(' ');
  const deep = process.env.MOODY_DEVICE_DEPTH === 'deep';
  const timeout = file === 'device-layouts.cjs' ? (deep ? 600 : 360) : 120;
  const result = spawnSync(process.execPath, args, {
    cwd: root, timeout: timeout * 1000, killSignal: 'SIGKILL',
    env: {...process.env, SW_TEST_ENTRY: file ?? '',
      ...(group === 'smoke' ? {MOODY_DEVICE_DEPTH: 'smoke'} : {}),
      SW_RUNTIME_BUILT: file && runtime.includes(file) ? '1' : ''},
    stdio: 'inherit',
  });
  const ok = !result.error && result.status === 0;
  console.log(`${ok ? 'PASS' : 'FAIL'} ${label} (${Math.round(performance.now() - start)} ms)`);
  if (!ok) {
    console.error(result.error?.message ?? result.signal ?? `exit ${result.status}`);
    // Never exercise stale preview files after a failed build.
    if (prerequisite) throw Error('Failed to prepare ' + label);
    failures.push(label);
  }
}

const group = process.argv[2];
if (group === 'unit') {
  for (const name of unit) {
    run([...(nativeUnit.has(name) ? ['--test'] : []), 'tests/' + name]);
  }
} else if (group === 'smoke') {
  for (const name of smoke) run(['tests/' + name]);
} else if (group === 'browser' || group === 'runtime') {
  // Mutations change strings or use private esbuild plugins in each child.
  // The unmodified standalone fixture read by all 11 processes is identical.
  run(['node_modules/vite/bin/vite.js', 'build', '--outDir', 'tests/artifacts/legacy-runtime'], true);
  for (const name of runtime) run(['tests/' + name]);
  if (group === 'browser') for (const name of browser) run(['tests/' + name]);
} else if (group === 'research') {
  // The standard suite owns the shared regression tests.
  run(['tests/golden-spin-b.cjs']);
  run(['tests/golden-spin-hub.cjs']);
  run(['tests/motion-workspace.cjs']);
  run(['tests/golden-spin-hub-input.cjs']);
  run(['tests/golden-spin-hub-lifecycle.cjs']);
  run(['scripts/prepare-settings-refraction.mjs'], true);
  run(['node_modules/vue-tsc/bin/vue-tsc.js','--noEmit','-p','tsconfig.settings-refraction.json']);
  run(['node_modules/vite/bin/vite.js','build','--config','vite.settings-refraction.config.ts'], true);
  run(['scripts/check-settings-refraction.cjs']);
  run(['tests/integration-preview-pages.cjs']);
  run(['node_modules/vue-tsc/bin/vue-tsc.js','--noEmit','-p','tsconfig.evolution.json']);
  run(['node_modules/vite/bin/vite.js','build','--config','vite.evolution-weather.config.ts'], true);
  run(['tests/weather-review-pages.cjs']);
  run(['tests/evolution-weather.cjs']);
  run(['tests/evolution-weather-candidates.cjs']);
  run(['--test','tests/evolution-rain-model.test.cjs','tests/evolution-scattered-shower.test.cjs']);
  run(['tests/evolution-rain-glass.cjs']);
  run(['tests/evolution-rain-glass.cjs','--natural-trails']);
  run(['tests/evolution-rain-glass.cjs','--runoff']);
  run(['tests/evolution-weather-levels.cjs']);
  run(['tests/evolution-weather-shower.cjs']);
  run(['tests/evolution-weather-shower.cjs','--force']);
  run(['tests/evolution-weather-shower.cjs','--scatter']);
} else throw Error('Expected unit, runtime, smoke, browser or research');

if (failures.length) {
  console.error('Failed checks:\n' + failures.join('\n'));
  process.exitCode = 1;
}
