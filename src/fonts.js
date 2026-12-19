// Your fonts (Settings → Look → Fonts): one for headings, one for subheadings, one for body text.
// Tiny on purpose: it runs before the page is drawn so a font you picked is there from the first frame.
// Built-in choices and fonts on your computer are just a name, so they apply right away. Fonts from Google Fonts
// or a file you uploaded are kept in this browser (IndexedDB), so they work offline and never wait on the internet.
const LockInFonts = (()=>{
  const KEY = "lockin-fonts", DB = "lockin-fonts";
  const VARS = {head:"--font-head", sub:"--font-sub", body:"--font-body"};
  const BASE = {head:'"Plus Jakarta Sans","Inter",-apple-system,sans-serif', sub:'"Plus Jakarta Sans","Inter",-apple-system,sans-serif',
                body:'"Inter",-apple-system,BlinkMacSystemFont,"Segoe UI",sans-serif'};
  // ready-made choices that need nothing downloaded (each one falls back to something close on every computer)
  const PRESETS = {
    system:  ["Your computer's font", '-apple-system,BlinkMacSystemFont,"Segoe UI",Roboto,"Helvetica Neue",Arial,sans-serif'],
    inter:   ["Inter", '"Inter",-apple-system,sans-serif'],
    serif:   ["Serif", 'ui-serif,"New York",Charter,"Iowan Old Style",Georgia,Cambria,"Times New Roman",serif'],
    rounded: ["Rounded", 'ui-rounded,"SF Pro Rounded","Nunito","Varela Round","Arial Rounded MT Bold",sans-serif'],
    mono:    ["Typewriter", 'ui-monospace,"SF Mono",Menlo,Consolas,"Roboto Mono",monospace'],
    hand:    ["Handwritten", '"Bradley Hand","Segoe Print","Chalkboard SE","Comic Sans MS",cursive'],
  };
  const alias = slot=>"Lock In " + slot;                         // the name a stored font is loaded under
  const quote = n=>'"' + String(n).replace(/["\\]/g, "") + '"';
  const db = ()=> new Promise((res, rej)=>{ const r = indexedDB.open(DB, 1); r.onupgradeneeded = ()=>r.result.createObjectStore("files"); r.onsuccess = ()=>res(r.result); r.onerror = ()=>rej(r.error); });
  const tx = (mode, fn)=> db().then(d=>new Promise((res, rej)=>{ const t = d.transaction("files", mode), q = fn(t.objectStore("files")); t.oncomplete = ()=>res(q && q.result); t.onerror = ()=>rej(t.error); }));
  const files = {
    get: slot=>tx("readonly", s=>s.get(slot)),
    put: (slot, faces)=>tx("readwrite", s=>s.put(faces, slot)),
    del: slot=>tx("readwrite", s=>s.delete(slot)),
  };

  function read(){ try{ return JSON.parse(localStorage.getItem(KEY) || "{}") || {}; }catch(e){ return {}; } }
  function stack(slot, c){                                       // the CSS font-family for one slot, or "" for the default
    if(!c) return "";
    if(c.p && PRESETS[c.p]) return PRESETS[c.p][1];
    if(c.src==="local" && c.n) return quote(c.n) + "," + BASE[slot];
    if(c.src==="google" || c.src==="file") return quote(alias(slot)) + "," + BASE[slot];
    return "";
  }
  const loaded = {};                                             // slot → FontFace objects added to the page
  function unload(slot){ (loaded[slot] || []).forEach(f=>{ try{ document.fonts.delete(f); }catch(e){} }); delete loaded[slot]; }
  // faces = [{data: ArrayBuffer, w: "400", s: "normal", r: "U+0000-00FF,…"}]
  function addFaces(slot, faces){
    unload(slot);
    loaded[slot] = (faces || []).map(f=>{
      const d = {weight:f.w || "400", style:f.s || "normal"}; if(f.r) d.unicodeRange = f.r;
      const ff = new FontFace(alias(slot), f.data, d);
      document.fonts.add(ff); ff.load().catch(()=>{});
      return ff;
    });
  }
  // set the three CSS variables; stored fonts are read in the background and swap in a moment later
  function apply(cfg){
    cfg = cfg || read();
    const r = document.documentElement.style;
    for(const slot in VARS){
      const c = cfg[slot], st = stack(slot, c);
      if(st) r.setProperty(VARS[slot], st); else r.removeProperty(VARS[slot]);
      const stored = c && (c.src==="google" || c.src==="file");
      if(!stored){ unload(slot); continue; }
      if(loaded[slot] && loaded[slot].v===c.v) continue;          // already in the page
      files.get(slot).then(faces=>{ addFaces(slot, faces); if(loaded[slot]) loaded[slot].v = c.v; }).catch(()=>{});
    }
    return cfg;
  }
  try{ apply(); }catch(e){}
  window.addEventListener("storage", e=>{ if(e.key===KEY) try{ apply(); }catch(err){} });   // changed in another tab
  return {KEY, VARS, BASE, PRESETS, read, stack, apply, files, alias, quote};
})();
