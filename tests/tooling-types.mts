import fixtureEvidence from './moody-fixture-evidence.cjs';
import renderer from '../scripts/render-state-fields.cjs';
import producer from '../component-lab/source-index.cjs';

function esmContract() {
  const fields:string[]=renderer.fields('');
  // @ts-expect-error ESM receives the same CJS parameter contract.
  renderer.fields(false);
  // @ts-expect-error ESM receives the same CJS return contract.
  const wrong:boolean=renderer.fields('');
  // @ts-expect-error CJS default interop does not invent exports.
  renderer.missing();
  return {fields,wrong};
}
void esmContract;

function sourceIndexContract(){
  const digest:string=producer.sourceIndex().snapshot.digest;
  // @ts-expect-error The CJS source-index argument is text.
  producer.sourceIndex(1);
  // @ts-expect-error The CJS digest is text.
  const wrong:number=producer.sourceIndex().snapshot.digest;
  return {digest,wrong};
}
void sourceIndexContract;

function fixtureEvidenceContract(){
 const written:boolean=fixtureEvidence.writeLayoutReport({status:'PASS',future:[]});
 const capture:Promise<void>=fixtureEvidence.captureFailure(null,{kind:'settings',error:'opaque error',snapshot:{future:[]}});
 // @ts-expect-error A layout report is a record, not a JSON string.
 fixtureEvidence.writeLayoutReport('report');
 // @ts-expect-error A page must provide the actual capture operations.
 fixtureEvidence.captureFailure({},{kind:'settings',error:null,snapshot:null});
 return {written,capture};
}
void fixtureEvidenceContract;
