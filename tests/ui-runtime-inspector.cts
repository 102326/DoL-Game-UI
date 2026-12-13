export {};
// Independently reported legacy runtime contract, portable browser selection.
process.argv.push('--group=inspector');
require('./ui-runtime.cjs');
