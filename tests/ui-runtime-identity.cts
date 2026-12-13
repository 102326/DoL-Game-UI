export {};
// Core identity is independent from the complete compatibility behavior sequence.
process.argv.push('--group=identity');
require('./ui-runtime.cjs');
