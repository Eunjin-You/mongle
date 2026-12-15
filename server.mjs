// Local preview only. Supabase provides production auth and storage.
import http from 'node:http';
import { readFile } from 'node:fs/promises';
import { dirname,join } from 'node:path';
import { fileURLToPath } from 'node:url';
const root=dirname(fileURLToPath(import.meta.url));
const files=new Map([['/',['index.html','text/html']],['/index.html',['index.html','text/html']],['/app.js',['app.js','text/javascript']],['/supabase-store.js',['supabase-store.js','text/javascript']],['/config.js',['config.js','text/javascript']],['/style.css',['style.css','text/css']],['/assets/mongle-cloud.svg',['assets/mongle-cloud.svg','image/svg+xml']],['/assets/mongle-rabbit.svg',['assets/mongle-rabbit.svg','image/svg+xml']]]);
for(const pose of ['thinking','profile','happy','reading'])files.set('/assets/mongle-rabbit-'+pose+'.svg',['assets/mongle-rabbit-'+pose+'.svg','image/svg+xml']);
const server=http.createServer(async(req,res)=>{
 const asset=files.get(new URL(req.url,'http://localhost').pathname);
 if(req.method!=='GET'||!asset){res.writeHead(404);res.end('Not found');return;}
 try{const content=await readFile(join(root,asset[0]));res.writeHead(200,{'Content-Type':asset[1]+'; charset=utf-8','Cache-Control':'no-cache','X-Content-Type-Options':'nosniff'});res.end(content);}catch{res.writeHead(500);res.end('Preview unavailable');}
});
server.listen(Number(process.env.PORT||4317),'127.0.0.1',()=>console.log('Mongle: http://localhost:'+server.address().port));
process.on('SIGTERM',()=>server.close(()=>process.exit(0)));
