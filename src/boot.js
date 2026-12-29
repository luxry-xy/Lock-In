// (clockface.js, folded in here so the clock can draw the moment its spot exists)
// Tall, thin, rounded clock digits (drawn as SVG lines so they look the same on every computer)
const ClockFace = (()=>{
  const W = 60, H = 180, GAP = 16, COLON = 26, SW = 6;
  const D = {
    "0": "M30 4 C10 4 4 18 4 36 V144 C4 162 10 176 30 176 C50 176 56 162 56 144 V36 C56 18 50 4 30 4 Z",
    "1": "M18 30 L40 6 V176",
    "2": "M6 38 C6 16 16 4 30 4 C46 4 54 16 54 36 V52 C54 66 50 76 44 90 L6 174 H56",
    "3": "M6 34 C6 14 16 4 30 4 C46 4 54 14 54 34 V58 C54 78 44 88 28 88 H22 M28 88 C46 88 56 100 56 120 V146 C56 166 46 176 30 176 C14 176 4 166 4 146",
    "4": "M44 176 V6 L5 124 V128 H58",
    "5": "M53 6 H11 L8 84 C14 74 22 70 31 70 C47 70 55 82 55 100 V146 C55 166 46 176 30 176 C14 176 5 166 5 148",
    "6": "M50 26 C46 12 39 4 30 4 C14 4 5 18 5 40 V144 C5 164 14 176 30 176 C46 176 55 164 55 144 V112 C55 90 46 78 30 78 C14 78 5 90 5 110",
    "7": "M5 6 H55 L19 176",
    "8": "M30 4 C15 4 8 14 8 30 V58 C8 74 16 82 30 82 C44 82 52 74 52 58 V30 C52 14 45 4 30 4 Z M30 82 C13 82 4 94 4 112 V144 C4 164 13 176 30 176 C47 176 56 164 56 144 V112 C56 94 47 82 30 82 Z",
    "9": "M10 154 C14 168 21 176 30 176 C46 176 55 162 55 140 V36 C55 16 46 4 30 4 C14 4 5 16 5 36 V68 C5 90 14 102 30 102 C46 102 55 90 55 70",
  };
  function svg(text){
    let x = 0, parts = [];
    for(const ch of text){
      if(ch===":"){
        parts.push(`<circle cx="${x+COLON/2}" cy="52" r="5.5"/><circle cx="${x+COLON/2}" cy="128" r="5.5"/>`);
        x += COLON + GAP;
      } else if(D[ch]){
        parts.push(`<path transform="translate(${x} 0)" d="${D[ch]}"/>`);
        x += W + GAP;
      }
    }
    x -= GAP;
    return `<svg viewBox="${-SW} ${-SW} ${x+SW*2} ${H+SW*2}" xmlns="http://www.w3.org/2000/svg" aria-hidden="true">
      <g fill="none" stroke="currentColor" stroke-width="${SW}" stroke-linecap="round" stroke-linejoin="round">${parts.join("")}</g>
      <g fill="currentColor">${parts.filter(p=>p.startsWith("<circle")).join("")}</g></svg>`;
  }
  return {svg};
})();

// Loads first and on purpose before the page is drawn: it sets your colors / light mode, the clock and the cursor,
// so the very first frame already looks right (no flash). Kept small so it costs almost nothing.
// Loads first (before the stylesheet) so nothing makes it wait. It watches the page being built and puts
// the cursor in the search bar the moment the search bar exists — you can type before anything else is ready.
// It also draws the clock and applies your colors as soon as those exist.
(function(){
  let focused = false, clocked = false;
  const go = ()=>{
    if(!focused){ const s = document.getElementById("search"); if(s){ s.focus({preventScroll:true}); focused = true; } }
    if(!clocked && typeof ClockFace !== "undefined"){                  // (a top-level const, so not on window)
      const c = document.getElementById("clock");
      if(c){
        const now = new Date(), txt = `${now.getHours()%12 || 12}:${String(now.getMinutes()).padStart(2,"0")}`;
        c.dataset.t = txt; c.innerHTML = ClockFace.svg(txt) + `<span class="ampm">${now.getHours()<12?"AM":"PM"}</span>`;
        clocked = true;
      }
    }
    if(focused && clocked) mo.disconnect();
  };
  const mo = new MutationObserver(go);
  mo.observe(document.documentElement, {childList:true, subtree:true});
  go();
  // your colors, light/dark and background, before the first frame (so there's no flash of the wrong look)
  try{
    const th = JSON.parse(localStorage.getItem("lockin-theme")||"{}"), root = document.documentElement, r = root.style;
    for(const k of ["text","muted","clock","bg","card"]) if(th[k]) r.setProperty("--"+k, th[k]);
    if(th.bg){
      r.background = th.bg;
      const n = parseInt(String(th.bg).slice(1),16), lum = (0.299*(n>>16&255)+0.587*(n>>8&255)+0.114*(n&255))/255;
      if(lum > 0.6) root.classList.add("light");
      if(th.text && th.card && (th._mode==="light" || lum > 0.6)) r.setProperty("--line", `color-mix(in srgb, ${th.text} 13%, ${th.card})`);
    }
    if(localStorage.getItem("lockin-bg")==="blank") root.classList.add("no-art-early");   // no flash of art when it's off
  }catch(e){}
  // A closed Lock In tab that gets reopened (⌘⇧T) should act like a normal new tab, which browsers
  // never bring back. A reopened tab keeps its sessionStorage; a brand-new tab doesn't. So if this tab has been here
  // before, isn't being reloaded, and has nothing else in its history, it was reopened: skip it and reopen the
  // tab before it instead. (Going Back to Lock In from a website isn't affected: that tab has history.)
  let waitForSkip = null;
  try{
    const nav = (performance.getEntriesByType("navigation")[0] || {}).type;
    // reopened: this tab's old sessionStorage came back with it. (2 history entries = loaded inside a Speed Dial tab;
    // the background tells that apart from coming back with Back.)
    const hl = history.length;
    if(sessionStorage.getItem("lockin-tab") && nav!=="reload" && (hl===1 || (hl===2 && nav==="back_forward")) && window.chrome && chrome.runtime && chrome.runtime.sendMessage){
      // stay blank (no Lock In flash) until we hear whether this tab is being swapped for the site closed before it
      document.documentElement.classList.add("reopening");
      waitForSkip = new Promise(res=>{
        const t = setTimeout(()=>res(false), 1500);
        try{ chrome.runtime.sendMessage({type:"reopenedNewTab", hl}, r=>{ void chrome.runtime.lastError; clearTimeout(t); res(!!(r && r.skipped)); }); }
        catch(e){ clearTimeout(t); res(false); }
      }).then(skip=>{ if(!skip) document.documentElement.classList.remove("reopening"); return skip; });
    }
    sessionStorage.setItem("lockin-tab", "1");
  }catch(e){}
  // The rest of Lock In (planner, calendar, settings…) loads right after the clock and search bar are on screen,
  // so they show up without waiting for ~200 KB of code. Everything under the search bar starts hidden anyway.
  // Then: the full stylesheet and the settings panel (kept out of the page so the first frame has less to build),
  // and once both are in, the code.
  // Default or Advanced (the switch at the top of Settings). Default shows the basics; Advanced shows everything.
  // It only decides what's on screen: nothing is deleted, no setting changes, and syncing, backups and reviews keep going.
  // <html class="simple"> = Default. style.css and locked.css hide the extra buttons, SIMPLE below hides whole sections.
  // Kept in localStorage too (like the layout), so it's right before the page shows. app.js has the rest (setMode).
  window.LockInMode = {
    isSimple(){ try{ return localStorage.getItem("lockin-mode")!=="advanced"; }catch(e){ return true; } },
    set(m){ try{ localStorage.setItem("lockin-mode", m==="advanced" ? "advanced" : "default"); }catch(e){} this.mark(); },
    mark(){ document.documentElement.classList.toggle("simple", this.isSimple()); },
    // what Default leaves out, on top of whatever you switched off yourself in Settings → Layout (same names)
    SIMPLE: {hidden:["week","skills","focus","mail"], partsOff:["now.tip","sched.days","sched.sleep","notes.files","cal.clubs"]}
  };
  LockInMode.mark();
  // Your layout (Settings → Layout): which sections show, and in what order. Saved in localStorage too, so it's
  // in place before the page shows (no jumping around). app.js calls this again whenever you change it.
  window.LockInLayout = {
    DEF: {top:["now","week"], c1:["tasks","skills","focus"], c2:["sched","notes","orbit"], c3:["cal","mail"]},
    // parts inside a section you can switch off (Settings → Layout → the arrow on a section). [key, name, what to hide]
    PARTS: {
      now:   [["now.tip","Study tip","#nowTip"], ["now.start","First step and Just 5 min","#nowStart"], ["now.next","What's next","#nextUp"], ["now.bar","Progress bar","#nowCard .bar"]],
      focus: [["focus.stats","Totals","#focusStats"], ["focus.chart","7-day chart","#focusChart"], ["focus.subj","Time per class","#focusSubjects"]],
      sched: [["sched.days","Upcoming days","#schedDays"], ["sched.flags","Reminder flags","#remFlags"], ["sched.sleep","Sleeping now button","#sleepBtn"]],
      notes: [["notes.files","Study files","#fileNotes, #filesChip"]],
      cal:   [["cal.grid","Calendar","#calCard .cal"], ["cal.make","Make a task button","#makeTaskBtn"], ["cal.tests","Tests",""], ["cal.proj","Projects",""], ["cal.clubs","Clubs",""]]
    },
    fix(l){                                  // fill in anything missing (new sections land in their usual spot)
      const D = this.DEF, out = {top:[], c1:[], c2:[], c3:[], hidden:[], tabsOff:[], partsOff:[]};
      if(!l || typeof l!=="object") l = {};
      const all = Object.values(D).flat(), used = new Set();
      for(const z of ["top","c1","c2","c3"]) for(const k of (l[z]||[])){
        if(!all.includes(k) || used.has(k)) continue;
        if((z==="top") !== D.top.includes(k)) continue;           // top sections stay on top, cards stay in columns
        out[z].push(k); used.add(k);
      }
      for(const z in D) for(const k of D[z]) if(!used.has(k)) out[z].push(k);
      out.hidden = (l.hidden||[]).filter(k=>all.includes(k));
      out.tabsOff = (l.tabsOff||[]).filter(k=>k==="sugg" || k==="rem" || /^s:/.test(k));   // s:… = your own subsections
      const parts = Object.values(this.PARTS).flat().map(p=>p[0]);
      out.partsOff = (l.partsOff||[]).filter(k=>parts.includes(k));
      return out;
    },
    // what's really on screen: your layout, minus what Default mode leaves out. Only for showing things, never save this one.
    shown(l){
      l = this.fix(l); if(!LockInMode.isSimple()) return l;
      const S = LockInMode.SIMPLE;
      // the left column is only Tasks in Default, so Notes goes under it (unless you moved Notes yourself) and the columns come out even
      if(l.c2.includes("notes") && l.c1.includes("tasks")){ l.c2 = l.c2.filter(k=>k!=="notes"); l.c1.splice(l.c1.indexOf("tasks")+1, 0, "notes"); }
      return {...l, hidden:[...new Set([...l.hidden, ...S.hidden])], partsOff:[...new Set([...l.partsOff, ...S.partsOff])]};
    },
    apply(l){
      const own = this.fix(l); l = this.shown(own);
      const main = document.getElementById("mainGrid"); if(!main) return own;
      const sec = k=>document.querySelector(`[data-sec="${k}"]`);
      for(const k of l.top){ const el = sec(k); if(el) main.parentNode.insertBefore(el, main); }
      const widths = {c1:"1fr", c2:"1.05fr", c3:"1fr"}, cols = [];
      for(const z of ["c1","c2","c3"]){
        const col = main.querySelector(`[data-col="${z}"]`); if(!col) continue;
        for(const k of l[z]){ const el = sec(k); if(el) col.appendChild(el); }
        const shown = l[z].filter(k=>!l.hidden.includes(k)).length;
        col.style.display = shown ? "" : "none"; if(shown) cols.push(widths[z]);
      }
      main.style.setProperty("--cols", cols.join(" ") || "1fr");
      document.querySelectorAll("[data-sec]").forEach(el=>el.classList.toggle("sec-off", l.hidden.includes(el.dataset.sec)));
      this.tabs(l);
      for(const [k,, sel] of Object.values(this.PARTS).flat()) if(sel) document.querySelectorAll(sel).forEach(el=>el.classList.toggle("sec-off", l.partsOff.includes(k)));
      return own;
    },
    tabs(l){                                 // the tabs inside Tasks: hide the switched-off ones (and the whole row if only Today's tasks is left)
      const all = [...document.querySelectorAll("#taskTabs .tab")];
      all.forEach(t=>t.classList.toggle("sec-off", l.tabsOff.includes(t.dataset.tab)));
      const tabs = document.getElementById("taskTabs");
      if(tabs) tabs.classList.toggle("solo", !all.some(t=>t.dataset.tab!=="tasks" && !t.classList.contains("sec-off")));
    }
  };
  // the tab icon (a star) in the color you picked in Settings → Colors → Tab icon
  window.LockInFavicon = (c)=>{
    if(!/^#[0-9a-f]{6}$/i.test(c||"")) return;
    const svg = `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 24 24"><path fill="${c}" d="M12 1.8l3.05 6.6 7.15.78-5.33 4.85 1.5 7.07L12 17.5l-6.37 3.6 1.5-7.07L1.8 9.18l7.15-.78z"/></svg>`;
    let l = document.querySelector('link[rel="icon"]'); if(!l){ l = document.createElement("link"); l.rel = "icon"; document.head.appendChild(l); }
    l.type = "image/svg+xml"; l.href = "data:image/svg+xml," + encodeURIComponent(svg);
  };
  try{ LockInFavicon(localStorage.getItem("lockin-fav")); }catch(e){}
  const loadRest = ()=>{
    try{ const saved = localStorage.getItem("lockin-layout"); if(saved || LockInMode.isSimple()) LockInLayout.apply(JSON.parse(saved || "null")); }catch(e){}   // page is read by now
    const css = new Promise(res=>{
      const l = document.createElement("link"); l.rel = "stylesheet"; l.href = "style.css";
      l.onload = l.onerror = ()=>{ document.body.classList.add("css-ready"); res(); };
      document.head.appendChild(l);
    });
    for(const src of ["schedule.js", "ical.js", "plus.js", "start.js", "app.js", "picker.js", "studyfiles.js"]){ const pl = document.createElement("link"); pl.rel = "preload"; pl.as = "script"; pl.href = src; document.head.appendChild(pl); }
    const settings = fetch("settings.html").then(r=>r.text()).then(html=>{
      const slot = document.getElementById("settingsSlot"); if(slot) slot.outerHTML = html;
    }).catch(()=>{});
    Promise.all([css, settings]).then(()=>{
      for(const src of ["schedule.js", "ical.js", "plus.js", "start.js", "app.js", "picker.js", "studyfiles.js"]){
        const sc = document.createElement("script"); sc.src = src; sc.async = false; document.head.appendChild(sc);
      }
    });
  };
  // Opera only (the other browsers handle new tabs themselves): Opera can leave the cursor in the address bar on a new tab. If this brand-new tab didn't get
  // the cursor, the background swaps in a fresh Lock In tab (which does) and closes this one, so there's no point
  // loading the rest here. Checked after the first frame (and once more a moment later, in case Opera grabs the
  // cursor late), so it costs nothing.
  const fd = {};
  const newNav = (()=>{ try{ return (performance.getEntriesByType("navigation")[0] || {}).type==="navigate"; }catch(e){ return false; } })();
  const ownsNewTab = (()=>{ try{ return !!(chrome.runtime.getManifest().chrome_url_overrides || {}).newtab; }catch(e){ return true; } })();
  const askFocus = (k)=>new Promise(res=>{
    if(ownsNewTab) return res(false);
    try{
      const has = document.hasFocus(); fd["f"+k] = has ? 1 : 0;
      if(!newNav || has || document.visibilityState!=="visible" || !(window.chrome && chrome.runtime && chrome.runtime.sendMessage)) return res(false);
      const t = setTimeout(()=>res(false), 2500);
      chrome.runtime.sendMessage({type:"needFocus"}, r=>{ void chrome.runtime.lastError; clearTimeout(t); fd["why"+k] = (r && r.why) || "?"; res(!!(r && r.moved)); });
    }catch(e){ res(false); }
  });
  const needFocus = ()=>askFocus(0).then(moved=>{
    if(!moved && newNav){
      let typed = false;
      document.addEventListener("input", e=>{ if(e.target && e.target.id==="search") typed = true; }, {capture:true, once:true});
      setTimeout(()=>{ if(!typed) askFocus(1); }, 700);
    }
    return moved;
  });
  const afterPaint = ()=>{
    const go2 = ()=>requestAnimationFrame(()=>setTimeout(()=>needFocus().then(moved=>{ if(!moved) loadRest(); }), 0));
    if(waitForSkip) waitForSkip.then(skip=>{ if(!skip) go2(); });           // being closed? don't bother loading
    else go2();
  };
  // Careful: this file can run after the page is read but before the clock is drawn ("interactive"), so only
  // finish early once the clock code is there; otherwise wait for DOMContentLoaded (or load, just in case).
  let done = false;
  const finish = ()=>{ if(done) return; done = true; go(); mo.disconnect(); afterPaint(); };
  if(document.readyState==="complete" || (document.readyState==="interactive" && typeof ClockFace!=="undefined")) finish();
  else { document.addEventListener("DOMContentLoaded", finish, {once:true}); window.addEventListener("load", finish, {once:true}); }
})();
