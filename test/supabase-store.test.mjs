import {test} from 'node:test';
import assert from 'node:assert/strict';
import {readFile} from 'node:fs/promises';
import vm from 'node:vm';
import {randomUUID} from 'node:crypto';
const source=await readFile(new URL('../supabase-store.js',import.meta.url),'utf8');
function setup(responses=[]){
 const calls=[];const user={id:'owner-a',email:'writer@example.test',user_metadata:{display_name:'테스트 작가'}};
 const client={auth:{getSession:async()=>({data:{session:{user}}}),getUser:async()=>({data:{user}}),signInWithPassword:async args=>{calls.push(['login',args]);return {data:{user}};},signUp:async args=>{calls.push(['signup',args]);return {data:{user,session:null}};},signOut:async args=>{calls.push(['logout',args]);return {error:null};},onAuthStateChange:callback=>{client.callback=callback;return {data:{subscription:{unsubscribe(){}}}};}},from:table=>{
  const query={};calls.push(['from',table]);
  for(const method of ['select','order','insert','update','eq'])query[method]=(...args)=>{calls.push([method,...args]);return query;};
  query.maybeSingle=async()=>{const value=responses.shift();return typeof value==='function'?value(calls):value;};
  query.then=(resolve,reject)=>Promise.resolve(responses.shift()).then(resolve,reject);return query;
 }};
 const context=vm.createContext({window:{},crypto:{randomUUID}});vm.runInContext(source,context);
 return {store:context.window.createMongleStore(client),client,calls,user};
}
const payload={title:'제목',body:'원고',memo:'다음 장면',sentence:'첫 문장',kind:'seed',status:'draft',seconds:10,user_id:'forged-owner',version:999};
test('email login and display-name profile',async()=>{const {store,calls}=setup();const user=await store.signIn('writer@example.test','password');assert.equal(user.name,'테스트 작가');assert.equal(calls[0][1].email,'writer@example.test');});
test('signup keeps confirmation flow instead of pretending to be logged in',async()=>{const {store,calls}=setup();const result=await store.signUp('writer@example.test','password','닉네임','https://example.test/mongle/');assert.equal(result.needsConfirmation,true);assert.equal(result.user,null);assert.equal(calls[0][1].options.emailRedirectTo,'https://example.test/mongle/');assert.equal(calls[0][1].options.data.display_name,'닉네임');});
test('insert uses verified owner and excludes untrusted metadata',async()=>{const {store,calls}=setup([{data:{id:'doc',version:1,updated_at:'2026-12-15T00:00:00Z'}}]);await store.save('doc',0,payload,'owner-a');const inserted=calls.find(x=>x[0]==='insert')[1];assert.equal(inserted.user_id,'owner-a');assert.equal(inserted.id,'doc');assert.equal(inserted.version,undefined);assert(inserted.last_write_id);});
test('update compares version and does not permit changing ownership',async()=>{const {store,calls}=setup([{data:{id:'doc',version:4,updated_at:'2026-12-15T00:00:00Z'}}]);await store.save('doc',3,payload,'owner-a');assert(calls.some(x=>x[0]==='eq'&&x[1]==='version'&&x[2]===3));const updated=calls.find(x=>x[0]==='update')[1];assert.equal(updated.user_id,undefined);assert.equal(updated.version,undefined);});
test('stale revision reports conflict without overwriting',async()=>{const {store}=setup([{data:null,error:null},{data:{last_write_id:'different'}}]);await assert.rejects(store.save('doc',3,payload,'owner-a'),e=>e.code==='CONFLICT');});
test('a lost successful response is reconciled with the exact write ID',async()=>{const {store}=setup([{error:{status:0,message:'Network error'}},calls=>({data:{id:'doc',version:4,updated_at:'2026-12-15T00:00:00Z',last_write_id:calls.find(x=>x[0]==='update')[1].last_write_id}})]);const saved=await store.save('doc',3,payload,'owner-a');assert.equal(saved.version,4);});
test('switching accounts cannot move pending writing to another account',async()=>{const {store,calls}=setup();await assert.rejects(store.save('doc',0,payload,'different-account'),/원고를 쓰던 계정/);assert.equal(calls.some(x=>x[0]==='from'),false);});
test('failed auth prevents even attempting a database query',async()=>{const {store,client,calls}=setup();client.auth.getUser=async()=>({data:{user:null},error:{code:'invalid_credentials'}});await assert.rejects(store.list(),/이메일이나 비밀번호/);assert.equal(calls.some(x=>x[0]==='from'),false);});
test('logout clears only the current device session',async()=>{const {store,calls}=setup();await store.signOut();assert.equal(calls[0][1].scope,'local');});
test('auth failures are understandable and do not include internal server details',async()=>{const {store,client}=setup();client.auth.signInWithPassword=async()=>({error:{code:'email_not_confirmed',message:'internal details'}});await assert.rejects(store.signIn('x','y'),/가입 확인 메일/);});
