// ===== Locked → mistake log =====
// What you missed on a test or homework and why (Locked's home, or "Log what I missed" after Test done in Lock In).
// Each one comes back on its own review clock (1, 2, 4, 7, 14, 30 days). Lock In puts what's due on that day's tasks,
// one short task per class, and that task opens the review here.
// Kept in storage as `mistakes` (Lock In's backup and phone sync already carry it):
// {id, what, why, fix, subject, from, at, step, due, got (the day you got through the last review)}. Loaded before locked.js.
const MISS_WHY = {
  know:["Didn't know it", "Go back to the notes and learn it first, then try it again."],
  slip:["Careless slip", "Slow down on the last step and check signs, units and what you copied."],
  time:["Ran out of time", "Practice with a timer, and skip a stuck one sooner."],
  read:["Misread it", "Underline what it's actually asking before you start."],
  other:["Something else", ""]
};
const MISS_GAPS = [1,2,4,7,14,30];                  // same as REVIEW_GAPS in Lock In's app.js
let MISSES = [], MISS_ON = true, missAll = false;
const missLive = ()=> MISSES.filter(m=>!m.got);
const missDue = ()=>{ const dk = today(); return missLive().filter(m=>m.due <= dk); };
const missWhen = (m)=>{ const n = daysTo(m.due); return m.got ? "got it" : n<=0 ? "due" : n===1 ? "tomorrow" : n<7 ? dayName(m.due).split(",")[0] : dayName(m.due).split(",").slice(1).join(",").trim(); };
const missBack = (m)=> m.got ? "You've got it for good." : `Back ${missWhen(m)==="tomorrow" ? "tomorrow" : esc(dayName(m.due))}.`;
async function loadMisses(){ const v = await sget(["mistakes","missOn"]); MISSES = v.mistakes||[]; MISS_ON = v.missOn!==false; }
// always change the newest copy: Lock In or your phone may have saved since this page loaded
async function editMisses(fn){ await loadMisses(); const l = fn(MISSES); if(l) MISSES = l; await sset({mistakes:MISSES}); }
// one mistake, tried again: got it → comes back later; missed again → back tomorrow, from the start
function gradeMiss(m, ok){
  const dk = today(), n = ok ? (m.step||0) + 1 : 0;
  m.step = n; if(ok && n >= MISS_GAPS.length){ m.got = dk; return; }
  m.due = addDays(dk, ok ? MISS_GAPS[n] : 1); if(!ok) m.again = (m.again||0) + 1;
}
async function gradeMissId(id, ok){ let m; await editMisses(l=>{ m = l.find(x=>x.id===id); if(m) gradeMiss(m, ok); }); return m; }
// the pattern in what you miss: the reason behind half or more of the last 20 in a class (4+ logged)
function missPattern(){
  const by = {}, out = []; for(const m of MISSES.slice(-60)) (by[m.subject] = by[m.subject]||[]).push(m);
  for(const [s, all] of Object.entries(by)){
    const l = all.slice(-20), c = {}; if(l.length < 4) continue;
    l.forEach(m=>{ c[m.why] = (c[m.why]||0) + 1; });
    const [why, n] = Object.entries(c).sort((a,b)=>b[1]-a[1])[0];
    if(n >= l.length/2 && MISS_WHY[why] && why!=="other") out.push({s, why, n, of:l.length});
  }
  return out.sort((a,b)=>b.n-a.n)[0];
}
const missTags = (m)=> [m.subject!=="Other" && m.subject, (MISS_WHY[m.why]||MISS_WHY.other)[0], m.from].filter(Boolean).map(esc).join(" · ");
const missFix = (m)=> m.fix ? `<details class="ms-fix"><summary>Show the fix</summary>${esc(m.fix)}</details>` : "";
const missGrade = `<div class="ms-grade"><button class="ghost mini" data-g="ok">Got it</button><button class="ghost mini" data-g="no">Missed again</button></div>`;

function renderMisses(){
  const box = $("missHome"); if(!box) return; box.hidden = !MISS_ON; if(!MISS_ON) return;
  const live = missLive().sort((a,b)=>a.due.localeCompare(b.due)), due = missDue().length, got = MISSES.length - live.length, p = missPattern(), shown = missAll ? live : live.slice(0, 5);
  box.innerHTML = `<div class="card-h"><div><h2>Mistake log</h2>${live.length ? `<span class="muted small">${due ? `${due} to try again today` : "Nothing due today"}</span>` : ""}</div>
      <div class="row">${due ? `<button class="primary mini" data-ms="review">${I(IC.play,13)} Try them again</button>` : ""}<button class="ghost mini" data-ms="log">${I(IC2.plus,13)} Log a mistake</button></div></div>
    ${p ? `<div class="ms-tip">${I(IC.ai,16)}<span><b>${p.s==="Other" ? "Most of these" : esc(p.s)}: ${esc(MISS_WHY[p.why][0].toLowerCase())}</b> (${p.n} of ${p.of}). ${esc(MISS_WHY[p.why][1])}</span></div>` : ""}
    ${live.length ? `<div class="ms-list">${shown.map(m=>`<div class="miss ${m.due<=today() ? "due" : ""}" data-id="${esc(m.id)}"><div class="grow"><b>${esc(m.what)}</b><div class="small muted">${missTags(m)}</div>${missFix(m)}</div>
      <span class="ms-when">${esc(missWhen(m))}</span><button class="icon ms-x" title="Delete" aria-label="Delete this mistake">${I(IC.x,14)}</button></div>`).join("")}</div>`
      : `<div class="small muted">Missed something on a test or homework? Jot it down and it comes back until you've got it.</div>`}
    ${live.length > 5 ? `<button class="link small" data-ms="more">${missAll ? "Show less" : `Show all ${live.length}`}</button>` : ""}${got ? `<div class="small muted ms-got">${got} you've got down for good</div>` : ""}`;
}
// log mistakes: stays open so you can put in a few in a row
function openMissLog(o){
  o = o || {}; const names = allClasses(), list = [...names, "Other"], t = test();
  let why = "know", n = 0, picked = !!o.cls, cls = list.includes(o.cls) ? o.cls : "";
  if(!cls && !o.from && t) cls = classForTest(t);
  if(!list.includes(cls)) cls = "Other";
  const s = sheet(`${sheetHead(o.from ? esc(o.from) : "Mistake log", "What did you miss?")}
    <form id="msForm"><input class="in" id="msWhat" maxlength="300" placeholder="e.g. forgot to flip the inequality" aria-label="What did you miss?" autocomplete="off">
    <div class="ql">Why?</div><div class="row" id="msWhy">${Object.entries(MISS_WHY).map(([k,v])=>`<button type="button" class="ghost mini ${k===why?"on":""}" data-w="${k}">${v[0]}</button>`).join("")}</div>
    <input class="in" id="msFix" maxlength="600" placeholder="How to get it right (optional)" aria-label="How to get it right" autocomplete="off">
    <div class="ql">Class</div><div class="row" id="msCls">${list.map(c=>`<button type="button" class="ghost mini ${c===cls?"on":""}" data-c="${esc(c)}">${esc(c)}</button>`).join("")}</div>
    <input class="in" id="msFrom" maxlength="120" value="${esc(o.from||"")}" placeholder="From which test or homework? (optional)" aria-label="From" autocomplete="off">
    <div class="sh-f"><span class="small muted grow" id="msN"></span><button type="button" class="ghost" id="msDone">Close</button><button class="primary">Add</button></div></form>`);
  const q = (x)=> s.querySelector(x), mark = ()=>{ s.querySelectorAll("[data-w]").forEach(b=>b.classList.toggle("on", b.dataset.w===why)); s.querySelectorAll("[data-c]").forEach(b=>b.classList.toggle("on", b.dataset.c===cls)); };
  q("#msWhat").focus();
  s.addEventListener("input", ()=>{ if(picked) return; const c = classForTest({name:q("#msWhat").value+" "+q("#msFrom").value}); if(list.includes(c)){ cls = c; mark(); } });
  s.addEventListener("click", e=>{
    const w = e.target.closest("[data-w]"), c = e.target.closest("[data-c]");
    if(w){ why = w.dataset.w; mark(); } else if(c){ cls = c.dataset.c; picked = true; mark(); } else if(e.target.closest("#msDone")) closeSheet();
  });
  q("#msForm").addEventListener("submit", async e=>{
    e.preventDefault(); const what = q("#msWhat").value.trim(); if(!what) return q("#msWhat").focus();
    const dk = today(), fix = q("#msFix").value.trim(), from = q("#msFrom").value.trim();
    const m = {id:uid(), what, why, subject:cls, at:dk, step:0, due:addDays(dk, MISS_GAPS[0]), ...(fix ? {fix} : {}), ...(from ? {from} : {})};
    q("#msWhat").value = q("#msFix").value = ""; q("#msWhat").focus();
    await editMisses(l=>[...l, m]); renderMisses(); q("#msN").textContent = `${++n} added, back tomorrow`;
  });
}
// the review: one class's (from its task in Lock In) or everything due. The fix stays hidden until you've tried.
function openMissReview(cls, all){
  const list = (all ? missLive() : missDue()).filter(m=>!cls || m.subject===cls);
  const s = sheet(`${sheetHead(cls && cls!=="Other" ? esc(cls) : "Mistake log", "Try each one again")}
    <div class="ms-list">${list.length ? list.map(m=>`<div class="miss" data-id="${esc(m.id)}"><div class="grow"><b>${esc(m.what)}</b><div class="small muted">${missTags(m)}</div>${missFix(m)}${missGrade}</div></div>`).join("") : `<div class="small muted">All caught up here.</div>`}</div>
    <div class="sh-f"><span class="grow"></span><button class="primary" id="msDone">Done</button></div>`);
  s.addEventListener("click", async e=>{
    if(e.target.closest("#msDone")) return closeSheet();
    const b = e.target.closest("[data-g]"), el = b && b.closest(".miss"); if(!el || el.classList.contains("graded")) return;
    el.classList.add("graded"); const m = await gradeMissId(el.dataset.id, b.dataset.g==="ok");
    el.querySelector(".ms-grade").innerHTML = `<span class="small muted">${m ? missBack(m) : "That one's gone."}</span>`; renderMisses();
  });
}
function wireMisses(){
  $("missHome").addEventListener("click", async e=>{
    const b = e.target.closest("[data-ms]");
    if(b){ if(b.dataset.ms==="log") return openMissLog(); if(b.dataset.ms==="review") return openMissReview(); missAll = !missAll; return renderMisses(); }
    const x = e.target.closest(".ms-x"); if(!x) return;
    const id = x.closest(".miss").dataset.id, m = MISSES.find(y=>y.id===id); if(!m) return;
    await editMisses(l=>l.filter(y=>y.id!==id)); renderMisses();
    toast(`Deleted. <button class="link" id="msUndo">Undo</button>`, 7000);
    $("msUndo").onclick = async ()=>{ await editMisses(l=>l.some(y=>y.id===id) ? l : [...l, m]); renderMisses(); $("toast").hidden = true; };
  });
}
// opened from Lock In: ?miss=log (after Test done), ?miss=review (today's "Redo what you missed" task)
function missFromLink(q){
  const k = q.get("miss"); if(!k) return; $("missHome").scrollIntoView({block:"center"});
  if(k==="log") openMissLog({from:q.get("from")||"", cls:q.get("cls")||""}); else if(k==="review") openMissReview(q.get("cls")||"", q.get("all")==="1");
  const u = new URL(location.href); ["miss","from","cls","all"].forEach(p=>u.searchParams.delete(p)); history.replaceState(null, "", u);      // a reload shouldn't open it again
}
