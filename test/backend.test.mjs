import { test } from 'node:test';
import assert from 'node:assert/strict';
import { spawn } from 'node:child_process';
import { once } from 'node:events';
import { mkdtemp, readFile } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { dirname, join, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';
import { DatabaseSync } from 'node:sqlite';

const root=resolve(dirname(fileURLToPath(import.meta.url)),'..');
test('deployment assets, account isolation, safe saving, and restart persistence', {timeout:25000}, async()=>{
 const data=await mkdtemp(join(tmpdir(),'mongle-check-'));
 let child,origin;
 async function start(){
  child=spawn(process.execPath,['server.mjs'],{cwd:root,env:{...process.env,PORT:'0',HOST:'127.0.0.1',PUBLIC_ORIGIN:'http://localhost',MONGLE_DATA_DIR:data},stdio:['ignore','pipe','pipe']});
  let errors='';child.stderr.on('data',s=>errors+=s);
  await new Promise((ok,no)=>{const timer=setTimeout(()=>no(new Error(errors||'Startup timeout')),7000);child.stdout.on('data',text=>{const match=String(text).match(/LISTEN_PORT=(\d+)/);if(match){origin='http://127.0.0.1:'+match[1];clearTimeout(timer);ok();}});child.once('error',no);child.once('exit',code=>{if(code){clearTimeout(timer);no(new Error(errors));}});});
 }
 async function stop(){if(child&&child.exitCode===null){const exited=once(child,'exit');child.kill();await exited;}}
 async function call(path,method='GET',payload,cookie,source='http://localhost'){
  const response=await fetch(origin+path,{method,headers:{...(payload!==undefined?{'Content-Type':'application/json'}:{}),...(method==='GET'?{}:{Origin:source}),...(cookie?{Cookie:cookie}:{})},body:payload===undefined?undefined:JSON.stringify(payload)});
  const type=response.headers.get('content-type')||'';
  return {status:response.status,data:type.includes('application/json')?await response.json():await response.text(),cookie:response.headers.get('set-cookie')};
 }
 try{
  await start();
  assert.equal((await call('/')).status,200);
  assert.match((await call('/')).data,/src="config.js"/);
  assert.match((await call('/config.js')).data,/backendAvailable: true/);
  assert.match(await readFile(join(root,'config.js'),'utf8'),/backendAvailable: false/);
  assert.equal((await call('/healthz')).data.ok,true);
  assert.equal((await call('/server.mjs')).status,404);
  assert.equal((await call('/data/mongle.sqlite')).status,404);
  assert.equal((await call('/api/drafts')).status,401);
  const password='test-only-password-912';
  const a=await call('/api/auth/register','POST',{name:'검증 작가 A',password});assert.equal(a.status,200);assert.match(a.cookie,/HttpOnly; SameSite=Strict/);const cookieA=a.cookie.split(';')[0];
  assert.equal((await call('/api/auth/register','POST',{name:'검증 작가 A',password})).status,409);
  assert.equal((await call('/api/auth/login','POST',{name:'검증 작가 A',password:'incorrect-password'})).status,401);
  const b=await call('/api/auth/register','POST',{name:'검증 작가 B',password});assert.equal(b.status,200);const cookieB=b.cookie.split(';')[0];
  const payload={title:'테스트 원고',body:'어제의 편지가 도착했다.',memo:'봉투를 여는 장면',sentence:'어제의 편지가 도착했다.',kind:'seed',status:'draft',seconds:10};
  const created=await call('/api/drafts','POST',payload,cookieA);assert.equal(created.status,201);const id=created.data.draft.id;
  assert.equal((await call('/api/drafts','GET',undefined,cookieB)).data.drafts.length,0);
  assert.equal((await call('/api/drafts/'+id,'PUT',{...payload,version:1},cookieB)).status,404);
  assert.equal((await call('/api/drafts/'+id,'PUT',{...payload,body:'수정한 원고',version:1},cookieA)).status,200);
  assert.equal((await call('/api/drafts/'+id,'PUT',{...payload,version:1},cookieA)).status,409);
  assert.equal((await call('/api/drafts','POST',payload,cookieA,'https://other.example')).status,403);
  assert.equal((await call('/api/drafts','POST',null,cookieA)).status,400);
  assert.equal((await call('/api/auth/logout','POST',{},cookieA)).status,200);
  assert.equal((await call('/api/me','GET',undefined,cookieA)).status,401);
  await stop();await start();
  const login=await call('/api/auth/login','POST',{name:'검증 작가 A',password});assert.equal(login.status,200);
  const restored=await call('/api/drafts','GET',undefined,login.cookie.split(';')[0]);assert.equal(restored.data.drafts[0].body,'수정한 원고');assert.equal(restored.data.drafts[0].memo,'봉투를 여는 장면');
  const db=new DatabaseSync(join(data,'mongle.sqlite'));
  try{const account=db.prepare('SELECT * FROM users LIMIT 1').get();assert.notEqual(account.password_hash,password);assert.equal(account.password_hash.length,128);assert.equal(db.prepare('SELECT count(*) AS n FROM sessions WHERE token_hash=?').get(login.cookie.split(';')[0].split('=')[1]).n,0);}finally{db.close();}
 }finally{await stop();}
});
