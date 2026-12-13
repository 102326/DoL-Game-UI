export {};
// Independently reported legacy runtime contract, portable browser selection.
process.argv.push('--group=compat');
require('./ui-runtime.cjs');
