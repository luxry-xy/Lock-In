// Settings → Look → Fonts: the three rows (headings, subheadings, body text) and the ways to add a font.
// fonts.js does the actual applying; this file only runs once Settings is opened.
const LockInFontsUI = (()=>{
  const F = LockInFonts, $ = id=>document.getElementById(id);
  const ROWS = [
    ["head", "Headings", "Today's plan"],
    ["sub",  "Subheadings", "Coming up this week"],
    ["body", "Body text", "Math hw 5-6 is due Friday. Start with the hard problems."],
  ];
  const MAX = 8 * 1024 * 1024;                                    // per font, so one huge file can't fill up the browser
  let pendingSlot = null, busy = false;

  const msg = (t, bad)=>{ const m = $("fontMsg"); if(m){ m.textContent = t || ""; m.classList.toggle("bad", !!bad); } };
  const save = cfg=>{ try{ localStorage.setItem(F.KEY, JSON.stringify(cfg)); }catch(e){} F.apply(cfg); };
  const esc = s=>String(s).replace(/[&<>"']/g, c=>({"&":"&amp;","<":"&lt;",">":"&gt;",'"':"&quot;","'":"&#39;"}[c]));
  const where = c=>c.src==="google" ? "from Google Fonts" : c.src==="file" ? "your file" : "on your computer";

  function render(){
    const box = $("fontRows"); if(!box) return;
    const cfg = F.read();
    box.innerHTML = ROWS.map(([slot, label, sample])=>{
      const c = cfg[slot], dflt = slot==="sub" ? "Same as headings" : "Lock In default";
      const custom = c && c.n ? `<option value="custom" selected>${esc(c.n)} (${where(c)})</option>` : "";
      return `<div class="font-row" data-slot="${slot}">
        <div class="fr-top"><span class="fr-label">${label}</span>
          <select class="fr-pick" aria-label="${label} font">
            <option value=""${!c ? " selected" : ""}>${dflt}</option>
            ${Object.entries(F.PRESETS).map(([k, [name]])=>`<option value="p:${k}"${c && c.p===k ? " selected" : ""}>${name}</option>`).join("")}
            ${custom}
            <option value="type">Type a font name…</option>
            <option value="file">Upload a font file…</option>
          </select></div>
        <div class="fr-type" hidden>
          <input class="fr-name" placeholder="e.g. Lora, Poppins, Space Grotesk" autocomplete="off" spellcheck="false">
          <button class="primary mini fr-use" type="button">Use it</button>
          <button class="ghost mini fr-cancel" type="button">Cancel</button></div>
        <div class="fr-sample fr-${slot}">${esc(sample)}</div>
      </div>`;
    }).join("");
    preview();
  }
  // each sample is drawn in what that slot will look like (subheadings follow headings unless they have their own)
  function preview(){
    ROWS.forEach(([slot])=>{
      const el = document.querySelector(`#fontRows .fr-${slot}`); if(!el) return;
      el.style.fontFamily = `var(${F.VARS[slot]})`;
    });
  }

  function setSlot(slot, c){ const cfg = F.read(); if(c) cfg[slot] = c; else delete cfg[slot]; save(cfg); render(); }

  // ----- typing a name: on your computer first (nothing to download), then Google Fonts -----
  function installed(name){
    const cv = document.createElement("canvas").getContext("2d"), txt = "mmmmmmmmmlli1WQ@#&";
    return ["monospace", "serif", "sans-serif"].some(base=>{
      cv.font = `72px ${base}`; const a = cv.measureText(txt).width;
      cv.font = `72px ${F.quote(name)}, ${base}`; return cv.measureText(txt).width !== a;
    });
  }
  // Google Fonts sends one small file per alphabet; we keep the Latin ones (or all of them for fonts with no Latin)
  async function fromGoogle(name){
    const fam = encodeURIComponent(name).replace(/%20/g, "+");
    // (the older css API simply skips weights a font doesn't have, so one request is enough)
    const r = await fetch(`https://fonts.googleapis.com/css?family=${fam}:400,500,600,700&display=swap`).catch(()=>null);
    if(!r || !r.ok) return null;
    const css = await r.text();
    const blocks = [...css.matchAll(/(?:\/\*\s*([\w-]+)\s*\*\/\s*)?@font-face\s*\{([^}]*)\}/g)].map(m=>{
      const b = m[2], get = re=>(b.match(re) || [])[1];
      return {sub:m[1] || "", url:get(/src:\s*url\(([^)]+)\)/), w:(get(/font-weight:\s*([^;]+)/) || "400").trim(),
              s:(get(/font-style:\s*([^;]+)/) || "normal").trim(), r:(get(/unicode-range:\s*([^;]+)/) || "").trim()};
    }).filter(b=>b.url && /^https:\/\/fonts\.gstatic\.com\//.test(b.url));
    let keep = blocks.filter(b=>b.sub==="latin" || b.sub==="latin-ext" || !b.sub);
    if(!keep.length) keep = blocks;
    keep = keep.slice(0, 24);
    if(!keep.length) return null;
    const cache = {};
    const faces = [];
    for(const b of keep){
      cache[b.url] = cache[b.url] || fetch(b.url).then(r=>r.ok ? r.arrayBuffer() : null);
      const data = await cache[b.url]; if(!data) continue;
      faces.push({data, w:b.w, s:b.s, r:b.r});
    }
    return faces.length ? faces : null;
  }
  async function useName(slot, raw){
    const name = raw.trim().replace(/\s+/g, " ").replace(/["\\;{}<>]/g, "");
    if(!name){ msg("Type the name of a font first.", true); return false; }
    // the same name as a built-in choice? just use that
    const pre = Object.entries(F.PRESETS).find(([, [n]])=>n.toLowerCase()===name.toLowerCase());
    if(pre){ setSlot(slot, {p:pre[0]}); msg(""); return true; }
    if(installed(name)){ setSlot(slot, {n:name, src:"local"}); msg(`Using ${name}, from your computer.`); return true; }
    msg(`Looking for ${name} on Google Fonts…`);
    const faces = await fromGoogle(name).catch(()=>null);
    if(!faces){ msg(`Couldn't find "${name}" on your computer or on Google Fonts. Check the spelling (like "Open Sans"), or upload the font file.`, true); return false; }
    await F.files.put(slot, faces);
    const kb = Math.round(faces.reduce((a, f)=>a + f.data.byteLength, 0) / 1024);
    setSlot(slot, {n:name, src:"google", v:Date.now()});
    msg(`Using ${name} from Google Fonts. It's saved in Lock In (${kb} KB), so it works offline too.`);
    return true;
  }

  // ----- uploading files: pick one, or a few (like Regular + Bold) -----
  const WEIGHTS = [[/thin|hairline/i, "100"], [/extra-?light|ultra-?light/i, "200"], [/light/i, "300"], [/medium/i, "500"],
                   [/semi-?bold|demi-?bold/i, "600"], [/extra-?bold|ultra-?bold/i, "800"], [/black|heavy/i, "900"], [/bold/i, "700"]];
  function guess(fileName){
    const base = fileName.replace(/\.(woff2?|ttf|otf)$/i, "");
    const variable = /variable|\bvf\b|\[.*wght.*\]/i.test(base);
    const w = variable ? "100 900" : ((WEIGHTS.find(([re])=>re.test(base)) || [0, "400"])[1]);
    const s = /italic|oblique/i.test(base) ? "italic" : "normal";
    const name = base.replace(/\[.*\]/g, "").replace(/[-_ ]?(variable|vf|thin|hairline|extra-?light|ultra-?light|light|regular|book|normal|medium|semi-?bold|demi-?bold|extra-?bold|ultra-?bold|bold|black|heavy|italic|oblique)+$/gi, "")
      .replace(/[-_]+/g, " ").replace(/([a-z])([A-Z])/g, "$1 $2").trim() || "My font";
    return {w, s, name};
  }
  async function useFiles(slot, list){
    const picked = [...list].filter(f=>/\.(woff2?|ttf|otf)$/i.test(f.name));
    if(!picked.length){ msg("That isn't a font file. Lock In can use .woff2, .woff, .ttf and .otf files.", true); return; }
    const faces = []; let name = "";
    for(const f of picked.slice(0, 12)){
      if(f.size > MAX){ msg(`${f.name} is too big (over 8 MB).`, true); return; }
      const data = await f.arrayBuffer(), g = guess(f.name);
      try{ await new FontFace("Lock In check", data).load(); }
      catch(e){ msg(`${f.name} didn't open as a font. Try a different file.`, true); return; }
      faces.push({data, w:g.w, s:g.s}); name = name || g.name;
    }
    await F.files.put(slot, faces);
    setSlot(slot, {n:name, src:"file", v:Date.now()});
    msg(`Using ${name} (${faces.length} file${faces.length>1 ? "s" : ""}). It's saved in this browser.`);
  }

  function wire(){
    const box = $("fontRows"); if(!box || box.dataset.wired) return; box.dataset.wired = "1";
    box.addEventListener("change", e=>{
      const sel = e.target.closest(".fr-pick"); if(!sel) return;
      const row = sel.closest(".font-row"), slot = row.dataset.slot, v = sel.value, cfg = F.read();
      msg("");
      if(v==="type"){ row.querySelector(".fr-type").hidden = false; const i = row.querySelector(".fr-name"); i.value = cfg[slot] && cfg[slot].n || ""; i.focus(); i.select(); return; }
      if(v==="file"){ pendingSlot = slot; $("fontFile").value = ""; $("fontFile").click(); render(); return; }
      if(v==="custom") return;
      const old = cfg[slot];
      if(old && (old.src==="google" || old.src==="file")) F.files.del(slot).catch(()=>{});
      setSlot(slot, v ? {p:v.slice(2)} : null);
    });
    const go = async row=>{
      if(busy) return; busy = true;
      const btn = row.querySelector(".fr-use"); btn.disabled = true;
      try{ await useName(row.dataset.slot, row.querySelector(".fr-name").value); }
      finally{ busy = false; btn.disabled = false; }
    };
    box.addEventListener("click", e=>{
      const row = e.target.closest(".font-row"); if(!row) return;
      if(e.target.closest(".fr-use")) go(row);
      if(e.target.closest(".fr-cancel")){ msg(""); render(); }
    });
    box.addEventListener("keydown", e=>{
      if(!e.target.closest(".fr-name")) return;
      if(e.key==="Enter"){ e.preventDefault(); go(e.target.closest(".font-row")); }
      if(e.key==="Escape"){ e.stopPropagation(); msg(""); render(); }
    });
    $("fontFile").addEventListener("change", e=>{
      const slot = pendingSlot; pendingSlot = null;
      if(slot && e.target.files.length) useFiles(slot, e.target.files).catch(()=>msg("Couldn't save that font. Try again.", true));
    });
    $("fontsReset").addEventListener("click", ()=>{
      Object.keys(F.VARS).forEach(s=>F.files.del(s).catch(()=>{}));
      save({}); render(); msg("Back to Lock In's fonts.");
    });
  }

  return {open(){ wire(); render(); msg(""); }, useName, guess};
})();
