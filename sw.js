/* KP's Biblical History Explorer offline support.
   (Cache names still start with chaqar-, the app's first name, so books saved for offline stay saved.)
   shell: the app itself, served from cache at once and refreshed in the background.
   data:  Bible texts, dictionary, interlinear. Static, so cache-first; kept for good.
   ext:   images and map tiles from other sites. Cache-first, trimmed to the newest MAX_EXT. */
const V='v12';
const SHELL='chaqar-shell-'+V, DATA='chaqar-data', EXT='chaqar-ext', MAX_EXT=900;
const SHELL_FILES=['./','index.html','app.css','manifest.json','meta.js','icon.svg','icon-180.png','icon-192.png','icon-512.png',
 'vendor/maplibre-gl.css','vendor/maplibre-gl.js','vendor/astronomy.js','vendor/three.js',
 'js/core.js','js/issues.js','js/catalog.js','js/history.js','js/read.js','js/words.js','js/context.js','js/map.js','js/codes.js','js/sky.js',
 'js/patterns.js','js/tree.js','js/tree3d.js','js/lineage-data.js','js/lineage.js','js/measure.js','js/library.js','js/offline.js','js/stage.js','js/stand.js','js/tower.js','js/walk.js','js/threads.js','js/column.js','js/city.js','js/flood.js','js/glass.js','js/copper.js','js/story-data.js','js/story.js','js/hub.js','js/listen.js','js/listen-text.js','js/listen-worker.js','js/guide.js','vendor/ort/ort.wasm.min.js','vendor/ort/ort-wasm-simd-threaded.mjs',
 'data/3d/relief.jpg','data/3d/relief.bin','data/3d/threads.bin','data/3d/ground/olives.bin','data/3d/t-stand.jpg','data/3d/t-tower.jpg','data/3d/t-tab.jpg','data/3d/t-tem.jpg','data/3d/t-ark.jpg','data/3d/t-threads.jpg','data/3d/t-cyl.jpg','data/3d/t-city.jpg','data/3d/t-flood.jpg','data/3d/t-story.jpg','data/3d/t-copper.jpg','data/3d/t-glass.jpg',
 /* small data every tab needs */
 'data/hebmap.json','data/places.json','data/sky.json','data/succession.json','data/paintings.json','data/variants.json','data/manuscripts.json','data/tree3d.json','data/books.json','data/kjvwords.json'];

self.addEventListener('install',e=>{
  e.waitUntil(caches.open(SHELL).then(c=>Promise.all(SHELL_FILES.map(f=>c.add(new Request(f,{cache:'reload'})).catch(()=>{})))).then(()=>self.skipWaiting()));
});
self.addEventListener('activate',e=>{
  e.waitUntil((async()=>{ const old=(await caches.keys()).filter(k=>k.startsWith('chaqar-shell-')&&k!==SHELL);
    await Promise.all(old.map(k=>caches.delete(k))); await self.clients.claim();
    /* coming from an older version: reload the open page once, so the new one shows without closing the app */
    if(old.length) for(const c of await self.clients.matchAll({type:'window'})) if(!new URL(c.url).pathname.includes('/classic/')&&!await busy(c)) c.navigate(c.url).catch(()=>{});
  })());
});

/* never reload a page that is reading someone to sleep */
const busy=c=>new Promise(r=>{const m=new MessageChannel(); m.port1.onmessage=e=>r(!!e.data); setTimeout(()=>r(false),1500); try{c.postMessage('busy?',[m.port2])}catch(e){r(false)}});

async function trim(){const c=await caches.open(EXT), ks=await c.keys(); for(let i=0;i<ks.length-MAX_EXT;i++) await c.delete(ks[i])}

self.addEventListener('fetch',e=>{
  const req=e.request; if(req.method!=='GET') return;
  const u=new URL(req.url);
  if(u.origin===location.origin){
    const p=u.pathname;
    if(p.includes('/classic/')) return; /* the version before the 3D views looks after itself */
    if(p.includes('/data/')&&!SHELL_FILES.some(f=>f.startsWith('data/')&&p.endsWith(f))){
      /* cache-first */
      e.respondWith(caches.open(DATA).then(async c=>{const hit=await c.match(req,{ignoreSearch:true}); if(hit) return hit;
        const r=await fetch(req); if(r.ok) c.put(req,r.clone()); return r}));
      return;
    }
    /* stale-while-revalidate for the app shell */
    e.respondWith(caches.open(SHELL).then(async c=>{
      const key=req.mode==='navigate'?'index.html':req;
      const hit=await c.match(key,{ignoreSearch:true});
      const net=fetch(req).then(r=>{if(r.ok) c.put(key,r.clone()); return r}).catch(()=>hit);
      if(hit){e.waitUntil(net.catch(()=>{})); return hit}
      return net;
    }));
    return;
  }
  /* other sites: images and map tiles */
  const dest=req.destination;
  if(dest==='image'||/tile|arcgisonline|amazonaws|wikimedia|wikipedia/.test(u.hostname+u.pathname)){
    e.respondWith(caches.open(EXT).then(async c=>{const hit=await c.match(req); if(hit) return hit;
      try{const r=await fetch(req); if(r.ok||r.type==='opaque'){c.put(req,r.clone()); e.waitUntil(trim())} return r}
      catch(err){return hit||Response.error()}}));
  }
});
