// Offline copy of the app. Online, everything comes from the network; the copy only answers without one.
// It holds program files only, never progress: that stays in localStorage.
// Named after the folder: another app on the same host must not share or delete it.
const CACHE='tracker-shell:'+self.registration.scope;
const UNNAMED=['gate.png','icon-192.png','icon-512.png','icon-maskable.png'];

// The first eight characters of the SHA-1, as in the ?v= of the page.
async function digest(res){
  const hash=await crypto.subtle.digest('SHA-1',await res.arrayBuffer());
  return [...new Uint8Array(hash).slice(0,4)].map(b=>b.toString(16).padStart(2,'0')).join('');
}

// A new page is stored only after all files it names, so the offline copy never mixes two versions.
async function store(page){
  const html=await page.clone().text();
  const named=[...html.matchAll(/(?:src|href)="([\w-]+\.(?:js|css|png|webmanifest)(?:\?v=\w+)?)"/g)].map(m=>m[1]);
  const files=[...new Set([...named,...UNNAMED])];
  const cache=await caches.open(CACHE);
  const loaded=await Promise.all(files.map(async url=>{
    if(url.includes('?v=')&&await cache.match(url))return null;
    const res=await fetch(url,{cache:'no-cache'});
    if(!res.ok)throw new Error(url+' '+res.status);
    // The host ignores ?v=, so right after a release an old address can answer with new content.
    const version=url.split('?v=')[1];
    if(version&&await digest(res.clone())!==version)throw new Error(url+' is another version');
    return [url,res];
  }));
  for(const entry of loaded)if(entry)await cache.put(...entry);
  await cache.put('./',page);
  const keep=new Set(['./',...files].map(url=>new URL(url,self.registration.scope).href));
  for(const key of await cache.keys())if(!keep.has(key.url))await cache.delete(key);
}

// One update at a time: two tabs loading different releases must not delete each other's files.
let queue=Promise.resolve();
function keep(page){
  const job=queue.then(()=>store(page));
  queue=job.catch(()=>{});
  return job;
}

self.addEventListener('install',e=>{
  self.skipWaiting();
  e.waitUntil(fetch('./',{cache:'no-cache'}).then(res=>{
    if(!res.ok)throw new Error('page '+res.status);
    return keep(res);
  }));
});
self.addEventListener('activate',e=>e.waitUntil(self.clients.claim()));
self.addEventListener('fetch',e=>{
  const req=e.request,scope=self.registration.scope;
  if(req.method!=='GET'||!req.url.startsWith(scope))return;
  const path=req.url.split(/[?#]/)[0];
  if(req.mode==='navigate'&&(path===scope||path===scope+'index.html')){
    const copy=()=>caches.match('./',{cacheName:CACHE});
    e.respondWith(fetch(req).then(async res=>{
      if(!res.ok)return await copy()||res;
      e.waitUntil(keep(res.clone()).catch(()=>{}));
      return res;
    },async()=>await copy()||Response.error()));
    return;
  }
  e.respondWith(fetch(req).catch(async()=>await caches.match(req,{cacheName:CACHE})||Response.error()));
});
