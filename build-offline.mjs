import {readdirSync,readFileSync,writeFileSync} from 'node:fs';
import {createHash} from 'node:crypto';
const files=readdirSync('dist',{recursive:true,withFileTypes:true}).filter(f=>f.isFile()&&f.name!=='sw.js')
  .map(f=>(f.parentPath+'/'+f.name).replace(/^dist\//,'/')).sort();
const hash=createHash('sha256');
files.forEach(file=>hash.update(readFileSync('dist'+file)));
writeFileSync('dist/sw.js',`const CACHE='villa-lluvia-${hash.digest('hex').slice(0,14)}';
const files=${JSON.stringify(files)};
self.addEventListener('install',event=>event.waitUntil(caches.open(CACHE).then(c=>c.addAll(files))));
self.addEventListener('activate',event=>event.waitUntil((async()=>{
  for(const name of await caches.keys())if(name.startsWith('villa-lluvia-')&&name!==CACHE)await caches.delete(name);
  await self.clients.claim();
})()));
self.addEventListener('fetch',event=>{
  const req=event.request;
  if(req.method!=='GET'||new URL(req.url).origin!==location.origin)return;
  event.respondWith(caches.open(CACHE).then(async cache=>{
    const path=req.mode==='navigate'?'/index.html':req;
    return await cache.match(path,{ignoreSearch:true,ignoreVary:true})||fetch(req);
  }));
});\n`);
