// Mistake log, honest time guesses, Sunday recap, school breaks, and picking a backup to restore.
// Loaded right before app.js and uses its helpers ($, state, save, esc…). Nothing here runs until app.js calls it.

// ===== Mistake log (Settings → Planner → Mistake log) =====
// You log and redo them in Locked (locked-misses.js). Here: what's due today becomes one short task per class, on its own
// review clock (1, 2, 4, 7, 14, 30 days, like spaced review), and opening that task goes to Locked.
// state.mistakes: {id, what, why, fix, subject, from, at, step, due, got (day you got through the last review)}
const missOn = ()=> state.missOn !== false;
const missLive = ()=> (state.mistakes||[]).filter(m=>!m.got);
const missDue = (dk)=>{ const k = dk || logical().dk; return missLive().filter(m=>m.due <= k); };
function missGroups(dk){
  if(!missOn()) return [];
  const by = new Map(); for(const m of missDue(dk)){ if(!by.has(m.subject)) by.set(m.subject, []); by.get(m.subject).push(m); }
  return [...by].map(([subject, list])=>({subject, list}));
}
// one mistake, tried again: got it → comes back later; missed again → back tomorrow, from the start
function gradeMiss(m, ok){
  const dk = logical().dk, n = ok ? m.step + 1 : 0;
  if(ok && n >= REVIEW_GAPS.length){ m.got = dk; m.step = n; return; }
  m.step = n; m.due = addDays(dk, ok ? REVIEW_GAPS[n] : 1); if(!ok) m.again = (m.again||0) + 1;
}
// its task got checked off: everything still due in that class counts as "got it"
async function finishMisses(subject){
  const list = missDue().filter(m=>m.subject===subject); if(!list.length) return;
  const snap = list.map(m=>({...m})); list.forEach(m=>gradeMiss(m, true)); await save("mistakes");
  toast("Nice, went back over what you missed", `${list.length} from ${esc(subject==="Other" ? "your log" : subject)}. ${list.length===1 ? "It comes" : "They come"} back later to make sure. Missed any again?`, async ()=>{
    for(const o of snap){ const m = state.mistakes.find(x=>x.id===o.id); if(m){ Object.assign(m, o); delete m.got; } }
    await save("mistakes"); renderAll(); openLocked({miss:"review", cls:subject});
  }, "Pick which", 8000);
}
// which class's mistakes a task is about: the review task itself, or a "Fix your mistakes" study session
function missFor(t){
  if(!missOn()) return null;
  const u = String(t.recoUid||"");
  if(u.startsWith("m|")) return u.slice(2);
  return t.prepTech==="mistakes" && missLive().some(m=>m.subject===t.subject) ? t.subject : null;
}
// redone (or deleted) in Locked: today's review task for that class follows along
async function missSync(){
  let ch = false; const dk = logical().dk;
  for(const t of state.tasks.filter(t=>!t.done && String(t.recoUid||"").startsWith("m|"))){
    const s = t.recoUid.slice(2), left = missDue().filter(m=>m.subject===s), desc = left.map(m=>"• "+m.what).join("\n");
    if(left.length){ if(t.desc!==desc){ t.desc = desc; ch = true; } continue; }
    ch = true;
    if((state.mistakes||[]).some(m=>m.subject===s)){ t.done = true; t.doneOn = dk; t.doneAt = logical().mins; } else state.tasks = state.tasks.filter(x=>x!==t);
  }
  if(ch) await save("tasks"); return ch;
}

// ===== Honest time guesses (Settings → Planner → Honest time guesses) =====
// When you finish something, Lock In compares how long it was planned for with how long it took: the Lock in timer if it
// ran on it, else when you checked it off during its time (with any "10 more min"). After 3 in a class, new tasks there
// get stretched or trimmed to match. A length you type ("45 min") is always left alone.
// state.timeLog: {id, s:class, p:planned min, r:real min, d:day}
const guessOn = ()=> state.guessOn !== false;
const GUESS_MIN = 3;
function noteTime(t){
  try{
    if(timer.running && timer.task===t.id){ commitFocus(); timer.task = (topTask()||{}).id || null; saveSession(); }     // the timer moves on to the next task
    const spent = (state.timeSpent||{})[t.id] || 0; if(state.timeSpent && t.id in state.timeSpent){ delete state.timeSpent[t.id]; save("timeSpent"); }
    if(t.prepFor || /^[rfm]\|/.test(t.recoUid||"")) return;                                     // study sessions and reviews have a set length
    const slot = t.from!=null && t.to!=null ? t.to - t.from : null, {dk} = logical();
    const plan = t.timeSet || t.fixedTime ? (t.planLen ?? slot) : (t.base ?? t.est ?? t.planLen ?? slot); if(!plan) return;
    let real = spent >= 5 ? spent : null;
    if(real==null && slot!=null && t.date===dk && t.doneAt!=null){
      const at = t.doneAt - t.from;
      if(at >= 5 && at <= slot) real = at; else if(at > slot && at <= slot + CHECK_LATE && (state.checks[dk]||{})["t:"+t.id]==="done") real = slot;   // said Done at the check-in
    }
    if(real==null || real < plan*.25 || real > plan*4) return;                                   // forgot the timer, or checked it off way before/after
    state.timeLog = [...(state.timeLog||[]).filter(x=>x.id!==t.id), {id:t.id, s:t.subject||"Other", p:Math.round(plan), r:Math.round(real), d:dk}].slice(-200);
    save("timeLog");
  }catch(e){}
}
function dropTime(t){ if((state.timeLog||[]).some(x=>x.id===t.id)){ state.timeLog = state.timeLog.filter(x=>x.id!==t.id); save("timeLog"); } }
// how a class usually goes: the middle of your last 10 (so one weird day doesn't count for much). 1.3 = takes 30% longer
function paceOf(subject){
  const l = (state.timeLog||[]).filter(x=>x.s===subject).slice(-10); if(!l.length) return null;
  const r = l.map(x=>x.r/x.p).sort((a,b)=>a-b), k = r.length>>1, mid = r.length%2 ? r[k] : (r[k-1]+r[k])/2;
  return {n:l.length, f:Math.max(.5, Math.min(2, mid)), ready:l.length >= GUESS_MIN};
}
function learnedLen(n, t){
  if(!guessOn()) return n;
  const p = paceOf(t.subject||"Other"); if(!p || !p.ready || Math.abs(p.f-1) < .1) return n;
  return Math.max(10, Math.min(180, Math.round(n*p.f/5)*5));
}
function guessHint(text, subj){
  const t = {text, subject:subj}; if(typedLen(t)) return "";
  const a = rawLen(t), b = learnedLen(a, t); return a===b ? "" : ` · ${durTxt(b)}, since ${subj==="Other" ? "these" : "it"} usually ${b>a ? "runs over" : "goes faster"}`;
}

// ===== School breaks (Settings → Planner → School breaks) =====
// Dates you set once. On weekdays in a break your classes come off the schedule and a light plan goes on instead;
// the day after, everything's back by itself. Nothing in your normal schedule or class list changes.
function breakOn(dk){ return (state.schoolBreaks||[]).find(b=>b.from && b.to && dk >= b.from && dk <= b.to) || null; }
const breakWeekday = (dk, dow)=> !!breakOn(dk) && isSchoolDay(dow);
const lightPlan = ()=> state.breakPlan || [{s:"11:00", e:"12:00", what:"One useful hour", subj:"Flex"},
  ...(routines().length ? [{s:"19:00", e:"20:00", what:routines()[0].name, subj:"routine:"+routines()[0].id}] : [])];
const breakBlocks = (dk, dow)=> breakWeekday(dk, dow) ? lightPlan() : null;             // weekends keep their own plan
function backOn(b){ let k = addDays(b.to, 1), i = 0; while(i++ < 14 && (breakOn(k) || !isSchoolDay(dowOf(k)))) k = addDays(k, 1); return k; }
function breakFlag(dk){
  const b = breakOn(dk); if(!b) return "";
  return `<div class="rem-flags brk-flag">${ic("sun")} <span><b>${esc(b.name||"School break")}</b> · classes are off, back ${esc(shortDay(backOn(b)))}</span></div>`;
}
// the schedule editor on a break day: "every Tuesday" would overwrite your real school week, so it offers all break days instead
function breakEditor(dk, dow){
  const on = breakWeekday(dk, dow);
  $("saveGroup").classList.toggle("hidden", on); $("saveAll").classList.toggle("hidden", on);
  if(on){ $("saveWeekly").textContent = "Save for all break days"; $("editNote").textContent = "This is your light plan for school breaks. Your normal school week isn't touched."; }
}
async function saveBreakPlan(dk){ state.breakPlan = readRows(); delete state.dayPlans[dk]; await save("breakPlan"); await save("dayPlans"); closeEditor(); renderAll(); toast("Saved for break days", "Your school week stays how it was."); }
async function resetBreakPlan(dk){ state.breakPlan = null; delete state.dayPlans[dk]; await save("breakPlan"); await save("dayPlans"); closeEditor(); renderAll(); }
function renderBreakRows(){
  const box = $("brRows"); if(!box) return; const dk = logical().dk;
  const l = (state.schoolBreaks||[]).slice().sort((a,b)=>(a.from||"").localeCompare(b.from||""));
  box.innerHTML = l.map(b=>`<div class="br-row ${b.to && b.to < dk ? "past" : ""}" data-id="${esc(b.id)}"><input class="br-name" value="${esc(b.name||"")}" placeholder="Winter break" aria-label="Name" maxlength="40">
    <input type="date" class="br-from" value="${esc(b.from||"")}" aria-label="First day off"><span class="muted">to</span><input type="date" class="br-to" value="${esc(b.to||"")}" min="${esc(b.from||"")}" aria-label="Last day off">
    <button class="x" title="Remove this break" aria-label="Remove this break">✕</button>
    <span class="small muted br-note">${!b.from || !b.to ? "Pick the first and last day off" : b.to < dk ? "Over" : `${b.from <= dk ? "On now" : `Starts ${esc(shortDay(b.from))}`} · classes back ${esc(shortDay(backOn(b)))}`}</span></div>`).join("")
    || `<div class="small muted">No breaks yet. Add one and your classes turn off for those days.</div>`;
  $("brCap").innerHTML = [30,45,60,90,120].map(m=>`<option value="${m}" ${m===(state.breakCap||60)?"selected":""}>${durTxt(m)}</option>`).join("");
}

// ===== Sunday recap (Settings → Planner → Weekly recap) =====
// A card at the top of the planner on your recap day (and the day after, until you close it): what you finished,
// what keeps getting pushed, what you missed, and what's coming up.
const recapDay = ()=> state.recapDay ?? 0;
var recapForce = false;
function recapFor(){                                              // the recap day it's for, or null if it isn't time
  const {dk, dow} = logical(), back = (dow - recapDay() + 7) % 7;
  if(recapForce) return dk;
  if(state.recapOn===false || back > 1) return null;
  const k = addDays(dk, -back); return state.recapSeen===k ? null : k;
}
const slipsOf = (t, dk)=> Math.max(t.slips||0, t.carriedFrom ? daysBetween(t.carriedFrom, dk) : 0, t.date < dk ? daysBetween(t.date, dk) : 0);
function recapData(k){
  const dk = logical().dk, from = addDays(k, -6), inWk = d=> d && d >= from && d <= k;
  const done = state.tasks.filter(t=>t.done && inWk(t.doneOn)), by = {};
  done.forEach(t=>{ const s = t.subject||"Other"; by[s] = (by[s]||0) + 1; });
  let focus = 0; for(let i=0;i<7;i++) focus += ((state.focusLog||{})[addDays(from, i)]||{m:0}).m;
  const pushed = state.tasks.filter(t=>!t.done && !/^[rfm]\|/.test(t.recoUid||"")).map(t=>({t, n:slipsOf(t, dk)})).filter(x=>x.n>=2).sort((a,b)=>b.n-a.n);
  const end = addDays(k, 7), next = upcomingItems(true).filter(x=>x.date).map(x=>({title:cleanTitle(x.title), dk:ymd(x.date), test:isTestTitle(x.title)}))
    .filter(x=>x.dk >= dk && x.dk <= end).sort((a,b)=>b.test-a.test || a.dk.localeCompare(b.dk));
  const miss = missOn() ? (state.mistakes||[]).filter(m=>inWk(m.at)) : [];
  const over = guessOn() ? CLASSES.map(c=>({c:c.name, p:paceOf(c.name)})).filter(x=>x.p && x.p.ready && x.p.f >= 1.15 && state.timeLog.some(l=>l.s===x.c && inWk(l.d))).sort((a,b)=>b.p.f-a.p.f)[0] : null;
  return {from, k, done, by:Object.entries(by).sort((a,b)=>b[1]-a[1]), focus, pushed, next, miss, over};
}
function renderRecap(){
  const el = $("recapCard"); if(!el) return;
  const k = recapFor(); if(!k){ if(!el.hidden){ el.hidden = true; el.innerHTML = ""; } return; }
  const r = recapData(k), sd = d=>shortDay(d).split(",").slice(1).join(",").trim(), wd = d=>daysBetween(logical().dk, d)===0 ? "today" : shortDay(d).split(",")[0], br = breakOn(addDays(logical().dk, 1));
  el.innerHTML = `<div class="rc-head"><h2>Your week</h2><span class="muted small">${esc(sd(r.from))} to ${esc(sd(r.k))}</span><button class="icon-btn rc-x" title="Close until next week" aria-label="Close the recap"><svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.6" stroke-linecap="round"><path d="M6 6l12 12M18 6L6 18"/></svg></button></div>
    <div class="rc-cols">
      <div><h3>${ic("check")} Finished</h3><div class="rc-big">${r.done.length}<span>task${r.done.length===1?"":"s"}${r.focus>=5 ? ` · ${fmtLen(Math.round(r.focus))} locked in` : ""}</span></div>
        <div class="rc-tags">${r.by.slice(0,4).map(([s,n])=>`<span style="--cc:${classColor(s)}"><i></i>${esc(s)} ${n}</span>`).join("")}</div>
        ${r.miss.length ? `<div class="muted small rc-l">${r.miss.length} mistake${r.miss.length===1?"":"s"} logged, coming back for review</div>` : ""}${r.over ? `<div class="muted small rc-l">${esc(r.over.c)} runs about ${Math.round((r.over.p.f-1)*100)}% over, so it gets more time now</div>` : ""}</div>
      <div><h3>${ic("later")} Kept getting pushed</h3>${r.pushed.length ? `<ul>${r.pushed.slice(0,4).map(x=>`<li data-id="${esc(x.t.id)}"><span class="grow">${esc(x.t.text)}<em>${x.n} times</em></span><button class="sh-link rc-drop" title="Take it off your list">Drop</button></li>`).join("")}</ul>${r.pushed.length>4 ? `<div class="muted small rc-l">and ${r.pushed.length-4} more</div>` : ""}` : `<div class="muted small">Nothing. You got to everything.</div>`}</div>
      <div><h3>${ic("cal")} Coming up</h3>${r.next.length ? `<ul>${r.next.slice(0,5).map(x=>`<li class="${x.test?"test":""}"><span class="grow">${esc(x.title)}</span><b>${esc(wd(x.dk))}</b></li>`).join("")}</ul>${r.next.length>5 ? `<div class="muted small rc-l">and ${r.next.length-5} more</div>` : ""}` : `<div class="muted small">${br ? `Nothing due. Enjoy ${esc(br.name||"the break")}.` : "Nothing due in the next week."}</div>`}</div>
    </div>`;
  el.hidden = false;
}

// ===== Pick a backup and restore it =====
// Shows the last 14 days saved in your Drive (or one copy / file), says what's in it, and only replaces things after you
// click. What you have now is kept on this computer first, so a restore can be undone for a week.
function openRestore({days, one}){
  const ov = document.createElement("div"); ov.className = "overlay restore-ov"; ov.id = "restoreModal";
  let b = one || null, busy = false;
  const n = (x, w)=> x ? `${x} ${w}${x===1?"":"s"}` : "";
  const inside = c=>{ const d = c.data||{}; return [n((d.tasks||[]).filter(t=>!t.done).length, "open task"), n((d.noteList||[]).length, "note"), n((d.projects||[]).length, "project"), n((d.mistakes||[]).length, "mistake"), n(Object.keys(d.templates||{}).length, "saved schedule day"), c.locked && c.locked.locked ? "your Locked notes and cards" : ""].filter(Boolean).join(", ") || "just settings"; };
  ov.innerHTML = `<div class="card modal rs" role="dialog" aria-label="Restore a backup"><h2>Restore a backup</h2>
    ${days ? `<div class="small muted">Pick the day you want to go back to.</div><div class="rs-days">${days.map((d,i)=>`<button type="button" data-id="${esc(d.id)}"><b>${esc(shortDay(d.day))}</b><span class="muted small">${esc(new Date(d.at).toLocaleTimeString([], {hour:"numeric", minute:"2-digit"}))} · ${Math.max(1, Math.round(d.size/1024))} KB${i===0 ? " · newest" : ""}</span></button>`).join("")}</div>` : ""}
    <div class="rs-info"></div><div class="tp-actions"><button class="ghost rs-no">Cancel</button><button class="primary rs-go" disabled>Replace my Lock In</button></div></div>`;
  document.body.appendChild(ov);
  const q = s=>ov.querySelector(s), shut = ()=>{ if(!busy){ ov.remove(); document.removeEventListener("keydown", esc1, true); } };
  const esc1 = e=>{ if(e.key==="Escape"){ e.stopPropagation(); shut(); } }; document.addEventListener("keydown", esc1, true);
  ov.addEventListener("mousedown", e=>{ if(e.target===ov) shut(); }); q(".rs-no").onclick = shut;
  const info = ()=>{ q(".rs-go").disabled = !b;
    q(".rs-info").innerHTML = b ? `<b>From ${esc(b.savedAt ? fmtWhen(b.savedAt) : "an earlier backup")}</b><div class="small muted">Has ${esc(inside(b))}.</div><div class="small">This replaces the schedule, tasks, notes and settings you have now. Lock In keeps a copy of what you have first, so you can undo it.</div>` : ""; };
  info(); q(b ? ".rs-no" : ".rs-days button").focus();
  let asked = 0;
  if(days) q(".rs-days").onclick = async e=>{
    const d = e.target.closest("[data-id]"); if(!d || busy) return; const me = ++asked;
    ov.querySelectorAll(".rs-days button").forEach(x=>x.classList.toggle("on", x===d)); b = null; info(); q(".rs-info").textContent = "Getting it from your Drive…";
    let got = null; try{ const r = await gtasksCall({action:"getBackup", id:d.dataset.id}); got = r && r.ok && r.data ? JSON.parse(r.data) : null; }catch(e){}
    if(me!==asked) return;                                              // picked another day while this one loaded
    if(got && got.app==="Lock In" && got.data){ b = got; info(); } else q(".rs-info").textContent = "Couldn't open that one. Try again, or pick another day.";
  };
  q(".rs-go").onclick = async ()=>{ if(!b || busy) return; busy = true; q(".rs-go").textContent = "Restoring…"; const ok = await doRestore(b, true); if(!ok){ busy = false; q(".rs-go").textContent = "Replace my Lock In"; } };
}
const putLocal = o=> new Promise(res=>chrome.storage.local.set(o, ()=>res(!chrome.runtime.lastError)));
async function doRestore(b, keep){
  if(keep && !(await putLocal({restoreUndo:{at:Date.now(), copy:await fullBackup()}}))){ toast("Didn't restore", "Lock In couldn't save a copy of what you have now, so nothing was changed."); return false; }
  const data = {}; for(const k of Object.keys(b.data)) if(k in state && !BACKUP_SKIP.has(k)) data[k] = b.data[k];
  for(const k of ["locked","lockedCourses"]) if(b.locked && b.locked[k]) data[k] = b.locked[k];
  if(!(await putLocal(data))){ toast("Didn't restore", "Your browser wouldn't save it. Nothing was changed."); return false; }
  if(!keep) await new Promise(res=>chrome.storage.local.remove("restoreUndo", res));
  try{ localStorage.setItem("lockin-layout", JSON.stringify(data.layout || state.layout)); sessionStorage.setItem("lockin-restored", keep ? "1" : "2"); }catch(e){}
  location.reload(); return true;
}
async function undoRestore(){ const u = await store.get("restoreUndo"); if(!u || !u.copy) return toast("Nothing to undo", "That copy is gone."); doRestore(u.copy, false); }
async function showUndoRestore(){
  const b = $("undoRestore"); if(!b) return; const u = await store.get("restoreUndo");
  if(u && Date.now() - u.at > 7*864e5) chrome.storage.local.remove("restoreUndo");
  b.hidden = !(u && u.copy && Date.now() - u.at <= 7*864e5);
}
function driveNote(){
  const el = $("driveNote"); if(!el) return; let st = ""; try{ st = localStorage.getItem("lockin-cloud-drive") || ""; }catch(e){}
  el.hidden = !state.tasksUrl || (state.scriptV >= 3 && st!=="error");
  $("driveNoteT").innerHTML = state.scriptV >= 3 ? "Google hasn't let the script use your Drive yet. Do steps 2 and 3." : "Right now Google only keeps your newest copy. To keep the last 14 days in your Drive, update your Google script once:";
  showUndoRestore();
}

// ===== Settings for all of the above =====
function applyPlusSettings(){
  const seg = (id, on)=> document.querySelectorAll(`#${id} [data-v]`).forEach(b=>b.classList.toggle("on", (b.dataset.v==="on") === on));
  if(!$("missSeg")) return;
  seg("missSeg", missOn()); seg("guessSeg", guessOn()); seg("recapSeg", state.recapOn!==false);
  const n = missLive().length;
  $("missNote").innerHTML = !missOn() ? "Off: the log is hidden in Locked and nothing comes back. What you logged is kept." : `Log them in <button class="sh-link" id="missOpen">Locked</button>, or right after you hit Test done. ${state.srOn===false ? "Spaced review is off, so due ones wait in Suggestions." : "Each one comes back the next day, then further and further apart, as one short task per class."}${n ? ` <b>${n}</b> in your log right now.` : ""}`;
  const names = [...new Set((state.timeLog||[]).map(x=>x.s))], rows = names.map(s=>({s, p:paceOf(s)})).sort((a,b)=>b.p.ready-a.p.ready || b.p.f-a.p.f);
  $("guessNote").textContent = guessOn() ? "Run the Lock in timer or check things off when you finish, and it learns by itself. It needs 3 finished tasks in a class first. If you type a length, like 45 min, it uses that." : "Off: every task gets the standard guess.";
  $("guessRows").innerHTML = !guessOn() ? "" : rows.map(({s,p})=>{ const m = Math.round(30*p.f/5)*5, same = Math.abs(p.f-1) < .1;
    return `<div class="gs-row" style="--cc:${classColor(s)}"><i></i><b>${esc(s)}</b><span class="muted small">${!p.ready ? `${p.n} of ${GUESS_MIN} finished, still learning` : same ? "right on time" : `a 30 min guess becomes ${m} min`}</span><button class="x" data-s="${esc(s)}" title="Forget this one and start over" aria-label="Forget ${esc(s)}">✕</button></div>`; }).join("");
  $("recapDaySel").value = String(recapDay()); $("recapOpts").style.display = state.recapOn===false ? "none" : "";
  renderBreakRows();
}
document.addEventListener("click", async e=>{
  const t = e.target; if(!t.closest) return;
  const v = t.closest("#missSeg [data-v], #guessSeg [data-v], #recapSeg [data-v]");
  if(v){ const k = {missSeg:"missOn", guessSeg:"guessOn", recapSeg:"recapOn"}[v.parentElement.id]; state[k] = v.dataset.v==="on"; await save(k);
    if(k==="recapOn") recapForce = false;
    if(k==="missOn" && !state.missOn){ state.tasks = state.tasks.filter(x=>x.done || !String(x.recoUid||"").startsWith("m|")); await save("tasks"); }
    applyPlusSettings(); renderAll(); return; }
  const g = t.closest("#guessRows .x"); if(g){ const before = state.timeLog; state.timeLog = before.filter(x=>x.s!==g.dataset.s); await save("timeLog"); applyPlusSettings();
    toast(`Forgot ${g.dataset.s}`, "It starts learning again from here.", async ()=>{ state.timeLog = before; await save("timeLog"); applyPlusSettings(); }); return; }
  if(t.closest("#recapNow")){ recapForce = true; renderRecap(); $("settings").classList.add("hidden"); reveal(); $("recapCard").scrollIntoView({block:"start", behavior:"smooth"}); return; }
  if(t.closest("#recapCard .rc-x")){ const k = recapFor(); recapForce = false; const {dk, dow} = logical(), back = (dow - recapDay() + 7) % 7;
    if(k && back <= 1){ state.recapSeen = addDays(dk, -back); await save("recapSeen"); } renderRecap(); return; }
  const dr = t.closest("#recapCard .rc-drop"); if(dr){ const x = state.tasks.find(y=>y.id===dr.closest("li").dataset.id); if(!x) return; const before = state.tasks.slice();
    state.tasks = state.tasks.filter(y=>y!==x); await save("tasks"); renderAll(); toast("Dropped it", esc(x.text), async ()=>{ state.tasks = before; await save("tasks"); renderAll(); }); return; }
  if(t.closest("#brAdd")){ state.schoolBreaks = [...(state.schoolBreaks||[]), {id:Math.random().toString(36).slice(2), name:"", from:"", to:""}]; await save("schoolBreaks"); renderBreakRows(); const r = $("brRows").querySelector(".br-row"); if(r) r.querySelector(".br-name").focus(); return; }
  const bx = t.closest("#brRows .x"); if(bx){ const before = state.schoolBreaks; state.schoolBreaks = before.filter(b=>b.id!==bx.closest(".br-row").dataset.id); await save("schoolBreaks"); renderBreakRows(); renderAll();
    toast("Break removed", "Classes are back on for those days.", async ()=>{ state.schoolBreaks = before; await save("schoolBreaks"); renderBreakRows(); renderAll(); }); return; }
  if(t.closest("#missOpen")) return openLocked({miss:"open"});
  if(t.closest("#undoRestore")) return undoRestore();
});
document.addEventListener("change", async e=>{
  const t = e.target;
  if(t.id==="recapDaySel"){ state.recapDay = +t.value; await save("recapDay"); renderAll(); }
  else if(t.id==="brCap"){ state.breakCap = +t.value; await save("breakCap"); renderAll(); }
  else if(t.closest && t.closest("#brRows")){ const b = state.schoolBreaks.find(x=>x.id===t.closest(".br-row").dataset.id); if(!b) return;
    if(t.matches(".br-name")) b.name = t.value.trim(); else { b[t.matches(".br-from") ? "from" : "to"] = t.value; if(b.from && b.to && b.to < b.from){ if(t.matches(".br-from")) b.to = b.from; else b.from = b.to; } }
    await save("schoolBreaks"); renderBreakRows(); renderAll(); }
});
// once the page is idle: say the restore worked, and tidy up timer minutes for tasks that are gone
function initPlus(){
  let r = null; try{ r = sessionStorage.getItem("lockin-restored"); sessionStorage.removeItem("lockin-restored"); }catch(e){}
  if(r==="1") toast("Restored", "Your backup is in. Not what you wanted?", ()=>undoRestore(), "Undo"); else if(r==="2") toast("Put back", "You're back to how it was before the restore.");
  const ids = new Set(state.tasks.map(t=>t.id)), old = Object.keys(state.timeSpent||{}).filter(k=>!ids.has(k));
  if(old.length){ old.forEach(k=>delete state.timeSpent[k]); save("timeSpent"); }
}
