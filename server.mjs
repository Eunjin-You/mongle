import http from 'node:http';
import { readFile, mkdir } from 'node:fs/promises';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { randomBytes, randomUUID, scrypt as scryptCallback, timingSafeEqual, createHash } from 'node:crypto';
import { promisify } from 'node:util';
import { DatabaseSync } from 'node:sqlite';

const root = dirname(fileURLToPath(import.meta.url));
const dataDir = process.env.MONGLE_DATA_DIR || join(root, 'data');
await mkdir(dataDir, { recursive: true });
const db = new DatabaseSync(join(dataDir, 'mongle.sqlite'));
db.exec(`PRAGMA journal_mode=WAL; PRAGMA foreign_keys=ON;
 CREATE TABLE IF NOT EXISTS users(id TEXT PRIMARY KEY, name TEXT NOT NULL, name_key TEXT UNIQUE NOT NULL, salt TEXT NOT NULL, password_hash TEXT NOT NULL);
 CREATE TABLE IF NOT EXISTS sessions(token_hash TEXT PRIMARY KEY, user_id TEXT NOT NULL REFERENCES users(id), expires INTEGER NOT NULL);
 CREATE TABLE IF NOT EXISTS drafts(id TEXT PRIMARY KEY, user_id TEXT NOT NULL REFERENCES users(id), payload TEXT NOT NULL, version INTEGER NOT NULL DEFAULT 1, updated INTEGER NOT NULL);
 CREATE INDEX IF NOT EXISTS drafts_owner ON drafts(user_id,updated);`);
const scrypt = promisify(scryptCallback);
const tokenHash = value => createHash('sha256').update(value).digest('hex');
const cookieName = 'mongle_session';
const sessionAge = 7 * 86400;
const port = Number(process.env.PORT || 4317);
const publicOrigin = new URL(process.env.PUBLIC_ORIGIN || process.env.RENDER_EXTERNAL_URL || `http://localhost:${port}`).origin;
const secure = publicOrigin.startsWith('https:');
const limits = new Map();
const dummySalt = randomBytes(16).toString('hex');
const dummyHash = await scrypt('unavailable-account', dummySalt, 64);
const fail = (status, message) => { throw Object.assign(new Error(message), { status }); };
function json(res, status, data, headers = {}) {
 res.writeHead(status, { 'Content-Type': 'application/json; charset=utf-8', 'Cache-Control': 'no-store', ...headers });
 res.end(JSON.stringify(data));
}
async function body(req) {
 if (!req.headers['content-type']?.startsWith('application/json')) fail(415, 'JSON 요청이 필요해요.');
 let size = 0, chunks = [];
 for await (const chunk of req) { size += chunk.length; if (size > 400000) fail(413, '한 번에 저장할 수 있는 길이를 넘었어요.'); chunks.push(chunk); }
 try { const value=JSON.parse(Buffer.concat(chunks).toString('utf8'));if(!value||typeof value!=='object'||Array.isArray(value))fail(400,'요청을 읽지 못했어요.');return value; } catch { fail(400, '요청을 읽지 못했어요.'); }
}
function session(req) {
 const token = req.headers.cookie?.split(';').map(s => s.trim()).find(s => s.startsWith(cookieName + '='))?.slice(cookieName.length + 1);
 if (!token || !/^[a-f0-9]{64}$/.test(token)) return null;
 return db.prepare('SELECT users.id,users.name FROM sessions JOIN users ON users.id=sessions.user_id WHERE token_hash=? AND expires>?').get(tokenHash(token), Date.now());
}
function setSession(userId) {
 const token = randomBytes(32).toString('hex');
 db.prepare('DELETE FROM sessions WHERE expires<=?').run(Date.now());
 db.prepare('INSERT INTO sessions VALUES(?,?,?)').run(tokenHash(token), userId, Date.now() + sessionAge * 1000);
 return `${cookieName}=${token}; HttpOnly; SameSite=Strict; Path=/; Max-Age=${sessionAge}${secure ? '; Secure' : ''}`;
}
function validateDraft(input) {
 const result = {};
 for (const [field, max] of Object.entries({ title:120, body:100000, memo:1000, sentence:1000, kind:20, status:20 })) {
  if (typeof input[field] !== 'string' || input[field].length > max) fail(400, '원고의 형식이나 길이를 확인해주세요.');
  result[field] = input[field];
 }
 if (!['seed','scene','continue'].includes(result.kind) || !['draft','finished'].includes(result.status)) fail(400, '원고 상태를 확인해주세요.');
 if (!Number.isSafeInteger(input.seconds) || input.seconds < 0 || input.seconds > 10000000) fail(400, '집필 시간을 확인해주세요.');
 result.seconds = input.seconds;
 return result;
}
function present(row) { return { ...JSON.parse(row.payload), id:row.id, version:row.version, updated:row.updated }; }
const assets = new Map([['/', ['index.html','text/html']], ['/index.html',['index.html','text/html']], ['/style.css',['style.css','text/css']], ['/app.js',['app.js','text/javascript']]]);
const server = http.createServer(async (req,res) => {
 res.setHeader('X-Content-Type-Options','nosniff');
 res.setHeader('Referrer-Policy','same-origin');
 res.setHeader('X-Frame-Options','DENY');
 try {
  const path = new URL(req.url, publicOrigin).pathname;
  if(path==='/healthz'&&req.method==='GET'){db.prepare('SELECT 1').get();json(res,200,{ok:true});return;}
  if(path==='/config.js'&&req.method==='GET'){
   res.writeHead(200,{'Content-Type':'text/javascript; charset=utf-8','Cache-Control':'no-store'});
   res.end('window.MONGLE_CONFIG = { backendAvailable: true };');return;
  }
  if (!path.startsWith('/api/')) {
   if (req.method !== 'GET' || !assets.has(path)) fail(404,'찾을 수 없는 페이지예요.');
   const [file,type] = assets.get(path);res.writeHead(200,{'Content-Type':type+'; charset=utf-8','Cache-Control':'no-cache'});res.end(await readFile(join(root,file)));return;
  }
  if (!['GET','POST','PUT'].includes(req.method)) fail(405,'지원하지 않는 요청이에요.');
  if (req.method !== 'GET' && req.headers.origin !== publicOrigin) fail(403,'이 작업실에서 보낸 요청만 저장할 수 있어요.');
  if (path === '/api/auth/register' || path === '/api/auth/login') {
   if (req.method !== 'POST') fail(405,'POST 요청이 필요해요.');
   const ip = req.socket.remoteAddress;
   const now = Date.now();
   for (const [key,val] of limits) if (val.until <= now) limits.delete(key);
   const limit = limits.get(ip) || { count:0, until:now + 15*60000 }; limits.set(ip,limit);
   if (++limit.count > 25) fail(429,'시도가 많아요. 15분 뒤 다시 시도해주세요.');
   const input = await body(req);
   const name = typeof input.name==='string' ? input.name.normalize('NFC').trim() : '';
   const password = input.password;
   if (name.length < 2 || name.length > 24 || !/^[\p{L}\p{N}_ -]+$/u.test(name)) fail(400,'이름은 글자·숫자·공백·밑줄·하이픈으로 2~24자 입력해주세요.');
   if (typeof password !== 'string' || password.length < 8 || password.length > 128) fail(400,'비밀번호는 8~128자로 입력해주세요.');
   const nameKey = name.toLowerCase();
   let user = db.prepare('SELECT * FROM users WHERE name_key=?').get(nameKey);
   if (path.endsWith('/register')) {
    if (user) fail(409,'이미 사용 중인 이름이에요. 다른 이름을 골라주세요.');
    const salt = randomBytes(16).toString('hex');
    const hash = await scrypt(password,salt,64);
    user = {id:randomUUID(), name};
    try { db.prepare('INSERT INTO users VALUES(?,?,?,?,?)').run(user.id,name,nameKey,salt,hash.toString('hex')); }
    catch(e) { if (e.errcode===2067 || e.code?.includes('CONSTRAINT')) fail(409,'이미 사용 중인 이름이에요.');throw e; }
   } else {
    const hash = await scrypt(password,user?.salt || dummySalt,64);
    if (!timingSafeEqual(hash,user ? Buffer.from(user.password_hash,'hex') : dummyHash) || !user) fail(401,'이름이나 비밀번호가 맞지 않아요.');
   }
   json(res,200,{ user:{ id:user.id,name:user.name } },{'Set-Cookie':setSession(user.id)});return;
  }
  const user = session(req);
  if (!user) fail(401,'다시 로그인해주세요. 입력 중인 글은 이 화면에 남아 있어요.');
  if (path === '/api/me' && req.method === 'GET') { json(res,200,{user});return; }
  if (path === '/api/auth/logout' && req.method === 'POST') {
   const token = req.headers.cookie.split(';').map(s=>s.trim()).find(s=>s.startsWith(cookieName+'=')).slice(cookieName.length+1);
   db.prepare('DELETE FROM sessions WHERE token_hash=?').run(tokenHash(token));
   json(res,200,{ok:true},{'Set-Cookie':`${cookieName}=; HttpOnly; SameSite=Strict; Path=/; Max-Age=0${secure?'; Secure':''}`});return;
  }
  if (path === '/api/drafts' && req.method === 'GET') {
   json(res,200,{drafts:db.prepare('SELECT * FROM drafts WHERE user_id=? ORDER BY updated DESC').all(user.id).map(present)});return;
  }
  if (path === '/api/drafts' && req.method === 'POST') {
   const payload = validateDraft(await body(req));
   const id = randomUUID(), updated = Date.now();
   db.prepare('INSERT INTO drafts VALUES(?,?,?,?,?)').run(id,user.id,JSON.stringify(payload),1,updated);
   json(res,201,{draft:{...payload,id,version:1,updated}});return;
  }
  if (/^\/api\/drafts\/[a-f0-9-]{36}$/.test(path) && req.method === 'PUT') {
   const input = await body(req), payload = validateDraft(input), id = path.split('/').pop(), updated = Date.now();
   const existing = db.prepare('SELECT version FROM drafts WHERE id=? AND user_id=?').get(id,user.id);
   if (!existing) fail(404,'원고를 찾지 못했어요.');
   if (input.version !== existing.version) fail(409,'다른 창에서 글이 바뀌었어요. 현재 글을 복사해 둔 뒤 새로고침해주세요.');
   db.prepare('UPDATE drafts SET payload=?,version=version+1,updated=? WHERE id=? AND user_id=?').run(JSON.stringify(payload),updated,id,user.id);
   json(res,200,{draft:{...payload,id,version:existing.version+1,updated}});return;
  }
  fail(404,'찾을 수 없는 요청이에요.');
 } catch(error) {
  if (!res.headersSent) json(res,error.status || 500,{error:error.status ? error.message : '저장하지 못했어요. 잠시 후 다시 시도해주세요.'});
 }
});
server.listen(port,process.env.HOST || '127.0.0.1',()=>console.log(`Mongle: ${publicOrigin}\nLISTEN_PORT=${server.address().port}`));
function stop(){server.close(()=>{db.close();process.exit(0);});}
process.on('SIGTERM',stop);process.on('SIGINT',stop);
