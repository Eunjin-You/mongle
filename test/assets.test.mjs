import {test} from 'node:test';
import assert from 'node:assert/strict';
import {readFile} from 'node:fs/promises';
import {createHash} from 'node:crypto';
test('entrypoint versions every app asset to avoid mixing old config and new login code',async()=>{
 const html=await readFile(new URL('../index.html',import.meta.url),'utf8');
 for(const file of ['style.css','config.js','supabase-store.js','app.js']){
  const content=await readFile(new URL('../'+file,import.meta.url));
  const hash=createHash('sha256').update(content).digest('hex').slice(0,12);
  assert(html.includes(file+'?v='+hash),file+' content changed: update its entrypoint version');
 }
});
