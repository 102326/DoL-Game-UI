// Include the failing scenario in CI logs without wrapping assertions or the module loader.
async function runCase<T>(label:string,fn:()=>Promise<T>|T):Promise<T>{
 try{return await fn()}catch(error){console.error('Failed scenario:',label);throw error}
}
function caseCheckpoint(name:string){console.log('Reached:',name);return name}
export = {runCase,caseCheckpoint,withCaseScope:runCase};
