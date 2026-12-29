// Lock In pickers: one clean, rounded, see-through look for every time box, date box and dropdown menu,
// instead of the browser's own pop-ups (which can't be styled). Typing in the boxes still works as normal;
// only the pop-up is ours. Works for boxes added later too (it listens on the whole page).
(()=>{
  const pop = document.createElement("div");
  pop.className = "gp"; pop.setAttribute("role", "dialog");
  document.body.appendChild(pop);
  let target = null;                       // the input / select the picker is open for

  const pad = n=>String(n).padStart(2, "0");
  const label12 = m=>{ const h = Math.floor(m/60)%24, mm = m%60; return `${h%12||12}:${pad(mm)} ${h<12?"am":"pm"}`; };
  const toMin = v=>{ if(!/^\d{1,2}:\d{2}/.test(v||"")) return null; const [h,m] = v.split(":").map(Number); return h*60+m; };
  const fire = el=>{ el.dispatchEvent(new Event("input", {bubbles:true})); el.dispatchEvent(new Event("change", {bubbles:true})); };
  const ymdOf = d=>`${d.getFullYear()}-${pad(d.getMonth()+1)}-${pad(d.getDate())}`;

  function close(){
    if(!target) return;
    pop.classList.remove("open"); target.classList.remove("gp-on");
    const t = target; target = null;
    if(wheelWas>=0){ const was = wheelWas; wheelWas = -1; if(t.selectedIndex!==was) fire(t); }
    setTimeout(()=>{ if(!target) pop.innerHTML = ""; }, 160);
    t.dispatchEvent(new Event("gp-close", {bubbles:true}));
  }
  function place(el){
    const r = el.getBoundingClientRect(), pw = pop.offsetWidth, ph = pop.offsetHeight;
    let left = Math.min(Math.max(8, r.left), innerWidth - pw - 8);
    let top = r.bottom + 6;
    if(top + ph > innerHeight - 8 && r.top - ph - 6 > 8) top = r.top - ph - 6;   // no room below: open above
    pop.style.left = left + "px"; pop.style.top = top + "px";
  }
  function show(el, html, cls){
    target = el; el.classList.add("gp-on");
    pop.className = "gp " + cls; pop.innerHTML = html;
    place(el); requestAnimationFrame(()=>pop.classList.add("open"));
  }

  // ---- time: a list every 15 minutes; an end time shows how long it'd be
  function startFor(el){
    if(el.dataset.from) return document.querySelector(el.dataset.from);
    let p = el.previousElementSibling;
    while(p && !(p.tagName==="INPUT" && p.type==="time")) p = p.previousElementSibling;
    return p;
  }
  function openTime(el){
    const st = startFor(el), from = st ? toMin(st.value) : null, cur = toMin(el.value);
    const now = new Date(), nowM = now.getHours()*60 + now.getMinutes();
    let items = "";
    const begin = from!=null ? from + 15 : 0, end = from!=null ? from + 12*60 : 24*60 - 15;
    for(let m = begin; m <= end; m += 15){
      const v = `${pad(Math.floor(m/60)%24)}:${pad(m%60)}`;
      const dur = from!=null ? (()=>{ const d = m - from, h = Math.floor(d/60), mm = d%60; return h ? (mm ? `${h} hr ${mm} min` : `${h} hr`) : `${mm} min`; })() : "";
      items += `<button type="button" class="gp-i${cur!=null && (cur%1440)===(m%1440) ? " sel" : ""}" data-v="${v}">${label12(m)}${dur ? `<span>${dur}</span>` : ""}</button>`;
    }
    show(el, `<div class="gp-list">${items}</div>${el.value ? `<div class="gp-foot"><button type="button" class="gp-link" data-clear>Clear</button></div>` : ""}`, "gp-time");
    const list = pop.querySelector(".gp-list");
    const sel = list.querySelector(".sel") || [...list.children].find(b=>toMin(b.dataset.v) >= (from!=null ? from + 60 : nowM)) || list.firstElementChild;
    if(sel) list.scrollTop = sel.offsetTop - list.clientHeight/2 + sel.offsetHeight/2;
  }

  // ---- date: a small month calendar
  function openDate(el, month){
    const sel = el.value || "", today = ymdOf(new Date());
    const base = month || (sel ? new Date(sel + "T00:00") : new Date());
    const y = base.getFullYear(), mo = base.getMonth();
    const first = new Date(y, mo, 1), startDow = first.getDay(), days = new Date(y, mo+1, 0).getDate();
    let cells = "";
    for(let i=0;i<startDow;i++) cells += `<span></span>`;
    for(let d=1; d<=days; d++){
      const k = `${y}-${pad(mo+1)}-${pad(d)}`;
      cells += `<button type="button" class="gp-d${k===sel ? " sel" : ""}${k===today ? " today" : ""}" data-v="${k}">${d}</button>`;
    }
    const title = first.toLocaleDateString(undefined, {month:"long", year:"numeric"});
    show(el, `<div class="gp-head"><b>${title}</b><span>
        <button type="button" class="gp-nav" data-m="-1" aria-label="Previous month">‹</button>
        <button type="button" class="gp-nav" data-m="1" aria-label="Next month">›</button></span></div>
      <div class="gp-week">${["S","M","T","W","T","F","S"].map(x=>`<span>${x}</span>`).join("")}</div>
      <div class="gp-grid">${cells}</div>
      <div class="gp-foot"><button type="button" class="gp-link" data-clear>Clear</button><button type="button" class="gp-link" data-v="${today}">Today</button></div>`, "gp-date");
    pop.dataset.month = `${y}-${mo}`;
  }

  // ---- dropdown menus (select)
  function openSelect(el){
    const opts = [...el.options].filter(o=>!o.hidden);
    const escH = t=>String(t).replace(/[<>&"]/g, c=>({"<":"&lt;",">":"&gt;","&":"&amp;",'"':"&quot;"}[c]));
    let group = null;                      // <optgroup label="…"> becomes a small heading; data-sub on an option becomes a second line
    const items = opts.map(o=>{
      const g = o.parentElement && o.parentElement.tagName==="OPTGROUP" ? o.parentElement : null;
      const head = g && g!==group ? `<div class="gp-g">${escH(g.label)}</div>` : ""; group = g;
      const sub = o.dataset.sub;
      return head + `<button type="button" class="gp-i${sub ? " two" : ""}${o.selected ? " sel" : ""}" data-i="${o.index}"${o.disabled ? " disabled" : ""}>${escH(o.textContent)}${sub ? `<small>${escH(sub)}</small>` : ""}</button>`;
    }).join("");
    show(el, `<div class="gp-list">${items}</div>`, "gp-menu");
    pop.style.minWidth = Math.max(140, el.getBoundingClientRect().width) + "px";
    place(el);
    const s = pop.querySelector(".sel"); const list = pop.querySelector(".gp-list");
    if(s) list.scrollTop = s.offsetTop - list.clientHeight/2 + s.offsetHeight/2;
  }

  // ---- a wheel to scroll, for a menu with data-wheel (like minutes per day). The row in the middle is the pick. It's
  // saved when the wheel closes, so scrolling past a number doesn't save it. Esc puts back what it was.
  const ROW = 34;
  let wheelWas = -1;
  function openWheel(el){
    wheelWas = el.selectedIndex;
    show(el, `<div class="gp-wheel" role="listbox" tabindex="-1">${[...el.options].map((o,i)=>`<button type="button" class="gp-w" role="option" tabindex="-1" data-w="${i}">${o.textContent}</button>`).join("")}</div>
      <div class="gp-foot"><button type="button" class="gp-link" data-done>Done</button></div>`, "gp-roll");
    const w = pop.querySelector(".gp-wheel");
    const mark = ()=>{ const i = Math.max(0, Math.min(el.options.length-1, Math.round(w.scrollTop/ROW))), old = w.querySelector(".sel"), now = w.children[i];
      if(old===now) return; if(old){ old.classList.remove("sel"); old.setAttribute("aria-selected", "false"); } now.classList.add("sel"); now.setAttribute("aria-selected", "true"); el.selectedIndex = i; };
    w.scrollTop = wheelWas*ROW; mark();
    w.addEventListener("scroll", mark, {passive:true});
  }
  const roll = i=>{ const w = pop.querySelector(".gp-wheel"); w.scrollTo({top:i*ROW, behavior: matchMedia("(prefers-reduced-motion:reduce)").matches ? "auto" : "smooth"}); };

  const isTime = el=>el && el.tagName==="INPUT" && el.type==="time" && !el.disabled;
  const isDate = el=>el && el.tagName==="INPUT" && el.type==="date" && !el.disabled;
  const isSelect = el=>el && el.tagName==="SELECT" && !el.multiple && !el.disabled && el.size<=1;

  document.addEventListener("mousedown", e=>{
    if(pop.contains(e.target)) { e.preventDefault(); return; }        // keep focus in the box while picking
    const el = e.target.closest && e.target.closest("input,select");
    if(el && el===target) return;
    if(isSelect(el)){ e.preventDefault(); el.focus(); close(); pop.style.minWidth = ""; if(!el.isConnected) return; "wheel" in el.dataset ? openWheel(el) : openSelect(el); return; }
    if(isTime(el)){ close(); pop.style.minWidth = ""; openTime(el); return; }
    if(isDate(el)){ close(); pop.style.minWidth = ""; openDate(el); return; }
    close();
  }, true);
  pop.addEventListener("click", e=>{
    const b = e.target.closest("button"); if(!b || !target) return;
    const el = target;
    if(b.dataset.w!=null){ roll(+b.dataset.w); return; }
    if(b.hasAttribute("data-done")){ close(); return; }
    if(b.dataset.m){ const [y,m] = pop.dataset.month.split("-").map(Number); openDate(el, new Date(y, m + Number(b.dataset.m), 1)); return; }
    if(b.hasAttribute("data-clear")){ el.value = ""; fire(el); close(); return; }
    if(b.dataset.i!=null){ el.selectedIndex = Number(b.dataset.i); fire(el); close(); el.focus(); return; }
    if(b.dataset.v){ el.value = b.dataset.v; fire(el); close(); el.focus(); }
  });
  document.addEventListener("keydown", e=>{
    if(!target && isSelect(e.target) && "wheel" in e.target.dataset && ["Enter"," ","ArrowDown","ArrowUp"].includes(e.key)){ e.preventDefault(); pop.style.minWidth = ""; openWheel(e.target); return; }
    if(!target) return;
    if(wheelWas>=0){
      const step = {ArrowDown:1, ArrowUp:-1, PageDown:6, PageUp:-6}[e.key];
      if(step){ e.preventDefault(); e.stopPropagation(); const w = pop.querySelector(".gp-wheel"); w.scrollTop = Math.max(0, Math.min(target.options.length-1, target.selectedIndex + step))*ROW; return; }
      if(e.key==="Enter" || e.key===" "){ e.preventDefault(); e.stopPropagation(); close(); return; }
      if(e.key==="Escape") target.selectedIndex = wheelWas;
    }
    if(e.key==="Escape"){ e.stopPropagation(); close(); }
    else if(e.key==="Tab") close();
  }, true);
  // typing in a box changes it directly, so the list just closes
  document.addEventListener("input", e=>{ if(target && e.target===target && e.isTrusted && target.tagName!=="SELECT") close(); }, true);
  addEventListener("resize", close);
  document.addEventListener("scroll", e=>{ if(target && !pop.contains(e.target)) place(target); }, true);
  window.LockInPicker = {close};
})();
