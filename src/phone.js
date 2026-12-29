// ===== Lock In on your phone (Settings → Sync → Lock In on your phone) =====
// The phone page is a small web app you add to your Home Screen. It can't reach this browser directly, so both sides
// meet in your own Google script:
//   Lock In → script: a copy of what the phone shows (today, two weeks of schedule, what's due, notes, reminders, lists).
//   Phone → script: a list of small changes, like "checked off this task". They wait there until Lock In makes them.
// Only Lock In changes your planner, one change at a time, so the phone can't overwrite something you did here.
// Every change has an id: made once, remembered in link.applied, then cleared from the script.
// Loaded once the page is idle (loadExtras). Does nothing until a phone is linked.
const Phone = (()=>{
  const PAGE_URL = "https://luxry-xy.github.io/Lock-In/phone/";
  const NEED_V = 4, SCHED_DAYS = 14, DUE_DAYS = 120, MAX_SNAP = 150000;
  // link = {on, key, applied, ack, hash, at, err}. Kept out of `state`, so the phone's key never ends up in a backup.
  let link = null, busy = false, again = false, timerId = 0;
  const saveLink = ()=> store.set("phoneLink", link);
  const newId = ()=> Math.random().toString(36).slice(2);

  async function call(body){
    const r = await fetch(state.tasksUrl, {method:"POST", body:JSON.stringify({...body, key:state.mailKey}),
      headers:{"Content-Type":"text/plain;charset=utf-8"}, redirect:"follow", cache:"no-store"});
    if(!r.ok) throw new Error("HTTP "+r.status);
    let j; try{ j = JSON.parse(await r.text()); }catch(e){ throw new Error("bad-reply"); }
    if(!j.ok) throw new Error(j.error || "unexpected reply");
    return j;
  }

  // ----- what the phone gets -----
  const color = (name)=>{ const c = name ? classColor(name) : ""; return c[0]==="#" ? c : ""; };
  const cut = (s, n)=>{ s = String(s||"").trim(); return s.length > n ? s.slice(0, n) + "…" : s; };
  function snapshot(lite){
    const {dk} = logical(), plan = balanceOn() ? todayPlan() : null, waitTo = new Map((plan ? plan.wait : []).map(x=>[x.t.id, x.to]));
    const D = lite ? 0 : 500, last = addDays(dk, lite ? 45 : DUE_DAYS), light = curMode()==="light";
    const sched = {};
    for(let i=0; i<SCHED_DAYS; i++){
      const k = addDays(dk, i);
      sched[k] = todaysBlocks(false, i ? k : undefined).map(b=>({s:Math.round(b.s), e:Math.round(b.e), w:b.what, k:b.kind, c:b.task || CLASSES.some(c=>c.name===b.subj) ? color(b.subj) : "",
        ...(b.task ? {t:b.task.id} : {}), ...(b.kind==="routine" ? {r:String(b.subj).slice(8)} : {}), ...(b.queue && b.queue.length ? {q:b.queue.map(t=>t.id)} : {})}));
    }
    return {v:1, dk,
      look:{mode:state.mode==="auto" ? "auto" : light ? "light" : "dark", accent:state.accent, dark:state.theme||{}, light:state.themeLight||{}},
      easy:easyOn() ? easyMin() : 0, focus:state.focusMin||25,
      tasks:state.tasks.filter(t=>!t.done || t.doneOn===dk).map(t=>({i:t.id, t:t.text, s:t.subject||"Other", c:color(t.subject), d:t.date, f:t.from!=null ? Math.round(t.from) : null, o:t.to!=null ? Math.round(t.to) : null, x:!!t.done,
        ...(t.done ? {} : {p:stepOf(t)}), ...(D && t.desc ? {n:cut(taskDesc(t), D)} : {}), ...(waitTo.has(t.id) ? {w:waitTo.get(t.id)} : {})})),
      sched,
      routines:routines().map(r=>({i:r.id, n:r.name, items:r.items, done:{[dk]:routineDoneList(r, dk)}})),
      due:upcomingItems().filter(x=>x.date && ymd(x.date) <= last).map(x=>({k:x.key, t:x.title, d:ymd(x.date), ...(x.endK ? {e:x.endK} : {}), m:x.allDay ? null : x.date.getHours()*60 + x.date.getMinutes(),
        ...(isTestTitle(x.title) ? {q:1} : {}), c:color(detectSubject(x.title)), ...(D && x.desc ? {n:cut(x.desc, D)} : {})})),
      tests:[...pastTests(), ...prepTests()].map(e=>({u:e.uid, n:e.name, d:e.dk, c:color(detectSubject(e.title||e.name)), s:state.tasks.filter(t=>t.prepFor===e.uid).length, x:state.tasks.filter(t=>t.prepFor===e.uid && t.done).length})),
      notes:(state.noteList||[]).slice(0, lite ? 60 : 300).map(n=>({i:n.id, t:n.text, a:n.edited || n.at})),
      rems:(state.reminders||[]).filter(r=>remNext(r) || remOccurs(r, dk)).map(r=>({i:r.id, t:r.text, d:r.date, h:r.time||"", r:r.repeat, x:(r.doneDays||[]).slice(-3)})),
      lists:subs().map(s=>({i:s.id, n:s.name, items:(s.items||[]).map(x=>({i:x.id, t:x.text, x:!!x.done}))})),
      applied:link.applied.slice(-250)};
  }
  // zipped, so it takes 1/4 of the space in the script's storage
  async function pack(obj){
    const buf = new Uint8Array(await new Response(new Blob([JSON.stringify(obj)]).stream().pipeThrough(new CompressionStream("gzip"))).arrayBuffer());
    let s = ""; for(let i=0; i<buf.length; i+=8192) s += String.fromCharCode(...buf.subarray(i, i+8192));
    return btoa(s);
  }

  // ----- changes from the phone -----
  const dueKey = (k)=>{                                                // added on the phone or here, and since then it moved into Google Tasks: same thing, new name
    if(upcomingItems(true).some(x=>x.key===k) || !/^l\|/.test(k)) return k;
    const d = (state.dueItems||[]).find(x=>"l|"+x.id===k); return d && d.taskId ? "g|"+d.taskId : k;
  };
  const DO = {
    async "task.add"(o, L){
      if(state.tasks.some(t=>t.id===o.i)) return;
      const p = parseTask(o.t), t = {id:o.i, text:p.text, subject:detectSubject(p.text), date:L.dk, done:false, from:p.from, to:p.to};
      if(o.m!=null){ t.from = o.m; t.to = o.m + 60; }
      if(t.from!=null) t.timeSet = true;
      state.tasks.push(t); await save("tasks");                        // no time: renderAll finds it a spot in today's schedule
      return `added “${t.text}”`;
    },
    async "task.done"(o, L){
      const t = state.tasks.find(x=>x.id===o.i); if(!t || !!t.done===!!o.on) return;
      t.done = !!o.on; t.doneOn = t.done ? L.dk : null; t.doneAt = t.done ? L.mins : null;
      if(t.done){ noteTime(t); if(t.recoUid) await finishSuggestion(t.recoUid); } else dropTime(t);
      await save("tasks"); await syncTaskDone(t); await save("tasks");
      return `${t.done ? "checked off" : "unchecked"} “${t.text}”`;
    },
    async "task.del"(o){
      const t = state.tasks.find(x=>x.id===o.i); if(!t) return;
      state.tasks = state.tasks.filter(x=>x!==t);
      if(/^[rfm]\|/.test(t.recoUid||"") && !t.done){ state.recoHidden[t.recoUid+"|"+logical().dk] = true; await save("recoHidden"); }
      await save("tasks"); return `deleted “${t.text}”`;
    },
    async "task.step"(o){ const t = state.tasks.find(x=>x.id===o.i); if(t) await setStep(t, o.t); },
    async "task.min"(o, L){                                             // minutes from Just 5 min on the phone
      const m = Math.max(0, Math.min(180, +o.m||0)), t = state.tasks.find(x=>x.id===o.i); if(!m) return;
      const r = state.focusLog[L.dk] = state.focusLog[L.dk] || {m:0, s:{}}, sj = (t && t.subject) || "Other";
      r.m += m; r.s[sj] = (r.s[sj]||0) + m; r.seg = (r.seg||[]).concat([[L.mins - m, L.mins]]).slice(-60);
      if(t) state.timeSpent[t.id] = (state.timeSpent[t.id]||0) + m;
      easySettle();
      return `${Math.round(m)} min of work${t ? ` on “${t.text}”` : ""}`;
    },
    async "due.add"(o){
      if((state.dueItems||[]).some(x=>x.id===o.i) || !/^\d{4}-\d\d-\d\d$/.test(o.d||"")) return;
      state.dueItems = [...(state.dueItems||[]), {id:o.i, title:String(o.t), date:o.d, time:o.m!=null ? minToHHMM(o.m) : null, desc:""}];
      await save("dueItems"); setTimeout(()=>syncDueItems().catch(()=>{}), 0);
      return `added “${o.t}”`;
    },
    async "due.done"(o){
      const k = dueKey(o.k), it = upcomingItems(true).find(x=>x.key===k); if(!it) return;
      await markItemDone(it, true); if(cleanOrphanPrep()) await save("tasks");
      return `finished “${it.title}”`;
    },
    async "test.done"(o){
      const e = findTest(dueKey(o.u)); if(!e) return;
      await removeTest(e, "done"); return `finished ${e.name}`;
    },
    async "note.add"(o, L){
      if((state.noteList||[]).some(n=>n.id===o.i)) return;
      state.noteList = [{id:o.i, text:String(o.t), at:o.at}, ...(state.noteList||[])]; return "a new note";
    },
    async "note.edit"(o){
      const n = (state.noteList||[]).find(x=>x.id===o.i), text = String(o.t);
      if(n && n.text===text) return;
      if(n && n.text===o.b){ n.text = text; n.edited = o.at; return "an edited note"; }
      if((state.noteList||[]).some(x=>x.id===o.id)) return;             // changed (or deleted) here too: keep both
      state.noteList = [{id:o.id, text, at:o.at}, ...(state.noteList||[])]; return "a note you changed in both places (kept both)";
    },
    async "note.del"(o){
      const n = (state.noteList||[]).find(x=>x.id===o.i); if(!n || n.text!==o.b) return;      // edited here since: keep it
      state.noteList = state.noteList.filter(x=>x!==n); return "a deleted note";
    },
    async "rem.add"(o){
      if((state.reminders||[]).some(r=>r.id===o.i)) return;
      state.reminders = [...(state.reminders||[]), {id:o.i, text:String(o.t), date:o.d, time:o.h||"", repeat:["allday","daily","weekdays","weekly"].includes(o.r) ? o.r : "allday", doneDays:[]}]; return `a reminder: ${o.t}`;
    },
    async "rem.done"(o){
      const r = (state.reminders||[]).find(x=>x.id===o.i); if(!r) return;
      r.doneDays = (r.doneDays||[]).filter(d=>d!==o.d).concat(o.on ? [o.d] : []).slice(-60);
    },
    async "rem.del"(o){ state.reminders = (state.reminders||[]).filter(x=>x.id!==o.i); },
    async "rt.done"(o){
      const r = routines().find(x=>x.id===o.i); if(!r || !r.items.includes(o.t)) return;
      if(routineDoneList(r, o.d).includes(o.t)!==!!o.on) await toggleRoutineItem(r, o.t, o.d);
    },
    async "list.add"(o){ const s = subs().find(x=>x.id===o.l); if(s && !(s.items||[]).some(x=>x.id===o.i)) s.items = [...(s.items||[]), {id:o.i, text:String(o.t), done:false}]; },
    async "list.done"(o){ const s = subs().find(x=>x.id===o.l), it = s && (s.items||[]).find(x=>x.id===o.i); if(it) it.done = !!o.on; },
    async "list.del"(o){ const s = subs().find(x=>x.id===o.l); if(s) s.items = (s.items||[]).filter(x=>x.id!==o.i); },
  };
  const TOUCH = ["tasks","dueItems","todoDone","noteList","reminders","subs","routineDone","focusLog","timeSpent","timeLog","testsGone","reviews","projects","recoHidden","mistakes"];
  async function applyOps(ops){
    const fresh = await new Promise(res=>chrome.storage.local.get(TOUCH, res));         // start from what's really saved, in case another tab just changed something
    for(const k of TOUCH) if(fresh[k]!=null && JSON.stringify(fresh[k])!==JSON.stringify(state[k])) state[k] = fresh[k];
    const said = [], seen = new Set(link.applied);
    for(const o of ops.sort((a,b)=>(a.at||0)-(b.at||0))){
      if(!seen.has(o.id)){
        try{ const s = DO[o.k0] && await DO[o.k0](o, logical(o.at)); if(s) said.push(s); }
        catch(e){ console.warn("Lock In phone: couldn't make a change", o.k0, e); }
        seen.add(o.id); link.applied = [...link.applied, o.id].slice(-600);
      }
      link.ack.push(o.id);
      await new Promise(res=>chrome.storage.local.set({...Object.fromEntries(TOUCH.map(k=>[k, state[k]])), phoneLink:link}, res));   // the change and "it's done" are saved together
    }
    renderAll();
    if(said.length) toast("From your phone", esc(said.slice(0,3).join(", ")) + (said.length>3 ? ` and ${said.length-3} more` : ""));
  }

  // ----- keeping up -----
  const typing = ()=> !!(document.activeElement && document.activeElement.matches && document.activeElement.matches(".nt, #tabSubs .t"));
  async function syncOnce(){
    link = (await store.get("phoneLink")) || link;                       // another tab may have just done this
    if(!link || !link.on || !state.tasksUrl || !state.mailKey) return;
    for(let round=0; round<3; round++){
      let snap = inPass(()=>snapshot()), data = await pack(snap);
      if(data.length > MAX_SNAP){ snap = inPass(()=>snapshot(true)); data = await pack(snap); }
      const hash = hashStr(JSON.stringify(snap)), send = hash!==link.hash, ack = [...link.ack];
      const r = await call({action:"phoneMac", ack, ...(send ? {data} : {})});
      link.ack = link.ack.filter(id=>!ack.includes(id)); link.hash = hash; link.at = Date.now(); link.err = ""; await saveLink();
      const ops = r.ops||[]; if(!ops.length) return;
      await applyOps(ops);
    }
  }
  async function sync(){
    if(!hasChrome || !link || !link.on || document.hidden) return;
    if(busy){ again = true; return; }
    if(typing()){ later(5000); return; }
    busy = true;
    try{ await navigator.locks.request("lockin-phone", syncOnce); }
    catch(e){ link.err = e.message; await saveLink(); if(e.message==="not-linked"){ link.on = false; await saveLink(); } }
    busy = false; show();
    if(again){ again = false; later(1500); }
  }
  function later(ms){ clearTimeout(timerId); timerId = setTimeout(sync, ms); }

  // ----- linking -----
  const setupLink = ()=>{
    const m = String(state.tasksUrl).match(/^https:\/\/script\.google\.com\/macros\/s\/([\w-]+)\/exec$/);
    return PAGE_URL + "#" + new URLSearchParams(m ? {s:m[1], k:link.key} : {u:state.tasksUrl, k:link.key});
  };
  async function pair(){
    if(!state.mailKey) throw new Error("no-key");
    const key = newMailKey();
    await call({action:"phonePair", phoneKey:key});
    link = {on:true, key, applied:[], ack:[], hash:"", at:0, err:""}; await saveLink(); await sync();
    if(link.err) throw new Error(link.err);
  }
  async function unpair(){
    await call({action:"phonePair", phoneKey:""});                       // turned off in the script first, so a lost phone really is cut off
    link = {on:false, key:"", applied:[], ack:[], hash:"", at:0, err:""}; await saveLink();
  }
  const errText = (m)=> m==="no-key" || m==="bad-key" ? "Your Google script has an old key. Press <b>Copy script</b> above, paste it over the old one, then <b>Deploy → Manage deployments → ✎ → New version → Deploy</b>."
    : m==="unknown action" || m==="bad-reply" ? "Your Google script needs the new version first. Copy it above, paste it over the old one, then <b>Deploy → Manage deployments → ✎ → New version → Deploy</b>."
    : "Couldn't reach Google (" + esc(m) + "). It'll try again by itself.";
  let open = false;
  function show(){
    const box = $("phoneSetup"); if(!box) return;
    const on = !!(link && link.on), ready = state.tasksUrl && state.scriptV >= NEED_V;
    $("phoneMsg").innerHTML = !state.tasksUrl ? "Set up <b>Google sync</b> above first. That's how your phone and this browser reach each other."
      : !ready && !on ? "Your Google script needs the new version first: press <b>Copy script</b> in Google sync above, paste it over the old one, then <b>Deploy → Manage deployments → ✎ → New version → Deploy</b>, and press <b>Save & sync</b>."
      : on ? (link.err ? errText(link.err) : `Linked ✓ ${link.at ? "Synced " + mailAgo(link.at) + "." : ""} Changes from your phone show up here when a Lock In tab is open.`) : "";
    $("phoneLinkBtn").hidden = on || !ready; $("phoneShow").hidden = $("phoneOff").hidden = !on;
    $("phoneShow").textContent = open ? "Hide the code" : "Show the code";
    $("phoneOff").textContent = "Unlink my phone"; $("phoneQr").hidden = !(on && open); if(on && open) drawQr();
  }
  function drawQr(){
    const url = setupLink(), box = $("phoneQrImg"); if(box.dataset.u===url) return;
    const draw = ()=>{ const q = qrcode(0, "L"); q.addData(url); q.make(); box.innerHTML = q.createSvgTag({cellSize:4, margin:16, scalable:true}); box.dataset.u = url; };
    if(typeof qrcode!=="undefined") return draw();
    const s = document.createElement("script"); s.src = "lib/qrcode.js"; s.onload = draw; document.head.appendChild(s);
  }
  function wire(){
    const b = $("phoneSetup"); if(!b) return;
    const run = async (btn, fn)=>{ btn.disabled = true; try{ await fn(); show(); }catch(e){ show(); $("phoneMsg").innerHTML = errText(e.message); } btn.disabled = false; };
    $("phoneLinkBtn").onclick = (e)=> run(e.currentTarget, async ()=>{ await pair(); open = true; });
    $("phoneShow").onclick = ()=>{ open = !open; show(); };
    $("phoneOff").onclick = (e)=> e.currentTarget.textContent!=="Press again to unlink" ? (e.currentTarget.textContent = "Press again to unlink") : run(e.currentTarget, async ()=>{ await unpair(); open = false; });
    $("phoneCopy").onclick = async (e)=>{ const t = e.currentTarget; try{ await navigator.clipboard.writeText(setupLink()); t.textContent = "Copied ✓"; }catch(err){ t.textContent = "Copy failed"; } setTimeout(()=>{ t.textContent = "Copy the link instead"; }, 2500); };
  }
  async function init(){
    wire(); if(!hasChrome) return show();
    link = await store.get("phoneLink"); show();
    chrome.storage.onChanged.addListener((ch, area)=>{
      if(area!=="local") return;
      if(ch.phoneLink && !busy){ link = ch.phoneLink.newValue || null; show(); }
      if(ch.scriptV || ch.tasksUrl) setTimeout(show, 50);
      if(link && link.on && Object.keys(ch).some(k=>k in state && !BACKUP_SKIP.has(k) || k==="gtasks" || k==="canvasItems" || k==="calCache")) later(4000);
    });
    document.addEventListener("visibilitychange", ()=>{ if(!document.hidden) later(600); });
    setInterval(sync, 60e3); later(500);
  }
  init();
  return {show, sync, snapshot:()=>inPass(()=>snapshot()), pair, unpair, setupLink};
})();
