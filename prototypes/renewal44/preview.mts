// Run with Node from this checkout. Only the generated page is needed for offline review.
import {buildSync} from 'esbuild';
import {mkdirSync,readFileSync,writeFileSync} from 'node:fs';
import {join,resolve} from 'node:path';
const dir=import.meta.dirname;
const out=resolve(dir,'../../tests/artifacts/renewal44');
const read=(path:string)=>readFileSync(join(dir,path),'utf8');
const {outputFiles}=buildSync({entryPoints:[join(dir,'main.ts')],bundle:true,write:false,format:'iife',target:'es2022'});
const html=read('index.html')
 .replace('<link rel="stylesheet" href="style.css">',()=>'<style>'+read('style.css')+'</style>')
 .replace('<script type="module" src="./main.ts"></script>',()=>'<script>'+outputFiles[0]!.text+'</script>');
mkdirSync(out,{recursive:true});
writeFileSync(join(out,'review.html'),html);
