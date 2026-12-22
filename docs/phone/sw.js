// Keeps a copy of the app's own files, so it opens right away and works without internet. Your planner isn't in here.
const CACHE = "lockin-phone-1", FILES = ["./", "phone.css", "phone.js", "../clockface.js", "../star.svg", "icon-180.png"];
self.addEventListener("install", e=>{ e.waitUntil(caches.open(CACHE).then(c=>c.addAll(FILES)).then(()=>self.skipWaiting())); });
self.addEventListener("activate", e=>{ e.waitUntil(caches.keys().then(ks=>Promise.all(ks.filter(k=>k.startsWith("lockin-phone-") && k!==CACHE).map(k=>caches.delete(k)))).then(()=>self.clients.claim())); });
self.addEventListener("fetch", e=>{
  const u = new URL(e.request.url);
  if(e.request.method!=="GET" || u.origin!==location.origin) return;           // Google always goes straight to the network
  e.respondWith(caches.open(CACHE).then(async c=>{
    const key = e.request.mode==="navigate" ? "./" : e.request, had = await c.match(key);
    const get = fetch(e.request, {cache:"no-cache"}).then(r=>{ if(r.ok && had) c.put(key, r.clone()); return r; });
    if(!had) return get;
    e.waitUntil(get.catch(()=>{})); return had;                                 // the saved copy now, the newest one next time
  }));
});
