// The individual assertions live in the scenario. Detect a suite returning early.
import assert = require('node:assert/strict');
const plan:Record<string,readonly string[]>={
 "shop-early-api.test.cjs": [
  "default-off",
  "strict-boolean",
  "repeat-identity",
  "foreign-fields",
  "reset",
  "typed-twee-resize",
  "widget-line-comment-rejected",
  "typed-twee-drift"
 ],
 "ui-runtime-compat.cjs": [
  "before-core",
  "unsupported-api",
  "core-arrives",
  "disable-restore",
  "destroy-reinject",
  "peer-preservation"
 ],
 "ui-runtime-identity.cjs": [
  "core-identity"
 ],
 "ui-runtime-inspector.cjs": [
  "privacy",
  "clipboard-export",
  "bounded-stable-events",
  "cleanup"
 ],
 "ui-runtime-surfaces.cjs": [
  "focus-escape",
  "identity-detach-form",
  "fallback-errors",
  "idempotent-destroy"
 ]
};
const entry=process.env.SW_TEST_ENTRY;
const expected=entry && Object.hasOwn(plan,entry)?plan[entry]:undefined;
const reached:string[]=[];
function checkpoint(id:string){reached.push(id)}
if(expected)process.once('beforeExit',code=>{
 if(!code)assert.deepEqual(reached,expected,entry+' did not complete the expected interactions');
});
export = {checkpoint};
