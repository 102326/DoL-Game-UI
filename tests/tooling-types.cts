import renderer = require('../scripts/render-state-fields.cjs');
import profiles = require('./device-profiles.cjs');

function rendererContract() {
  const fields:string[]=renderer.fields('const context={V:{}}; const {V}=context; V.foo;');
  // @ts-expect-error Source must be text.
  renderer.fields(12);
  // @ts-expect-error Return values are not numeric.
  const wrong:number=renderer.fields('');
  // @ts-expect-error Only implemented exports are available.
  renderer.missing();
  return {fields,wrong};
}
void rendererContract;

function deviceContract(){
  const width:number|undefined=profiles.buildCases()[0]?.viewport.width;
  // @ts-expect-error Depth is text and is validated at runtime.
  profiles.buildCases(42);
  // @ts-expect-error The device viewport width is numeric.
  const wrong:string=profiles.buildCases()[0]?.viewport.width;
  const typed:0 extends (1&ReturnType<typeof profiles.buildCases>[number]['viewport']['width'])?true:false=false;
  return {width,wrong,typed};
}
void deviceContract;
