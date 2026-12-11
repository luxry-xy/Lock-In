// ===== storage (chrome.storage when installed as extension, localStorage otherwise) =====
const hasChrome = typeof chrome!=="undefined" && chrome.storage && chrome.storage.local;
const store = {
  get: (k)=> new Promise(res=>{
    if(hasChrome) chrome.storage.local.get(k, v=>res(v[k]));
    else { try{ res(JSON.parse(localStorage.getItem(k))); }catch(e){ res(null); } }
  }),
  set: (k,v)=> new Promise(res=>{
    if(hasChrome) chrome.storage.local.set({[k]:v}, res);
    else { try{ localStorage.setItem(k, JSON.stringify(v)); }catch(e){} res(); }
  })
};

const $ = (id)=>document.getElementById(id);
const pad = (n)=>String(n).padStart(2,"0");
const ymd = (d)=>`${d.getFullYear()}-${pad(d.getMonth()+1)}-${pad(d.getDate())}`;
const esc = (s)=>String(s??"").replace(/[&<>"]/g,c=>({"&":"&amp;","<":"&lt;",">":"&gt;",'"':"&quot;"}[c]));
const hhmmToMin = (s)=>{ const [h,m]=s.split(":").map(Number); return h*60+m; };
const minToHHMM = (m)=>`${pad(Math.floor(m/60)%24)}:${pad(Math.round(m%60))}`;
const fmt = (m)=>{ m=Math.round(m)%1440; let h=Math.floor(m/60), mi=m%60; const ap=h>=12?"pm":"am"; h=h%12||12; return `${h}:${pad(mi)}${ap}`; };
const DAY_START = 240;      // your "day" runs 4:00 am → 4:00 am, so late nights still count as today
const HOME_DEFAULT = 960;   // 4:00 pm

// ===== theme colors (⚙︎ Settings → Colors) =====
const THEME_DEFAULTS = {text:"#e8eaf0", muted:"#8b91a1", clock:"#f4f4f4", bg:"#0f1115", card:"#171a21"};
const THEME_LIGHT = {text:"#1b1e25", muted:"#5f6674", clock:"#17191e", bg:"#f3f4f7", card:"#ffffff"};   // light mode
const prefersLight = ()=> !!(window.matchMedia && matchMedia("(prefers-color-scheme: light)").matches);
const lum = (hex)=>{ const n=parseInt(String(hex).slice(1),16); return (0.299*(n>>16&255)+0.587*(n>>8&255)+0.114*(n&255))/255; };
function setThemeVars(th, mode){
  const base = mode==="light" ? THEME_LIGHT : THEME_DEFAULTS;
  const t = {...base, ...(th||{})}, root = document.documentElement, r = root.style;
  for(const k of ["text","muted","clock","bg","card"]) r.setProperty("--"+k, t[k]);
  const custom = th && Object.keys(th).some(k=>k in base && th[k]!==base[k]);
  if(custom || mode==="light") r.setProperty("--line", `color-mix(in srgb, ${t.text} ${mode==="light" ? 13 : 11}%, ${t.card})`); else r.removeProperty("--line");
  r.background = t.bg;
  root.classList.toggle("light", lum(t.bg) > 0.6);
}


// First frame: draw the clock and put the cursor in the search bar right away (before anything else loads)
(function firstPaint(){
  const now = new Date(), txt = `${now.getHours()%12 || 12}:${pad(now.getMinutes())}`;
  try{                                                                   // no flash of the wrong colors/background
    const bg = localStorage.getItem("lockin-bg");
    if(bg==="blank") document.body.classList.add("no-art");
    const th = JSON.parse(localStorage.getItem("lockin-theme")||"{}"); setThemeVars(th, th._mode);
    const w = bg==="custom" && localStorage.getItem("lockin-wall");
    if(w){ $("wallImg").style.backgroundImage = `url("${w}")`; document.body.classList.add("has-wall"); }
  }catch(e){}
  const c = $("clock"); if(c.dataset.t !== txt){ c.dataset.t = txt; c.innerHTML = ClockFace.svg(txt) + `<span class="ampm">${now.getHours()<12?"AM":"PM"}</span>`; }
  if(document.activeElement===document.body) $("search").focus({preventScroll:true});   // boot.js already did this
  requestAnimationFrame(()=>requestAnimationFrame(()=>document.body.classList.remove("boot")));
})();

let state = { tasks:[], calDone:{}, arrival:{}, templates:{}, dayPlans:{}, sleepLog:[], accent:"#7c9cff", dim:45, lockText:100,
              taskTab:"tasks", reminders:[], calEnds:{}, autoBackup:true, calMoves:{}, moveQueue:[], hole:null, holeTheme:false, sceneTint:false, nstar:"both", space:null, mode:"dark", themeLight:{}, doneQueue:[], doneCatchUp:false,
              projects:[], reviews:[], focusLog:{}, blockSite:false,
              bg:"art", wall:"", wallDim:35, wallBw:false, theme:{}, googleSuggest:true, hintsSeen:false, setupDone:false,
              categories:null, homeOn:null, homeBase:960, homeDays:"weekdays", focusMin:25, notes:"", noteList:[], searchHist:[], dueItems:[], classes:null, skills:[], tasksUrl:"", gtasks:null, gtasksAt:0, gtasksError:"",
              todoUrl:"", todoCache:null, todoAt:0, todoError:"", todoDone:{},
              icalUrls:[], calCache:null, calFetchedAt:0, calError:"", recoHidden:{} };
// one storage read for everything (was one read per setting)
async function load(){
  const keys = Object.keys(state);
  if(hasChrome){ const all = await new Promise(res=>chrome.storage.local.get(keys, res)); for(const k of keys) if(all[k]!=null) state[k] = all[k]; }
  else for(const k of keys){ const v = await store.get(k); if(v!=null) state[k]=v; }
}
const save = (k)=>store.set(k, state[k]);

// Logical "today" (rolls over at 4 am)
function logical(ts){
  const now = ts ? new Date(ts) : new Date();
  let mins = now.getHours()*60 + now.getMinutes() + now.getSeconds()/60;
  const d = new Date(now); d.setHours(0,0,0,0);
  if(mins < DAY_START){ d.setDate(d.getDate()-1); mins += 1440; }
  return {date:d, dk:ymd(d), dow:d.getDay(), mins};
}
const isSchoolDay = (dow)=> dow>=1 && dow<=5;
// convert a clock time to "minutes in my day" (after-midnight times land after 24:00)
const dayMin = (m)=> m < DAY_START ? m+1440 : m;
// "Got home at" (optional — off unless turned on in Settings)
const homeActive = (dow)=> !!state.homeOn && (state.homeDays==="all" || isSchoolDay(dow));
const homeBase = ()=> dayMin(state.homeBase ?? HOME_DEFAULT);

// ===== one-time hints: the gray "how to" text only shows the first time someone opens Lock In =====
let showHints = true;                                     // set once saved state loads (see boot)
const hint = (html, cls="muted small")=> showHints ? `<li class="${cls}">${html}</li>` : "";

// ===== schedule =====
function baseBlocks(dk, dow){
  return (state.dayPlans[dk] || state.templates[dow] || defaultBlocks(dow)).map(b=>({...b}));
}
function todaysBlocks(){
  const {dk, dow} = logical();
  let blocks = baseBlocks(dk, dow).map(b=>{
    let s = dayMin(hhmmToMin(b.s)), e = dayMin(hhmmToMin(b.e));
    if(e<=s) e+=1440;
    return {s, e, what:b.what, subj:b.subj, kind:KIND(b.subj)};
  });
  if(homeActive(dow)){
    const base = homeBase(), delta = (state.arrival[dk] ?? base) - base;
    blocks.forEach(b=>{ if(b.s>=base){ b.s+=delta; b.e+=delta; } });
  }
  // Timed tasks take over their slot; overlapping blocks get trimmed around them.
  const timed = state.tasks.filter(t=>t.date===dk && t.from!=null).map(t=>({s:t.from, e:t.to, what:t.text, subj:t.subject, kind:"task", task:t}));
  for(const t of timed){
    const next = [];
    for(const b of blocks){
      if(b.e<=t.s || b.s>=t.e){ next.push(b); continue; }
      if(b.s < t.s) next.push({...b, e:t.s});
      if(b.e > t.e) next.push({...b, s:t.e});
    }
    blocks = next;
  }
  // Label "Big class" blocks with your Big classes — whichever has something coming up first
  const order = bigClassOrder(); let bi = 0;
  blocks.forEach(b=>{ if(b.subj==="Big class"){ const s = order[bi++ % order.length]; b.subj = s; b.what = `${b.what}: ${s}`; } });
  blocks = blocks.filter(b=>b.e-b.s>=5);
  // Tasks without a time go into the next block that fits: same class first, then your study block types, then any non-break block
  const nowM = logical().mins;
  const open = state.tasks.filter(t=>!t.done && t.from==null && (t.date===dk || t.date<dk));
  const fits = (b)=> b.e > nowM;
  for(const t of open){
    const b = blocks.find(b=>fits(b) && b.subj===t.subject)
           || blocks.find(b=>fits(b) && ((catOf(b.subj)||{}).kind==="study" || ["Homework","Flex"].includes(b.subj)))
           || blocks.find(b=>fits(b) && !["rest","free","task"].includes(b.kind));
    if(b) (b.queue = b.queue || []).push(t);
  }
  blocks = blocks.concat(timed);
  return blocks.sort((a,b)=>a.s-b.s);
}
// ===== Google Tasks → suggestions =====
function detectSubject(title){
  const norm = (s)=> String(s).toLowerCase().replace(/[^a-z0-9]/g,"");
  const t = norm(title);
  for(const c of CLASSES){
    const keys = [c.name, c.name.replace(/^ap\s+/i,""), ...(c.keys||"").split(",")].map(norm).filter(k=>k.length>=3);
    if(keys.some(k=>t.includes(k))) return c.name;
  }
  return "Other";
}
const cleanTitle = (t)=> String(t||"").replace(/\\([,;\\])/g,"$1").replace(/\\n/g," ").replace(/\s*\[[^\]]*\]\s*/g," ").replace(/\s+/g," ").trim();
const dueDate = (due)=>{ const [y,m,d]=due.slice(0,10).split("-").map(Number); return new Date(y,m-1,d); };
// Everything for "Coming up": your To-do calendar first, plus Google Tasks (backup) if connected
// a date moved to another day (keeps the time of day, unless it's all-day)
function movedDate(d, dk, dateOnly){
  if(!dk) return d;
  const [y,m,dd] = dk.split("-").map(Number);
  return dateOnly ? new Date(y, m-1, dd) : new Date(y, m-1, dd, d.getHours(), d.getMinutes());
}
function upcomingItems(all){
  const today = new Date(logical().date);
  const oldest = new Date(today); oldest.setDate(oldest.getDate()-3);
  const out = [], seen = new Set();
  const myDesc = {}; for(const t of (state.dueItems||[])) if(t.desc) myDesc[t.title.toLowerCase()+"|"+t.date] = t.desc;
  if(state.todoUrl && state.todoCache) for(const e of state.todoCache){
    const key = "c|"+e.uid+"|"+e.start, d = movedDate(new Date(e.start), state.calMoves[key]);
    if(state.todoDone[key] || /^\s*✓/.test(e.title)) continue;            // done here, or ✓ in Google Calendar
    const day = new Date(d); day.setHours(0,0,0,0);
    if((state.dueItems||[]).some(x=>x.done && x.title.toLowerCase()===cleanTitle(e.title).toLowerCase() && x.date===ymd(day))) continue;
    if(!all && day < oldest) continue;
    // last day it covers: your own stretch in Lock In, else the event's end (all-day ends are "the next day" in iCal)
    let endK = state.calEnds[key] || null;
    if(!endK && e.end){ const en = new Date(e.end - (e.allDay ? 864e5 : 1)); en.setHours(0,0,0,0);
      const shift = Math.round((new Date(ymd(d)+"T00:00") - new Date(ymd(new Date(e.start))+"T00:00"))/864e5); en.setDate(en.getDate()+shift);
      if(ymd(en) > ymd(d)) endK = ymd(en); }
    out.push({key, uid:key, title:cleanTitle(e.title), date:d, endK, allDay:e.allDay, src:"cal", calUid:e.uid, desc:e.desc || myDesc[cleanTitle(e.title).toLowerCase()+"|"+ymd(day)] || ""});
    seen.add(cleanTitle(e.title).toLowerCase()+"|"+ymd(day));
  }
  for(const t of (state.dueItems||[])){                                 // things added right here in Lock In
    if(t.done) continue;
    if(seen.has(t.title.toLowerCase()+"|"+t.date)) continue;           // Google Calendar already has it — show that copy
    const [y,m,d] = t.date.split("-").map(Number);
    const dt = new Date(y, m-1, d, ...(t.time ? t.time.split(":").map(Number) : [0,0]));
    const day = new Date(y, m-1, d);
    if(!all && day < oldest) continue;
    out.push({key:"l|"+t.id, uid:"l|"+t.id, title:t.title, date:dt, endK:(t.end && t.end > t.date) ? t.end : null, allDay:!t.time, src:"local", local:t, pending:!t.synced, desc:t.desc||""});
    seen.add(t.title.toLowerCase()+"|"+t.date);
  }
  if(state.tasksUrl && state.gtasks) for(const t of state.gtasks){
    const key = "g|"+t.id; if(state.todoDone[key]) continue;
    const d = state.calMoves[key] ? movedDate(new Date(), state.calMoves[key], true) : t.due ? dueDate(t.due) : null;
    if(d && seen.has(cleanTitle(t.title).toLowerCase()+"|"+ymd(d))) continue;
    out.push({key, uid:key, title:cleanTitle(t.title), date:d, endK:(d && state.calEnds[key] > ymd(d)) ? state.calEnds[key] : null, allDay:true, src:"gt", list:t.listName, gt:t});
  }
  return out.sort((x,y)=>(x.date?x.date.getTime():9e15)-(y.date?y.date.getTime():9e15));
}
function schoolEvents(){
  return upcomingItems().filter(x=>x.date).map(x=>({uid:x.key, title:x.title, start:x.date, allDay:x.allDay}));
}
// Test countdown: what to do each day before a test (days left → step)
const TEST_PREP = {
  5:{title:"Map the topics", how:"List every topic on the test, then blurt what you know about each"},
  4:{title:"Active recall", how:"45 min on your 2 weakest topics: close notes, blurt, fill gaps"},
  3:{title:"Practice questions", how:"Mixed questions with no notes, then check answers"},
  2:{title:"Fix your mistakes", how:"Redo everything you got wrong and make flashcards for the gaps"},
  1:{title:"Practice test", how:"Timed practice test, then review every mistake"},
  0:{title:"Light review", how:"Skim your mistake list and flashcards. No cramming"},
};
function suggestions(all){
  const {date, dk} = logical();
  const out = [];
  for(const e of schoolEvents()){
    const day = new Date(e.start); day.setHours(0,0,0,0);
    const days = Math.round((day - date)/864e5);
    const isTest = /test|quiz|exam|midterm|final|assessment/i.test(e.title);
    if(days < 0 || days > 10) continue;                // only things due in the next 10 days
    const key = e.uid+"|"+dk;
    if(!all && state.recoHidden[key]) continue;
    if(!all && state.tasks.some(t=>t.date===dk && t.recoUid===e.uid)) continue;
    const subject = detectSubject(e.title), name = cleanTitle(e.title);
    let text = name, how = "Do the next concrete piece";
    if(isTest && days <= 5){                                   // 5-day test prep: one step per day
      const p = TEST_PREP[days];
      text = `${p.title}: ${name}`;
      how = `${p.how} · ${days===0 ? "test is today" : days===1 ? "test tomorrow" : `${days} days left`}`;
    } else if(isTest){
      const start = new Date(day); start.setDate(start.getDate()-5);
      text = `Heads up: ${name}`;
      how = `Your 5-day prep plan starts ${start.toLocaleDateString(undefined,{weekday:"long"})}. For now, skim your notes.`;
    }
    out.push({key, uid:e.uid, days, subject, isTest, text, how, kind:"due", len: isTest ? 45 : 30});
  }
  // project steps: the next unfinished step of each project, once it's within 10 days
  for(const p of state.projects||[]){
    const i = p.steps.findIndex(s=>!s.done); if(i<0) continue;
    const st = p.steps[i], days = daysFrom(date, st.date);
    if(days > 10) continue;
    const uid = `p|${p.id}|${i}`, key = uid+"|"+dk;
    if(!all && state.recoHidden[key]) continue;
    if(!all && state.tasks.some(t=>t.date===dk && t.recoUid===uid)) continue;
    const by = days<0 ? `was due ${shortDay(st.date)}, catch up` : days===0 ? "finish today" : `finish by ${shortDay(st.date)}`;
    out.push({key, uid, days, subject:p.subject, text:`${st.t}: ${p.name}`, how:`Step ${i+1} of ${p.steps.length} · ${by}`, kind:"step", len:45, proj:p, step:i});
  }
  // review reminders that are due (1, 3 and 7 days after you studied something)
  for(const r of state.reviews||[]){
    const dueK = reviewDate(r), days = daysFrom(date, dueK);
    if(days > 0) continue;
    const uid = `r|${r.id}|${r.step}`, key = uid+"|"+dk;
    if(!all && state.recoHidden[key]) continue;
    if(!all && state.tasks.some(t=>t.date===dk && t.recoUid===uid)) continue;
    out.push({key, uid, days, subject:r.subject, text:`Review: ${r.topic}`, how:`Quick recall ${r.step+1} of 3: blurt what you remember, then check your notes`, kind:"review", len:20, rev:r});
  }
  return out.sort((a,b)=>a.days-b.days);
}
const daysFrom = (base, k)=>{ const [y,m,d] = k.split("-").map(Number); return Math.round((new Date(y,m-1,d) - base)/864e5); };
const shortDay = (k)=>{ const [y,m,d] = k.split("-").map(Number); return new Date(y,m-1,d).toLocaleDateString(undefined,{weekday:"short", month:"short", day:"numeric"}); };
const addDays = (k, n)=>{ const [y,m,d] = k.split("-").map(Number); return ymd(new Date(y,m-1,d+n)); };
const REVIEW_GAPS = [1,3,7];
const reviewDate = (r)=> addDays(r.start, REVIEW_GAPS[r.step]);

// ===== Auto-fit: find open time today for a study block =====
// First an empty gap in your schedule; if there isn't one, a Flex, Homework or Free block that has room.
function findSlot(len){
  const now = logical().mins, start = Math.ceil((now+5)/15)*15, dayEnd = 23*60+30;
  const blocks = todaysBlocks().filter(b=>b.e > start);
  let cur = start;
  for(const b of blocks){
    if(b.s - cur >= len) return {s:cur, e:cur+len};
    cur = Math.max(cur, b.e);
  }
  if(dayEnd - cur >= len) return {s:cur, e:cur+len};
  // your Study block types first, then Free time
  const prefs = [(b)=>(catOf(b.subj)||{}).kind==="study" || ["Flex","Homework"].includes(b.subj), (b)=>(catOf(b.subj)||{}).kind==="free" || b.subj==="Free"];
  for(const pref of prefs){
    for(const b of blocks){
      if(!pref(b) || b.kind==="task") continue;
      const s = Math.max(b.s, start);
      if(b.e - s >= len) return {s, e:s+len};
    }
  }
  return null;
}
function bigClassOrder(){
  const bigs = CLASSES.filter(c=>c.level==="big").map(c=>c.name);
  if(!bigs.length) return ["a big class (set one in ⚙︎)"];
  const soon = suggestions(true).map(x=>x.subject).find(x=>bigs.includes(x));
  const k = logical().date.getDate() % bigs.length;
  const rotated = bigs.slice(k).concat(bigs.slice(0,k));
  return soon ? [soon, ...rotated.filter(x=>x!==soon)] : rotated;
}
function renderRecos(){
  const list = suggestions();
  $("suggCount").textContent = list.length || "";
  const pc = (state.projects||[]).filter(p=>p.steps.some(s=>!s.done)).length;
  $("projCount").textContent = pc ? `${pc} project${pc>1?"s":""} in progress` : "";
  $("recos").innerHTML = list.length ? list.map(r=>{
    const when = r.kind==="review" ? (r.days<0 ? "overdue" : "today")
               : r.days<0 ? "behind" : r.days===0 ? "today" : r.days===1 ? "tomorrow" : `in ${r.days} days`;
    const slot = (r.kind!=="due" || r.isTest) ? findSlot(r.len) : null;
    const tag = r.kind==="step" ? `<span class="rk">Project</span>` : r.kind==="review" ? `<span class="rk rv">Review</span>` : "";
    return `<div class="reco ${r.kind}" data-key="${esc(r.key)}"><div class="grow"><div>${tag}${esc(r.text)}</div><div class="muted small">${esc(r.how)}</div>
      ${slot ? `<button class="fit" data-s="${slot.s}" data-e="${slot.e}" title="Open time in your schedule today">⏱ Fits at ${fmt(slot.s)}–${fmt(slot.e)}</button>` : ""}</div>
      <span class="when ${r.days>3?"far":""} ${r.days<0?"late":""}">${when}</span>
      <button class="clk" title="Add to today at a time">${ICON_CLOCK}</button>
      ${r.kind!=="due" ? `<button class="ghost ok" title="${r.kind==="review" ? "Done — schedule the next review" : "Mark this step done"}">✓</button>` : ""}
      <button class="primary add" title="Add to today's tasks">+ Add</button><button class="x" title="Not today">✕</button></div>`;
  }).join("") : `<div class="muted small">Nothing due in the next 10 days. 🎉</div>`;
}
// ===== Today's tasks / Suggestions tabs =====
function showTab(tab){
  state.taskTab = tab;
  document.querySelectorAll("#taskTabs .tab").forEach(b=>b.classList.toggle("on", b.dataset.tab===tab));
  $("tabTasks").classList.toggle("hidden", tab!=="tasks");
  $("tabSugg").classList.toggle("hidden", tab!=="sugg");
  $("tabRem").classList.toggle("hidden", tab!=="rem");
  if(tab==="rem" && !$("remDate").value) $("remDate").value = logical().dk;
  save("taskTab");
}
$("taskTabs").addEventListener("click", e=>{ const b = e.target.closest(".tab"); if(b) showTab(b.dataset.tab); });

// ===== clock pop-up: give a task a time (or add a suggestion at a time) =====
const ICON_REVIEW = `<svg viewBox="0 0 24 24" width="15" height="15" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><path d="M3 12a9 9 0 1 0 3-6.7"/><path d="M3 4v5h5"/><path d="M12 8v4l2.5 1.5"/></svg>`;
// ===== Review reminders =====
async function addReview(text, subject){
  const topic = String(text).replace(/^(study for|study|review|active recall|practice questions|map the topics|fix your mistakes|practice test|light review)\s*:?\s*/i, "").trim() || text;
  const {dk} = logical();
  if((state.reviews||[]).some(r=>r.topic.toLowerCase()===topic.toLowerCase())){ toast("Already set", `Reviews for “${topic}” are already scheduled.`); return; }
  const r = {id:Math.random().toString(36).slice(2), topic, subject, start:dk, step:0};
  state.reviews = [...(state.reviews||[]), r]; await save("reviews");
  const when = REVIEW_GAPS.map(g=>shortDay(addDays(dk, g)).split(",")[0]).join(", ");
  toast(`Reviews set: ${topic}`, `Quick recall checks on ${when}. They'll show up in Suggestions.`, async ()=>{ state.reviews = state.reviews.filter(x=>x!==r); await save("reviews"); renderAll(); });
  renderAll();
}
// a project step or review got done (from Suggestions ✓ or by checking off its task)
async function finishSuggestion(uid){
  const [kind, id, idx] = String(uid).split("|");
  if(kind==="p"){
    const p = (state.projects||[]).find(x=>x.id===id); if(!p || !p.steps[+idx]) return;
    p.steps[+idx].done = true; await save("projects");
    if(p.steps.every(s=>s.done)) toast(`Project done: ${p.name} 🎉`, "Every step is finished.");
  } else if(kind==="r"){
    const r = (state.reviews||[]).find(x=>x.id===id); if(!r || r.step!==+idx) return;
    r.step++; r.start = r.step < REVIEW_GAPS.length ? addDays(logical().dk, -REVIEW_GAPS[r.step-1]) : r.start;   // next gap counts from today
    if(r.step >= REVIEW_GAPS.length) state.reviews = state.reviews.filter(x=>x!==r);
    await save("reviews");
  }
}
const ICON_CLOCK = `<svg viewBox="0 0 24 24" width="15" height="15" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><circle cx="12" cy="12" r="9"/><path d="M12 7v5l3 2"/></svg>`;
let tpTarget = null;
function openTimePop(anchor, target){
  tpTarget = target;
  const {dk, mins} = logical();
  const t = target.kind==="task" ? state.tasks.find(x=>x.id===target.id) : null;
  const timed = t && t.from!=null && t.date===dk;
  let from = timed ? t.from : Math.ceil((mins+5)/30)*30, to = timed ? t.to : from+60;
  $("tpFrom").value = minToHHMM(from); $("tpTo").value = minToHHMM(to);
  $("tpTitle").textContent = target.kind==="sugg" ? "Add to today at" : timed ? "Change the time" : "Set a time";
  $("tpSet").textContent = target.kind==="sugg" ? "Add" : "Set";
  $("tpClear").style.display = timed ? "" : "none";
  const p = $("timePop"); p.classList.remove("hidden");
  const r = anchor.getBoundingClientRect(), w = p.offsetWidth, h = p.offsetHeight;
  p.style.left = Math.max(8, Math.min(innerWidth - w - 8, r.right - w)) + "px";
  p.style.top = (r.bottom + h + 12 > innerHeight ? r.top - h - 6 : r.bottom + 6) + "px";
  $("tpFrom").focus();
}
const closeTimePop = ()=>{ $("timePop").classList.add("hidden"); tpTarget = null; };
$("tpSet").onclick = async ()=>{
  if(!tpTarget || !$("tpFrom").value) return;
  const {dk} = logical();
  const from = dayMin(hhmmToMin($("tpFrom").value));
  let to = $("tpTo").value ? dayMin(hhmmToMin($("tpTo").value)) : from+60;
  if(to <= from) to = from + 60;
  if(tpTarget.kind==="task"){
    const t = state.tasks.find(x=>x.id===tpTarget.id);
    if(t){ t.from = from; t.to = to; t.date = dk; }          // a carried-over task becomes today's
  } else {
    const r = suggestions().find(x=>x.key===tpTarget.key);
    if(r) state.tasks.push({id:Math.random().toString(36).slice(2), text:r.text, subject:r.subject, date:dk, done:false, from, to, recoUid:r.uid});
  }
  closeTimePop(); await save("tasks"); renderAll();
};
$("tpClear").onclick = async ()=>{
  const t = tpTarget && state.tasks.find(x=>x.id===tpTarget.id);
  if(t){ t.from = null; t.to = null; }
  closeTimePop(); await save("tasks"); renderAll();
};
$("timePop").addEventListener("keydown", e=>{ if(e.key==="Enter"){ e.preventDefault(); $("tpSet").click(); } if(e.key==="Escape") closeTimePop(); });
document.addEventListener("mousedown", e=>{ if(tpTarget && !e.target.closest("#timePop, .clk, .tag.time")) closeTimePop(); });
window.addEventListener("scroll", ()=>{ if(tpTarget) closeTimePop(); }, {passive:true});
$("recos").addEventListener("click", async e=>{
  const el = e.target.closest(".reco"); if(!el) return;
  const r = suggestions().find(x=>x.key===el.dataset.key); if(!r) return;
  if(e.target.closest(".clk")){ openTimePop(e.target.closest(".clk"), {kind:"sugg", key:r.key}); return; }
  if(e.target.matches(".fit")){
    state.tasks.push({id:Math.random().toString(36).slice(2), text:r.text, subject:r.subject, date:logical().dk, done:false, from:+e.target.dataset.s, to:+e.target.dataset.e, recoUid:r.uid});
    await save("tasks"); toast(`Added “${r.text}”`, `Today, ${fmt(+e.target.dataset.s)}–${fmt(+e.target.dataset.e)}. It's on your schedule.`);
  } else if(e.target.matches(".ok")){ await finishSuggestion(r.uid); }
  else if(e.target.matches(".add")){
    state.tasks.push({id:Math.random().toString(36).slice(2), text:r.text, subject:r.subject, date:logical().dk, done:false, from:null, to:null, recoUid:r.uid});
    await save("tasks");
  } else if(e.target.matches(".x")){ state.recoHidden[r.key]=true; await save("recoHidden"); }
  else return;
  renderAll();
});

function currentBlock(){
  const {mins} = logical(); const blocks = todaysBlocks();
  const cur = blocks.filter(b=>mins>=b.s && mins<b.e).pop() || null;
  const next = blocks.find(b=>b.s>mins && b!==cur) || null;
  return {cur, next, mins, blocks};
}
function tipFor(subj){
  if(!subj) return "";
  if(TIPS[subj]) return TIPS[subj];
  const c = CLASSES.find(x=>x.name===subj);
  const hay = c ? `${c.name} ${c.keys||""}` : subj;
  const st = SUBJECT_TIPS.find(t=>t.match.test(hay));
  if(st && (!c || c.level!=="minor")) return st.tip;
  return LEVEL_TIPS[levelOf(subj)] || "";
}

function renderSchedule(){
  if(!$("editor").classList.contains("hidden")) return;
  const {cur, mins, blocks} = currentBlock();
  const {date, dk} = logical();
  $("dayName").textContent = date.toLocaleDateString(undefined,{weekday:"long"});
  // today's reminders: timed ones are flagged at their spot in the schedule, the rest in a bar on top
  const rems = remindersOn(dk);
  const timed = rems.filter(r=>r.time).map(r=>({r, m:dayMin(hhmmToMin(r.time))})).sort((a,b)=>a.m-b.m);
  const untimed = rems.filter(r=>!r.time);
  $("remFlags").innerHTML = untimed.length ? `<div class="rem-flags">🔔 ${untimed.map(r=>`<button class="rem-flag ${remDone(r,dk)?"done":""}" data-id="${r.id}" title="Click to check it off">${esc(r.text)}</button>`).join("")}</div>` : "";
  const flagLi = x=>`<li class="rem-line ${remDone(x.r,dk)?"done":""} ${x.m<=mins?"past":""}" data-id="${x.r.id}" title="Reminder: click to check it off"><span class="tm">${fmt(x.m)}</span><span class="what">🔔 ${esc(x.r.text)}</span></li>`;
  let ti = 0, html = "";
  for(const b of blocks){
    while(ti < timed.length && timed[ti].m < b.s) html += flagLi(timed[ti++]);
    const cls = [b.kind, b===cur?"current":"", b.e<=mins?"past":"", b.task&&b.task.done?"done":""].join(" ");
    const q = (b.queue||[]).map(t=>`<span class="queue">→ ${esc(t.text)}</span>`).join("");
    html += `<li class="${cls}"><span class="tm">${fmt(b.s)}–${fmt(b.e)}</span><span class="what">${b.kind==="task"?"📌 ":""}${esc(b.what)}${q}</span></li>`;
  }
  while(ti < timed.length) html += flagLi(timed[ti++]);
  $("schedule").innerHTML = html || `<li class="sched-empty"><div class="se-title">Start adding!</div>
      <div class="muted small">Build your day: study blocks, practice, breaks, whatever works for you.</div>
      <button class="primary mini" id="startAdding">+ Add your first block</button></li>`;
  const sa = $("startAdding"); if(sa) sa.onclick = ()=>{ openEditor(); if(!document.querySelector("#editRows .edit-row")) $("addRow").click(); };
  // "Got home at" slider — only when it's on (Settings) and it's one of its days
  const {dow} = logical();
  $("homeWrap").style.display = homeActive(dow) ? "" : "none";
  const a = state.arrival[dk] ?? homeBase();
  $("homeSlider").value = a; $("homeLabel").textContent = fmt(a);
}

function renderNow(){
  const now = new Date();
  const hh = now.getHours()%12 || 12, txt = `${hh}:${pad(now.getMinutes())}`;
  if($("clock").dataset.t !== txt){
    $("clock").dataset.t = txt;
    $("clock").innerHTML = ClockFace.svg(txt) + `<span class="ampm">${now.getHours()<12?"AM":"PM"}</span>`;
    $("clock").setAttribute("aria-label", now.toLocaleTimeString([], {hour:"numeric", minute:"2-digit"}));
  }
  $("date").textContent = now.toLocaleDateString(undefined,{weekday:"long", month:"long", day:"numeric"});
  const {cur, next, mins} = currentBlock();
  if(cur){
    const left = Math.max(0, Math.ceil(cur.e-mins));
    $("nowTitle").textContent = (cur.kind==="task"?"📌 ":"") + cur.what;
    $("nowMeta").textContent = `${fmt(cur.s)} – ${fmt(cur.e)} · ${left} min left` + (cur.queue && cur.queue.length ? ` · Do: ${cur.queue.map(t=>t.text).join(", ")}` : "");
    $("nowBar").style.width = Math.min(100,(mins-cur.s)/(cur.e-cur.s)*100)+"%";
    $("nowTip").textContent = tipFor(cur.subj);
  } else {
    const t = openTasks()[0];
    const emptyDay = !currentBlock().blocks.length;
    $("nowTitle").textContent = next ? "Open time" : t ? "Keep pushing" : emptyDay ? "Your day is open" : "All clear ✓";
    $("nowMeta").textContent = t ? `Next task: ${t.text}` : next ? "" : emptyDay ? "Add blocks to your Schedule and they'll show up here as you go." : "Everything's checked off. Hit 🌙 Sleeping now when you call it.";
    $("nowBar").style.width = "0";
    $("nowTip").textContent = t ? tipFor(t.subject) : "";
  }
  $("nowTip").style.display = $("nowTip").textContent ? "" : "none";
  $("nextUp").textContent = next ? `Next: ${next.what} at ${fmt(next.s)}` : "";
}

// ===== schedule editor =====
// Dropdown = your classes + your block types + Other (anything older you saved still shows so it isn't lost)
function subjOptions(sel){
  const L = blockTypes();
  if(sel && !L.includes(sel)) L.splice(L.length-1, 0, sel);
  return L.map(s=>`<option ${s===sel?"selected":""}>${esc(s)}</option>`).join("") + `<option value="__edit">✎ Edit this list…</option>`;
}
function refreshEditorSelects(){ document.querySelectorAll("#editRows .ej").forEach(sel=>{ const v = sel.dataset.prev || sel.value; sel.innerHTML = subjOptions(v); sel.dataset.prev = sel.value; }); }
function editRow(b){
  const div = document.createElement("div"); div.className="edit-row";
  div.innerHTML = `<input type="time" class="es" value="${b.s}"><input type="time" class="ee" value="${b.e}">
    <div class="stack"><input class="ew" value="${esc(b.what)}" placeholder="What"><select class="ej">${subjOptions(b.subj)}</select></div>
    <button class="del" title="Remove">✕</button>`;
  div.querySelector(".del").onclick = ()=>div.remove();
  const sel = div.querySelector(".ej"); sel.dataset.prev = sel.value;
  sel.onchange = ()=>{ if(sel.value==="__edit"){ sel.value = sel.dataset.prev; openSettings("catsSec"); } else sel.dataset.prev = sel.value; };
  return div;
}
function openEditor(){
  const {dk, dow, date} = logical();
  const rows = $("editRows"); rows.innerHTML = "";
  baseBlocks(dk, dow).forEach(b=>rows.appendChild(editRow(b)));
  const wd = date.toLocaleDateString(undefined,{weekday:"long"});
  $("saveWeekly").textContent = `Save for every ${wd}`;
  $("editNote").textContent = (homeActive(dow) ? `Times are for getting home at ${fmt(homeBase())} — the Got-home-at slider moves everything from then on. ` : "")
    + "Timed tasks (from the task box) go on top of these automatically." + (state.dayPlans[dk] ? " (Today has its own custom plan.)" : "");
  $("saveAll").textContent = "Save for all days";
  $("schedule").classList.add("hidden"); $("editor").classList.remove("hidden"); $("editBtn").classList.add("hidden");
}
function closeEditor(){ $("editor").classList.add("hidden"); $("schedule").classList.remove("hidden"); $("editBtn").classList.remove("hidden"); renderSchedule(); renderNow(); }
function readRows(){
  return [...document.querySelectorAll("#editRows .edit-row")].map(r=>({
    s:r.querySelector(".es").value, e:r.querySelector(".ee").value,
    what:r.querySelector(".ew").value.trim() || r.querySelector(".ej").value, subj:r.querySelector(".ej").value
  })).filter(b=>b.s && b.e).sort((a,b)=>dayMin(hhmmToMin(a.s))-dayMin(hhmmToMin(b.s)));
}
$("editBtn").onclick = openEditor;
$("cancelEdit").onclick = closeEditor;
$("addRow").onclick = ()=>{
  const rows = [...document.querySelectorAll("#editRows .edit-row")];
  const last = rows.length ? rows[rows.length-1].querySelector(".ee").value : minToHHMM(homeActive(logical().dow) ? homeBase() : HOME_DEFAULT);
  const end = minToHHMM(hhmmToMin(last)+30);
  $("editRows").appendChild(editRow({s:last, e:end, what:"", subj:"Other"}));
};
$("saveToday").onclick = async ()=>{ const {dk}=logical(); state.dayPlans[dk]=readRows(); await save("dayPlans"); closeEditor(); };
$("saveWeekly").onclick = async ()=>{ const {dk,dow}=logical(); state.templates[dow]=readRows(); delete state.dayPlans[dk]; await save("templates"); await save("dayPlans"); closeEditor(); backupSchedToSync(); };
// Save for all 7 days (asks for a second click so you don't wipe other days by accident)
let saveAllArmed = null;
$("saveAll").onclick = async ()=>{
  if(!saveAllArmed){
    $("saveAll").textContent = "Click again to replace every day";
    saveAllArmed = setTimeout(()=>{ saveAllArmed = null; $("saveAll").textContent = "Save for all days"; }, 4000);
    return;
  }
  clearTimeout(saveAllArmed); saveAllArmed = null; $("saveAll").textContent = "Save for all days";
  const rows = readRows(), {dk} = logical();
  for(let d=0; d<7; d++) state.templates[d] = rows.map(b=>({...b}));
  Object.keys(state.dayPlans).forEach(k=>{ if(k>=dk) delete state.dayPlans[k]; });   // drop today/future one-off plans so it applies everywhere
  await save("templates"); await save("dayPlans"); closeEditor(); backupSchedToSync();
};
$("resetDay").onclick = async ()=>{ const {dk,dow}=logical(); delete state.dayPlans[dk]; delete state.templates[dow]; await save("templates"); await save("dayPlans"); closeEditor(); };

// ===== "Got home at" slider — any time of day (4:00am → 3:55am, the same 24 hours as your day) =====
async function setArrival(v){
  v = Math.max(240, Math.min(1675, v));
  const {dk} = logical();
  if(v===homeBase()) delete state.arrival[dk]; else state.arrival[dk]=v;
  await save("arrival"); renderSchedule(); renderNow();
}
$("homeSlider").addEventListener("input", e=>setArrival(+e.target.value));
$("homeWrap").addEventListener("wheel", e=>{
  e.preventDefault();
  const {dk} = logical();
  setArrival((state.arrival[dk] ?? homeBase()) + (e.deltaY>0 ? -5 : 5));
}, {passive:false});

// ===== tasks =====
function visibleTasks(){
  const {dk} = logical();
  return state.tasks.filter(t => t.date===dk || (!t.done && t.date<dk) || (t.done && t.doneOn===dk));
}
function openTasks(){
  return visibleTasks().filter(t=>!t.done).sort((a,b)=>(a.from??9999)-(b.from??9999));
}
function renderTasks(){
  const {dk} = logical();
  const list = visibleTasks().sort((a,b)=>(a.done-b.done) || (a.from??9999)-(b.from??9999) || a.date.localeCompare(b.date));
  $("taskList").innerHTML = list.length ? list.map(t=>`
    <li class="${t.done?"done":""}" data-id="${t.id}">
      <input type="checkbox" ${t.done?"checked":""}>
      <span class="t">${esc(t.text)}${t.desc ? `<span class="tdesc" title="Click to edit">${esc(t.desc)}</span>` : ""}</span>
      ${t.from!=null && t.date===dk ? `<span class="tag time">${fmt(t.from)}–${fmt(t.to)}</span>`:""}
      <span class="tag">${esc(t.subject)}</span>
      ${!t.done && t.date<dk ? '<span class="tag carry">carried over</span>':''}
      ${t.done ? "" : `<button class="clk rev" title="Studied this? Get review reminders in 1, 3 and 7 days">${ICON_REVIEW}</button><button class="clk" title="${t.from!=null && t.date===dk ? "Change the time" : "Set a time"}">${ICON_CLOCK}</button>`}
      <button class="x" title="Delete">✕</button>
    </li>`).join("") : hint(`No tasks yet. Be specific ("Math 4.3 #1–20", not "math"). Add a time to put it on your schedule.`);
  const open = list.filter(t=>!t.done).length;
  $("taskCount").textContent = open ? `${open} left` : (list.length ? "all done ✓" : "");
  renderCalToday(); renderRecos();
}
$("taskList").addEventListener("click", async (e)=>{
  const li = e.target.closest("li[data-id]"); if(!li) return;
  const t = state.tasks.find(x=>x.id===li.dataset.id); if(!t) return;
  if(e.target.matches("input[type=checkbox]")){
    t.done = e.target.checked; t.doneOn = t.done?logical().dk:null;
    if(t.done && t.recoUid) await finishSuggestion(t.recoUid);
    await syncTaskDone(t);                                         // ✓ it in Google Calendar too
  }
  else if(e.target.closest(".tdesc")){ editTaskDesc(e.target.closest(".tdesc"), t); return; }
  else if(e.target.closest(".rev")){ await addReview(t.text, t.subject); return; }
  else if(e.target.matches(".x")){ state.tasks = state.tasks.filter(x=>x!==t); }
  else if(e.target.closest(".clk, .tag.time")){ openTimePop(e.target.closest(".clk, .tag.time"), {kind:"task", id:t.id}); return; }
  else return;
  await save("tasks"); renderAll();
});
// "math hw 5-6" → task "math hw", 5:00–6:00 pm, class Math.
// Times with no am/pm are read as afternoon/evening; write "am" for mornings.
function parseTask(raw){
  let text = raw.trim(), from = null, to = null;
  const T = "(\\d{1,2})(?::(\\d{2}))?\\s*(am|pm|a|p)?";
  const toMin24 = (h, mm, ap, fallbackPm)=>{
    h = +h; mm = +(mm||0); if(h>23 || mm>59) return null;
    ap = ap ? ap[0].toLowerCase() : null;
    if(ap==="a") return (h%12)*60+mm;
    if(ap==="p") return (h%12+12)*60+mm;
    if(h>12) return h*60+mm;               // 24-hour time like 17:30
    if(h===12) return 12*60+mm;
    return (fallbackPm ? h+12 : h)*60+mm;
  };
  const range = new RegExp(`(?:^|\\s)(?:(?:at|from|@)\\s*)?${T}\\s*(?:-|–|to)\\s*${T}\\s*$`, "i");
  const rangeMid = new RegExp(`\\s(?:at|from|@)\\s*${T}\\s*(?:-|–|to)\\s*${T}\\b`, "i");
  const single = new RegExp(`(?:\\s(?:at|@)\\s*${T}\\s*$)|(?:\\s(\\d{1,2})(?::(\\d{2}))?\\s*(am|pm)\\s*$)|(?:\\s(\\d{1,2}):(\\d{2})\\s*$)`, "i");
  // number ranges after these words are page/chapter ranges, not times
  const NOT_TIME = /(?:\b(?:ch|chs|chap|chapters?|pg|pgs|pages?|p|pp|units?|sections?|sec|lessons?|problems?|questions?|q|qs|periods?|modules?|parts?|vol|#)\.?|#)\s*$/i;
  let m = text.match(range) || text.match(rangeMid);
  if(m && !/\b(at|from)\b|@/i.test(m[0])){
    const before = text.slice(0, m.index + (m[0].match(/^\s*/)[0].length));
    const plain = !m[2] && !m[3] && !m[5] && !m[6];
    if(NOT_TIME.test(before) || (plain && (+m[1] > 12 || +m[4] > 12))) m = null;
  }
  if(m){
    const s = toMin24(m[1], m[2], m[3] || (m[6] && !m[3] && +m[1] <= +m[4] ? m[6] : null), true);
    let e = toMin24(m[4], m[5], m[6], true);
    if(s!=null && e!=null){
      if(!m[6]) { while(e <= s) e += 720; }   // "11-1" → 11pm–1am
      else if(e <= s) e += 1440;
      if(e - s <= 12*60){ from = s; to = e; text = (text.slice(0, m.index) + " " + text.slice(m.index + m[0].length)).trim(); }
    }
  } else if((m = text.match(single))){
    const s = m[1]!==undefined ? toMin24(m[1], m[2], m[3], true) : m[4]!==undefined ? toMin24(m[4], m[5], m[6], true) : toMin24(m[7], m[8], null, true);
    if(s!=null){ from = s; to = s+60; text = text.slice(0, m.index).trim(); }
  }
  text = text.replace(/\s+(at|from|@)$/i, "").trim() || raw.trim();
  if(from!=null){ const dur = to - from; from = dayMin(from % 1440); to = from + dur; }
  return {text, from, to};
}
// Edit a task's description right in the list (Enter or click away saves, Esc cancels, empty removes it)
function editTaskDesc(el, t){
  const inp = document.createElement("input"); inp.className = "tdesc-edit"; inp.value = t.desc || "";
  el.replaceWith(inp); inp.focus(); inp.select();
  let done = false;
  const finish = async keep=>{ if(done) return; done = true; if(keep){ t.desc = inp.value.trim(); await save("tasks"); } renderTasks(); };
  inp.addEventListener("keydown", e=>{ if(e.key==="Enter"){ e.preventDefault(); finish(true); } else if(e.key==="Escape") finish(false); });
  inp.addEventListener("blur", ()=>finish(true));
  inp.addEventListener("click", e=>e.stopPropagation());
}
// The time box next to the class: fills in by itself from a typed time ("5-6"), or set it yourself.
let taskTimeTouched = false;
const hm = m=>`${String(Math.floor(m/60)%24).padStart(2,"0")}:${String(m%60).padStart(2,"0")}`;
function taskTimes(p){
  const v = $("taskTime").value;
  if(taskTimeTouched && v){
    const [h,mm] = v.split(":").map(Number), from = dayMin(h*60+mm);
    const len = p.from!=null ? p.to - p.from : 60;                 // keep a typed length, else 1 hour
    return {from, to:from+len};
  }
  if(taskTimeTouched && !v) return {from:null, to:null};          // cleared on purpose: next free block
  return {from:p.from, to:p.to};
}
function taskPreview(){
  const raw = $("taskInput").value;
  if(!taskTimeTouched){ const q = raw.trim() ? parseTask(raw) : {from:null}; $("taskTime").value = q.from!=null ? hm(q.from) : ""; }
  if(!raw.trim()){ $("taskHint").textContent = ""; return; }
  const p = {...parseTask(raw)}; Object.assign(p, taskTimes(p));
  const subj = $("taskSubject").value==="Auto" ? detectSubject(p.text) : $("taskSubject").value;
  $("taskHint").textContent = (p.from!=null ? `📌 ${fmt(p.from)}–${fmt(p.to)} on today's schedule` : "→ goes into your next free block")
    + (subj!=="Other" ? ` · ${subj}` : "");
}
$("taskInput").addEventListener("input", taskPreview);
$("taskSubject").addEventListener("change", taskPreview);
$("taskTime").addEventListener("input", ()=>{ taskTimeTouched = true; taskPreview(); });
$("taskForm").addEventListener("submit", async (e)=>{
  e.preventDefault();
  const raw = $("taskInput").value.trim(); if(!raw) return;
  const p = parseTask(raw), tm = taskTimes(p), desc = $("taskDesc").value.trim();
  const subject = $("taskSubject").value==="Auto" ? detectSubject(p.text) : $("taskSubject").value;
  state.tasks.push({id:Math.random().toString(36).slice(2), text:p.text, subject, date:logical().dk, done:false, from:tm.from, to:tm.to, ...(desc ? {desc} : {})});
  $("taskInput").value = ""; $("taskDesc").value = ""; $("taskTime").value = ""; taskTimeTouched = false; $("taskHint").textContent = "";
  await save("tasks"); renderAll();
});
function refreshSubjects(){ const cur=$("taskSubject").value || "Auto"; $("taskSubject").innerHTML = ["Auto", ...subjects()].map(s=>`<option ${s===cur?"selected":""}>${esc(s)}</option>`).join(""); }

// ===== calendar =====
function calEvents(){
  if(!state.calCache) return null;
  return state.calCache.map(e=>({...e, start:new Date(e.start), end:new Date(e.end)}));
}
function renderCalToday(){
  const evs = calEvents(); const box = $("calToday");
  if(!evs){ box.innerHTML=""; return; }
  const s = new Date(logical().date); const e = new Date(s); e.setDate(e.getDate()+1);
  const today = evs.filter(x=>x.start<e && x.end>s);
  if(!today.length){ box.innerHTML=""; return; }
  box.innerHTML = `<h3>From Google Calendar today</h3><ul class="tasks">` + today.map(x=>{
    const key = x.uid+"|"+x.start.getTime(); const done = !!state.calDone[key];
    const time = x.allDay ? "all day" : x.start.toLocaleTimeString([], {hour:"numeric",minute:"2-digit"});
    return `<li class="${done?"done":""}" data-key="${esc(key)}"><input type="checkbox" ${done?"checked":""}>
      <span class="t">${esc(x.title)}</span><span class="tag cal">${time}</span></li>`;
  }).join("") + "</ul>";
}
$("calToday").addEventListener("change", async (e)=>{
  const li = e.target.closest("li[data-key]"); if(!li) return;
  if(e.target.checked) state.calDone[li.dataset.key]=true; else delete state.calDone[li.dataset.key];
  await save("calDone"); renderCalToday();
});

// ===== Coming up: month calendar =====
let calView = null, calUserMoved = false, calSel = null;
const MONTHS = ["January","February","March","April","May","June","July","August","September","October","November","December"];
const isTestTitle = (t)=> /test|quiz|exam|midterm|final/i.test(t);
const daysBetween = (a, b)=>{ const [y1,m1,d1] = a.split("-").map(Number), [y2,m2,d2] = b.split("-").map(Number); return Math.round((new Date(y2,m2-1,d2) - new Date(y1,m1-1,d1))/864e5); };
// every day an item covers gets a chip; multi-day ones come first so their bars line up across the week
function calItemsByDay(){
  const map = {};
  for(const it of upcomingItems(true)){
    if(!it.date) continue;
    const k0 = ymd(it.date), n = it.endK ? Math.min(90, daysBetween(k0, it.endK)) : 0;
    for(let i=0;i<=n;i++){ const k = addDays(k0, i);
      (map[k] = map[k] || []).push(n ? {...it, _pos: i===0 ? "start" : i===n ? "end" : "mid", _span:n+1} : it); }
  }
  for(const k in map) map[k].sort((a,b)=>(b._span||1)-(a._span||1) || ((a.date||0)-(b.date||0)));
  return map;
}
// ===== Stretch an item over several days: drag the handle on its right edge =====
async function setSpan(key, endK, quiet){
  const it = upcomingItems(true).find(x=>x.key===key); if(!it || !it.date) return;
  const startK = ymd(it.date); if(endK < startK) endK = startK;
  const before = it.endK || startK; if(before===endK) return;
  const val = endK===startK ? null : endK;
  if(it.src==="local"){ if(val) it.local.end = val; else delete it.local.end; await save("dueItems");
    if(it.local.eventId) queueMove({kind:"span", id:it.local.eventId, start:startK, end:endK}); }
  else { if(val) state.calEnds[key] = val; else delete state.calEnds[key]; await save("calEnds");
    if(it.src==="cal" && it.calUid) queueMove({kind:"span", id:it.calUid, start:startK, end:endK}); }
  renderAll();
  if(!quiet){ const n = daysBetween(startK, endK)+1;
    toast(n>1 ? `Now ${n} days` : "Back to 1 day", esc(it.title), ()=>setSpan(key, before, true)); }
}
let resizing = null;
document.addEventListener("pointerdown", e=>{
  const h = e.target.closest && e.target.closest("#calGrid .cal-rs"); if(!h) return;
  e.preventDefault(); e.stopPropagation();
  const chip = h.closest(".cal-chip"); const it = upcomingItems(true).find(x=>x.key===chip.dataset.key); if(!it) return;
  resizing = {key:chip.dataset.key, start:ymd(it.date), end:it.endK || ymd(it.date)};
  document.body.classList.add("cal-resizing"); paintSpan(resizing.end);
}, true);
function paintSpan(endK){
  document.querySelectorAll("#calGrid .cal-cell[data-d]").forEach(c=>{
    const d = c.dataset.d; c.classList.toggle("span-on", d>=resizing.start && d<=endK); });
}
document.addEventListener("pointermove", e=>{
  if(!resizing) return;
  const el = document.elementFromPoint(e.clientX, e.clientY), c = el && el.closest("#calGrid .cal-cell[data-d]");
  if(c){ resizing.end = c.dataset.d < resizing.start ? resizing.start : c.dataset.d; paintSpan(resizing.end); }
});
document.addEventListener("pointerup", ()=>{
  if(!resizing) return;
  const r = resizing; resizing = null; document.body.classList.remove("cal-resizing");
  document.querySelectorAll("#calGrid .span-on").forEach(c=>c.classList.remove("span-on"));
  calJustResized = Date.now(); setSpan(r.key, r.end);
});
let calJustResized = 0;
// ===== Drag a calendar item to another day =====
async function moveItem(key, dk, quiet){
  const it = upcomingItems(true).find(x=>x.key===key); if(!it || !it.date) return;
  const from = ymd(it.date); if(from===dk) return;
  const len = it.endK ? daysBetween(from, it.endK) : 0;
  if(it.src==="local"){
    it.local.date = dk; if(len) it.local.end = addDays(dk, len); await save("dueItems");
    if(it.local.eventId) queueMove({kind:"event", id:it.local.eventId, date:dk});
  } else {
    state.calMoves[key] = dk; await save("calMoves");
    if(len && state.calEnds[key]){ state.calEnds[key] = addDays(dk, len); await save("calEnds"); }
    if(it.src==="cal" && it.calUid) queueMove({kind:"event", id:it.calUid, date:dk});
    if(it.src==="gt" && it.gt) queueMove({kind:"task", id:it.gt.id, list:it.gt.list, date:dk});
  }
  calSel = dk; renderAll();
  if(!quiet){
    const [y,m,d] = dk.split("-").map(Number);
    toast("Moved", `${esc(it.title)} → ${new Date(y,m-1,d).toLocaleDateString(undefined,{weekday:"short",month:"short",day:"numeric"})}`,
      ()=>moveItem(key, from, true));
  }
}
async function queueMove(q){
  state.moveQueue = (state.moveQueue||[]).filter(x=>!(x.id===q.id && x.kind===q.kind)).concat(q);
  await save("moveQueue"); flushMoves();
}
let moveChain = Promise.resolve();
function flushMoves(){ moveChain = moveChain.then(flushMovesOnce, flushMovesOnce); return moveChain; }
async function flushMovesOnce(){
  if(!state.tasksUrl || !(state.moveQueue||[]).length) return;
  for(const q of [...state.moveQueue]){
    let r;
    try{ r = await gtasksCall(q.kind==="task" ? {action:"moveTask", id:q.id, list:q.list, date:q.date}
                            : q.kind==="span" ? {action:"spanEvent", id:q.id, cal:todoCalendarId()||null, start:q.start, end:q.end}
                                              : {action:"moveEvent", id:q.id, cal:todoCalendarId()||null, date:q.date}); }
    catch(e){ return; }                                             // offline: try again next sync
    if(r && (r.ok || /not found/i.test(r.error||"") || Array.isArray(r.tasks))){
      state.moveQueue = (state.moveQueue||[]).filter(x=>x!==q && !(x.id===q.id && x.kind===q.kind && x.date===q.date && x.end===q.end));
      await save("moveQueue");
      if(Array.isArray(r.tasks) && !oldScriptWarned){ oldScriptWarned = true;
        toast("Update your Google script", "To move things in Google Calendar too: Settings → Sync → Google sync → Copy script → paste it at script.google.com → Deploy → Manage deployments → ✎ → New version → Deploy. Until then, moves only show in Lock In."); }
    }
  }
}
// drag and drop: chips in the calendar and items in the day list below → any day in the calendar
let dragKey = null, dragFrom = null;
document.addEventListener("dragstart", e=>{
  const el = e.target.closest && e.target.closest("#calGrid .cal-chip[data-key], #calDay li[data-key]"); if(!el) return;
  if(resizing){ e.preventDefault(); return; }
  dragKey = el.dataset.key; dragFrom = el.dataset.day || null; el.classList.add("dragging"); closeTaskPop && closeTaskPop();
  e.dataTransfer.effectAllowed = "move"; e.dataTransfer.setData("text/plain", el.textContent.trim());
  $("calGrid").classList.add("drag-on");
});
document.addEventListener("dragend", e=>{
  dragKey = null; document.querySelectorAll(".dragging,.drop-over").forEach(x=>x.classList.remove("dragging","drop-over"));
  $("calGrid").classList.remove("drag-on");
});
$("calGrid").addEventListener("dragover", e=>{
  if(!dragKey) return; const c = e.target.closest(".cal-cell[data-d]"); if(!c) return;
  e.preventDefault(); e.dataTransfer.dropEffect = "move";
  document.querySelectorAll(".drop-over").forEach(x=>{ if(x!==c) x.classList.remove("drop-over"); }); c.classList.add("drop-over");
});
$("calGrid").addEventListener("dragleave", e=>{ const c = e.target.closest(".cal-cell"); if(c && !c.contains(e.relatedTarget)) c.classList.remove("drop-over"); });
$("calGrid").addEventListener("drop", e=>{
  const c = e.target.closest(".cal-cell[data-d]"); if(!c || !dragKey) return;
  e.preventDefault(); const k = dragKey; dragKey = null;
  // grabbed a later day of a multi-day item? shift the whole thing by the same amount
  const it = upcomingItems(true).find(x=>x.key===k);
  const target = (it && it.date && dragFrom) ? addDays(ymd(it.date), daysBetween(dragFrom, c.dataset.d)) : c.dataset.d;
  moveItem(k, target);
});
function renderUpcoming(anim){
  const today = logical().date, todayK = ymd(today);
  if(!calView || !calUserMoved) calView = {y:today.getFullYear(), m:today.getMonth()};
  const {y, m} = calView;
  $("calMonth").textContent = MONTHS[m]; $("calYear").textContent = y;
  const byDay = calItemsByDay();
  const first = new Date(y, m, 1), days = new Date(y, m+1, 0).getDate();
  const lead = (first.getDay()+6) % 7;                       // Monday first, like a paper calendar
  const total = Math.ceil((lead+days)/7)*7;
  if(!calSel || !calSel.startsWith(`${y}-${pad(m+1)}`)) calSel = (today.getFullYear()===y && today.getMonth()===m) ? todayK : null;
  let html = ["MON","TUE","WED","THU","FRI","SAT","SUN"].map(d=>`<div class="cal-dow">${d}</div>`).join("");
  for(let i=0;i<total;i++){
    const dnum = i-lead+1;
    if(dnum<1 || dnum>days){ html += `<div class="cal-cell blank"></div>`; continue; }
    const k = `${y}-${pad(m+1)}-${pad(dnum)}`, its = byDay[k] || [];
    const cls = ["cal-cell", k===todayK?"today":"", k<todayK?"past":"", k===calSel?"sel":""].join(" ");
    const col = i % 7;                                       // 0 = Monday, 6 = Sunday
    const chips = its.slice(0,2).map(it=>{
      const last = !it._pos || it._pos==="end";
      let cls = "", label = esc(it.title);
      if(it._pos){
        // each week row gets its own piece of the bar: rounded where it starts/ends, and its own label
        const rowStart = it._pos==="start" || col===0, rowEnd = it._pos==="end" || col===6;
        cls = "span" + (rowStart ? " row-start" : "") + (rowEnd ? " row-end" : "");
        const n = Math.min(daysBetween(k, it.endK) + 1, 7 - col);
        label = rowStart ? `<span class="cl" style="--n:${n}">${esc(it.title)}</span>` : "&nbsp;";
      }
      return `<span class="cal-chip ${isTestTitle(it.title)?"test":""} ${cls}" draggable="true" data-key="${esc(it.key)}" data-day="${k}" title="${esc(it.title)} (drag to move${last ? ", drag the right edge to make it longer" : ""})">${label}${last ? `<i class="cal-rs" aria-hidden="true"></i>` : ""}</span>`;
    }).join("")
      + (its.length>2 ? `<span class="cal-more">+${its.length-2} more</span>` : "");
    html += `<button class="${cls}" data-d="${k}"><span class="n">${dnum}</span>${chips}</button>`;
  }
  const g = $("calGrid"); g.innerHTML = html;
  if(anim){ g.classList.remove("anim-next","anim-prev"); void g.offsetWidth; g.classList.add(anim); }
  renderCalDay(byDay);
  // status line
  const bits = [];
  if(!state.todoUrl && !state.tasksUrl){ $("calStatus").innerHTML = showHints ? `<a href="#" id="connectLink">Connect your To-do calendar</a> to fill this in.` : ""; const cl = $("connectLink"); if(cl) cl.onclick = (e)=>{ e.preventDefault(); openSettings("todoUrl"); }; return; }
  if(state.todoUrl) bits.push(state.todoError ? "To-do calendar sync issue: "+state.todoError : state.todoAt ? `Synced ${new Date(state.todoAt).toLocaleTimeString([], {hour:"numeric",minute:"2-digit"})}` : "Syncing…");
  if(state.tasksUrl && state.gtasksError) bits.push("Google Tasks: using the last list it got");
  $("calStatus").textContent = bits.join(" · ");
}
function renderCalDay(byDay){
  const box = $("calDay");
  const undated = upcomingItems(true).filter(x=>!x.date);
  let html = "";
  if(calSel){
    const [yy,mm,dd] = calSel.split("-").map(Number), d = new Date(yy,mm-1,dd);
    const its = (byDay || calItemsByDay())[calSel] || [];
    const label = calSel===ymd(logical().date) ? "Today" : d.toLocaleDateString(undefined,{weekday:"long",month:"short",day:"numeric"});
    html += `<h3>${label}<button class="ghost addhere" data-d="${calSel}">+ Add on this day</button></h3><ul class="upcoming">`
      + (its.length ? its.map(it=>`<li data-key="${esc(it.key)}" draggable="true" title="Drag onto a day to move it"><span>${esc(it.title)}${it.endK ? ` <span class="muted small">· ${shortDay(ymd(it.date))} – ${shortDay(it.endK)}</span>` : ""}${it.pending ? ` <span class="tag ${state.tasksUrl?"carry":""}" title="${state.tasksUrl?"Will be added to Google Calendar the next time Lock In can reach Google":"Only in Lock In — set up Google sync in ⚙︎ to send it to Google Calendar"}">${state.tasksUrl?"⟳ not synced yet":"only here"}</span>`:""}${it.date && !it.allDay ? ` <span class="muted">· ${it.date.toLocaleTimeString([], {hour:"numeric",minute:"2-digit"})}</span>`:""}${it.list && it.list!=="My Tasks" ? ` <span class="list">· ${esc(it.list)}</span>`:""}</span><button class="chk" title="Done — hide it">✓</button></li>`).join("")
                    : `<li class="muted small">Nothing due.</li>`) + `</ul>`;
  }
  if(undated.length) html += `<h3 style="margin-top:12px">No date</h3><ul class="upcoming">` + undated.slice(0,8).map(it=>`<li data-key="${esc(it.key)}"><span>${esc(it.title)}</span><button class="chk" title="Done — hide it">✓</button></li>`).join("") + `</ul>`;
  box.innerHTML = html;
}
function calShift(delta){
  const d = new Date(calView.y, calView.m + delta, 1);
  calView = {y:d.getFullYear(), m:d.getMonth()}; calUserMoved = true; calSel = null;
  const t = logical().date; if(calView.y===t.getFullYear() && calView.m===t.getMonth()) calUserMoved = false;
  renderUpcoming(delta>0 ? "anim-next" : "anim-prev");
}
$("calPrev").onclick = ()=>calShift(-1);
$("calNext").onclick = ()=>calShift(1);
$("calTodayBtn").onclick = ()=>{ const back = calView && (calView.y*12+calView.m) > (logical().date.getFullYear()*12+logical().date.getMonth()); calUserMoved = false; calSel = null; renderUpcoming(back ? "anim-prev" : "anim-next"); };
// scroll over the calendar to move between months (like Google Calendar)
let calWheelAt = 0, calWheelAcc = 0;
$("calGrid").addEventListener("wheel", e=>{
  e.preventDefault();
  const d = Math.abs(e.deltaY) >= Math.abs(e.deltaX) ? e.deltaY : e.deltaX;
  calWheelAcc += d;
  if(Date.now()-calWheelAt < 420 || Math.abs(calWheelAcc) < 40) return;
  calWheelAt = Date.now(); calShift(calWheelAcc > 0 ? 1 : -1); calWheelAcc = 0;
}, {passive:false});
$("calGrid").addEventListener("click", e=>{
  const c = e.target.closest(".cal-cell[data-d]"); if(!c) return;
  if(Date.now() - calJustResized < 400) return;                     // just finished stretching an item
  const chip = e.target.closest(".cal-chip[data-key]");
  if(calSel !== c.dataset.d){ calSel = c.dataset.d; renderUpcoming(); }
  if(chip){ const again = document.querySelector(`#calGrid .cal-chip[data-key="${CSS.escape(chip.dataset.key)}"]`); openTaskPop(chip.dataset.key, again || chip); }
});
$("calDay").addEventListener("click", async e=>{
  if(e.target.matches(".addhere")){ openMakePop(e.target, e.target.dataset.d); return; }
  if(!e.target.matches(".chk")){ const li = e.target.closest("li[data-key]"); if(li) openTaskPop(li.dataset.key, li.firstElementChild || li); return; }
  const li = e.target.closest("li[data-key]"); const it = upcomingItems(true).find(x=>x.key===li.dataset.key); if(!it) return;
  li.style.transition = "opacity .3s"; li.style.opacity = .3;
  if(it.src==="local"){ it.local.done = true; await save("dueItems"); }
  else { state.todoDone[it.key] = true; await save("todoDone"); }
  if(it.src==="gt"){ gtasksCall({action:"complete", list:it.gt.list, id:it.gt.id}).then(async r=>{ if(r.ok){ state.gtasks = state.gtasks.filter(x=>x!==it.gt); await save("gtasks"); } }).catch(()=>{}); }
  setTimeout(renderAll, 250);
});

// ===== Task pop-up: click a task in the calendar (or the list under it) to see what it is and when it's due =====
// It grows out of the task you clicked, and shrinks back into it when it closes.
let popKey = null;
function relDay(d){
  const a = new Date(d); a.setHours(0,0,0,0); const b = new Date(logical().date); b.setHours(0,0,0,0);
  const n = Math.round((a - b)/864e5);
  return n===0 ? "today" : n===1 ? "tomorrow" : n===-1 ? "yesterday" : n > 0 ? `in ${n} days` : `${-n} days ago`;
}
function openTaskPop(key, anchor){
  const it = upcomingItems(true).find(x=>x.key===key); if(!it || !anchor) return;
  closeTaskPop(true);
  popKey = key;
  const pop = document.createElement("div"); pop.className = "task-pop"; pop.id = "taskPop"; pop.setAttribute("role","dialog");
  const test = isTestTitle(it.title), subj = detectSubject(it.title);
  const src = it.src==="cal" ? "To-do calendar" : it.src==="gt" ? (it.list && it.list!=="My Tasks" ? it.list : "Google Tasks") : "Added in Lock In";
  const desc = (it.src==="gt" ? (it.gt && it.gt.notes) : it.desc || "") || "";
  const when = it.date
    ? `${it.date.toLocaleDateString(undefined,{weekday:"long", month:"short", day:"numeric"})}${!it.allDay ? " · " + it.date.toLocaleTimeString([], {hour:"numeric", minute:"2-digit"}) : ""}`
    : "No due date";
  const rel = it.date ? relDay(it.date) : "";
  const soon = it.date && /today|tomorrow|ago/.test(rel);
  pop.innerHTML = `
    <div class="tp-tags">${test ? `<span class="tp-tag test">Test</span>` : ""}${subj && subj!=="Other" ? `<span class="tp-tag">${esc(subj)}</span>` : ""}<span class="tp-tag soft">${esc(src)}</span></div>
    <div class="tp-title">${esc(it.title)}</div>
    <div class="tp-due ${soon ? "soon" : ""}"><span class="tp-ic">🗓</span><span>${esc(when)}${rel ? ` <b>${rel}</b>` : ""}</span></div>
    ${it.src==="local"
      ? `<textarea class="tp-edit" rows="3" placeholder="Add a description…">${esc(desc)}</textarea>`
      : `<div class="tp-desc ${desc ? "" : "none"}">${desc ? esc(desc.trim()).replace(/\n/g,"<br>") : "No description. Add one in Google Calendar and it shows up here."}</div>`}
    <div class="tp-actions"><button class="ghost mini tp-close">Close</button><button class="primary mini tp-done">✓ Done</button></div>`;
  document.body.appendChild(pop);
  anchor.classList.add("tp-from");
  pop._anchor = anchor;
  placeTaskPop(pop);
  requestAnimationFrame(()=>pop.classList.add("open"));
  pop.querySelector(".tp-close").onclick = ()=>closeTaskPop();
  const ed = pop.querySelector(".tp-edit");
  if(ed){ let tm; ed.addEventListener("input", ()=>{ clearTimeout(tm); tm = setTimeout(async ()=>{ it.local.desc = ed.value; await save("dueItems"); }, 300); }); }
  pop.querySelector(".tp-done").onclick = async ()=>{
    closeTaskPop(); await markItemDone(it, true);
    if(it.src==="gt"){ gtasksCall({action:"complete", list:it.gt.list, id:it.gt.id}).then(async r=>{ if(r.ok){ state.gtasks = state.gtasks.filter(x=>x!==it.gt); await save("gtasks"); } }).catch(()=>{}); }
    setTimeout(renderAll, 250);
  };
}
// next to the task (below it, or above if there's no room), growing out of that spot
function placeTaskPop(pop){
  const r = pop._anchor.getBoundingClientRect(), pw = pop.offsetWidth, ph = pop.offsetHeight, gap = 10;
  let left = r.left + r.width/2 - pw/2, top = r.bottom + gap, below = true;
  if(top + ph > innerHeight - 12 && r.top - gap - ph > 12){ top = r.top - gap - ph; below = false; }
  left = Math.max(12, Math.min(innerWidth - pw - 12, left));
  pop.style.left = left + "px"; pop.style.top = top + "px";
  const ox = r.left + r.width/2 - left, oy = below ? -gap : ph + gap;
  pop.style.transformOrigin = `${ox}px ${oy}px`;
  pop.style.setProperty("--ax", Math.max(16, Math.min(pw-16, ox)) + "px"); pop.dataset.side = below ? "below" : "above";
  return r.bottom > 0 && r.top < innerHeight;                    // is the task still on screen?
}
// "Make a task": the same pop-up, growing out of the button, with the title, due date, time and a description
function openMakePop(anchor, date){
  closeTaskPop(true);
  const pop = document.createElement("form"); pop.className = "task-pop make-pop"; pop.id = "taskPop"; pop.setAttribute("role","dialog");
  pop.innerHTML = `
    <div class="tp-head">New task</div>
    <input class="mp-title" placeholder="What's due? e.g. history essay" autocomplete="off" required>
    <div class="mp-row"><label><span>Due</span><input type="date" class="mp-date" required></label><label><span>Time <i>(optional)</i></span><input type="time" class="mp-time"></label></div>
    <textarea class="tp-edit mp-desc" rows="3" placeholder="Description (optional): what to bring, chapters, notes…"></textarea>
    <div class="tp-actions"><button type="button" class="ghost mini tp-close">Cancel</button><button class="primary mini">Add task</button></div>`;
  document.body.appendChild(pop);
  pop.querySelector(".mp-date").value = date || ymd(logical().date);
  anchor.classList.add("tp-from"); pop._anchor = anchor;
  placeTaskPop(pop);
  requestAnimationFrame(()=>pop.classList.add("open"));
  setTimeout(()=>pop.querySelector(".mp-title").focus({preventScroll:true}), 60);
  pop.querySelector(".tp-close").onclick = ()=>closeTaskPop();
  pop.addEventListener("submit", async e=>{
    e.preventDefault();
    const title = pop.querySelector(".mp-title").value.trim(); if(!title) return;
    const d = pop.querySelector(".mp-date").value || ymd(logical().date), t = pop.querySelector(".mp-time").value || null, desc = pop.querySelector(".mp-desc").value.trim();
    closeTaskPop();
    await addDueItem(title, d, t, desc);
  });
}
$("makeTaskBtn").onclick = (e)=>{ if($("taskPop") && $("taskPop")._anchor===e.currentTarget) return closeTaskPop(); openMakePop(e.currentTarget, calSel); };
function closeTaskPop(now){
  const pop = $("taskPop"); if(!pop) return;
  popKey = null; pop.id = "";
  if(pop._anchor) pop._anchor.classList.remove("tp-from");
  if(now){ pop.remove(); return; }
  pop.classList.remove("open"); pop.classList.add("closing");
  setTimeout(()=>pop.remove(), 220);
}
document.addEventListener("mousedown", e=>{ if($("taskPop") && !e.target.closest(".task-pop, .cal-chip[data-key], #calDay li[data-key], #makeTaskBtn, .addhere")) closeTaskPop(); }, true);
document.addEventListener("keydown", e=>{ if(e.key==="Escape" && $("taskPop")){ e.stopPropagation(); closeTaskPop(); } }, true);
// scrolling moves it along with the task; it closes once the task scrolls out of view
window.addEventListener("scroll", ()=>{ const p = $("taskPop"); if(p && p._anchor && !placeTaskPop(p)) closeTaskPop(); }, {passive:true});
window.addEventListener("resize", ()=>{ const p = $("taskPop"); if(p && p._anchor) placeTaskPop(p); });

// ===== Checking things off → Google Calendar =====
// A task that came from your To-do calendar (or one you added with "Add something due") gets a ✓ in front of
// its title in Google Calendar when you check it off, and loses it if you uncheck it. If Google is blocked
// (school Wi-Fi), the change waits in a queue and goes through on the next sync.
const norm = (s)=> String(s||"").toLowerCase().replace(/^\s*✓\s*/,"").replace(/\s+/g," ").trim();
function calRefOf(it){
  if(!it) return null;
  if(it.src==="cal" && it.calUid) return it.calUid;
  if(it.src==="local" && it.local && it.local.eventId) return it.local.eventId;
  return null;
}
// which calendar item a task is about: the suggestion it came from (if it's that same thing), or one with the same name
function linkedItem(t){
  const items = upcomingItems(true);
  return (t.recoUid && items.find(x=>x.uid===t.recoUid && norm(x.title)===norm(t.text)))
      || items.find(x=>norm(x.title)===norm(t.text)) || null;
}
async function markItemDone(it, done){
  if(it.src==="local"){ it.local.done = done; await save("dueItems"); }
  else if(done) { state.todoDone[it.key] = true; await save("todoDone"); }
  else { delete state.todoDone[it.key]; await save("todoDone"); }
  const id = calRefOf(it); if(id) queueDone(id, done);
}
async function syncTaskDone(t){
  if(t.done){
    const it = linkedItem(t); if(!it) return;
    t.calLink = {key:it.key, id:calRefOf(it), local:it.src==="local" ? it.local.id : null};
    await markItemDone(it, true);
  } else if(t.calLink){                                             // unchecked: undo it everywhere
    const L = t.calLink; t.calLink = null;
    if(L.local){ const d = (state.dueItems||[]).find(x=>x.id===L.local); if(d){ d.done = false; await save("dueItems"); } }
    else { delete state.todoDone[L.key]; await save("todoDone"); }
    if(L.id) queueDone(L.id, false);
  }
}
async function queueDone(id, done){
  state.doneQueue = (state.doneQueue||[]).filter(x=>x.id!==id).concat({id, done});
  await save("doneQueue"); flushDone();
}
let flushChain = Promise.resolve(), oldScriptWarned = false;
// every call waits its turn, so nothing checked off is ever skipped
function flushDone(){ flushChain = flushChain.then(flushOnce, flushOnce); return flushChain; }
async function flushOnce(){
  if(!state.tasksUrl || !(state.doneQueue||[]).length) return;
  for(const q of [...state.doneQueue]){
    let r;
    try{ r = await gtasksCall({action: q.done ? "doneEvent" : "undoneEvent", id:q.id, cal:todoCalendarId()||null}); }
    catch(e){ return; }                                             // offline or blocked: try again next sync
    // sent, or the event is gone, or the script is too old to know this action → stop retrying it
    if(r && (r.ok || /not found/i.test(r.error||"") || Array.isArray(r.tasks))){
      state.doneQueue = (state.doneQueue||[]).filter(x=>!(x.id===q.id && x.done===q.done));
      await save("doneQueue");
      if(Array.isArray(r.tasks) && !oldScriptWarned){ oldScriptWarned = true;
        toast("Update your Google script", "To ✓ things in Google Calendar when you check them off: Settings → Copy script → paste it at script.google.com → Deploy → Manage deployments → ✎ → New version → Deploy."); }
    }
  }
}
// things you already checked off before this existed: catch them up once
async function catchUpDone(){
  if(state.doneCatchUp || !state.tasksUrl) return;
  for(const t of state.tasks) if(t.done && !t.calLink) await syncTaskDone(t);
  state.doneCatchUp = true; await save("doneCatchUp"); await save("tasks");
}

async function gtasksCall(params){
  const u = new URL(state.tasksUrl);
  Object.entries(params).forEach(([k,v])=>{ if(v!=null) u.searchParams.set(k,v); });
  const r = await fetch(u, {cache:"no-store", redirect:"follow"});
  if(!r.ok) throw new Error("HTTP "+r.status);
  const txt = await r.text();
  try{ return JSON.parse(txt); }catch(e){ throw new Error("the link didn't return task data — check it's the /exec Web app URL and access is 'Anyone'"); }
}
async function syncTasks(force){
  if(!state.tasksUrl) return;
  if(!force && Date.now()-state.gtasksAt < 3*60e3) return;
  try{
    const r = await gtasksCall({action:"list"});
    if(!Array.isArray(r.tasks)) throw new Error(r.error || "unexpected reply");
    state.gtasks = r.tasks; state.gtasksAt = Date.now(); state.gtasksError = "";
    await save("gtasks"); await save("gtasksAt");
  }catch(e){ state.gtasksError = e.message; }
  await save("gtasksError");
  renderAll();
}

// To-do calendar (iCal) → Coming up
async function syncTodo(force){
  if(!state.todoUrl) return;
  if(!force && Date.now()-state.todoAt < 3*60e3) return;
  try{
    const r = await fetch(state.todoUrl, {cache:"no-store"});
    if(!r.ok) throw new Error("HTTP "+r.status+(r.status===404?" — check the link":""));
    const text = await r.text();
    if(!text.includes("BEGIN:VCALENDAR")) throw new Error("that link isn't an iCal address");
    const from = new Date(); from.setHours(0,0,0,0); from.setDate(1); from.setMonth(from.getMonth()-2);
    const to = new Date(from); to.setMonth(to.getMonth()+15);   // two months back, a year ahead — for the month calendar
    state.todoCache = ICal.expand(ICal.parse(text), from, to).map(e=>({uid:e.uid, title:e.title, start:e.start.getTime(), end:e.end ? e.end.getTime() : null, allDay:e.allDay, desc:(e.desc||"").slice(0,600)}));
    state.todoAt = Date.now(); state.todoError = "";
    await save("todoCache"); await save("todoAt");
  }catch(e){ state.todoError = e.message; }
  await save("todoError");
  renderAll();
}
// the calendar's ID, from its iCal link (used to pre-pick "To-do" when adding)
function todoCalendarId(){
  const m = (state.todoUrl||"").match(/\/ical\/([^/]+)\//); return m ? decodeURIComponent(m[1]) : "";
}

// Optional: Google Calendar iCal links → today's events in the task card
async function syncCalendar(force){
  if(!state.icalUrls.length) return;
  if(!force && Date.now()-state.calFetchedAt < 5*60e3) return;
  const from = new Date(); from.setHours(0,0,0,0); from.setDate(from.getDate()-1);
  const to = new Date(from); to.setDate(to.getDate()+3);
  let all = [], errors = [];
  await Promise.all(state.icalUrls.map(async (url,i)=>{
    try{
      const r = await fetch(url, {cache:"no-store"});
      if(!r.ok) throw new Error("HTTP "+r.status);
      const text = await r.text();
      if(!text.includes("BEGIN:VCALENDAR")) throw new Error("not an iCal link");
      all = all.concat(ICal.expand(ICal.parse(text), from, to));
    }catch(e){ errors.push(`calendar ${i+1}: ${e.message}`); }
  }));
  state.calError = errors.join("; ");
  if(all.length || !errors.length){
    state.calCache = all.sort((a,b)=>a.start-b.start).map(e=>({...e, start:e.start.getTime(), end:e.end.getTime()}));
    state.calFetchedAt = Date.now();
    await save("calCache"); await save("calFetchedAt");
  }
  await save("calError");
  renderAll();
}

// Add something due — saved right here (no Google Calendar tab), then a little pop-up confirms it
let toastTimer = null;
function toast(title, sub, undo, label){
  const t = $("toast");
  t.innerHTML = `<div><div class="tt">${esc(title)}</div><div class="ts">${sub}</div></div>` + (undo ? `<button class="ghost" id="toastUndo">${esc(label || "Undo")}</button>` : "");
  t.classList.add("show");
  if(undo) $("toastUndo").onclick = ()=>{ undo(); t.classList.remove("show"); };
  clearTimeout(toastTimer); toastTimer = setTimeout(()=>t.classList.remove("show"), label ? 15000 : 4500);
}
function dueLabel(date, time){
  const [y,m,d] = date.split("-").map(Number), dt = new Date(y,m-1,d), today = logical().date;
  const days = Math.round((dt - today)/864e5);
  const dayTxt = days===0 ? "today" : days===1 ? "tomorrow" : dt.toLocaleDateString(undefined,{weekday:"long", month:"short", day:"numeric"});
  const timeTxt = time ? " at " + new Date(y,m-1,d,...time.split(":").map(Number)).toLocaleTimeString([], {hour:"numeric", minute:"2-digit"}) : "";
  const away = days>1 ? ` · in ${days} days` : "";
  return `Due <b>${dayTxt}${timeTxt}</b>${away}`;
}
// Send anything added here to Google Calendar (through your Google script). Retries until it gets through.
let dueSyncing = false;
async function syncDueItems(){
  if(!state.tasksUrl || dueSyncing) return {sent:0, failed:0};
  dueSyncing = true; let sent = 0, failed = 0;
  try{
    for(const t of (state.dueItems||[]).filter(x=>!x.synced && !x.done)){
      try{
        const r = await gtasksCall({action:"addEvent", title:t.title, date:t.date, time:t.time||null, desc:t.desc||"", cal:todoCalendarId()||null});
        if(r && r.ok){ t.synced = true; t.eventId = r.id; sent++; }
        else { failed++; t.syncError = (r && r.error) || "not saved"; }
      }catch(e){ failed++; t.syncError = e.message; break; }            // network blocked — try again later
    }
    if(sent || failed) await save("dueItems");
    if(sent) setTimeout(()=>syncTodo(true), 15000);
  } finally { dueSyncing = false; }
  return {sent, failed};
}

async function addDueItem(title, date, time, desc){
  const item = {id:Math.random().toString(36).slice(2), title, date, time, desc:desc||""};
  state.dueItems = [...(state.dueItems||[]), item]; await save("dueItems");
  calSel = date; const [y,m] = date.split("-").map(Number);              // jump the calendar to that day
  calView = {y, m:m-1}; const t = logical().date; calUserMoved = !(t.getFullYear()===y && t.getMonth()===m-1);
  renderAll();
  const undo = async ()=>{
    state.dueItems = state.dueItems.filter(x=>x.id!==item.id); await save("dueItems"); renderAll();
    if(item.synced && item.eventId) gtasksCall({action:"deleteEvent", id:item.eventId, cal:todoCalendarId()||null}).catch(()=>{});
  };
  if(!state.tasksUrl){
    toast(`Added “${title}”`, dueLabel(date, time) + `<br>Saved in Lock In · set up Google sync in ⚙︎ to send it to Google Calendar`, undo);
    return;
  }
  toast(`Added “${title}”`, dueLabel(date, time) + `<br>Adding to Google Calendar…`, undo);
  const r = await syncDueItems(); renderAll();
  const line = item.synced ? `<br>Added to Google Calendar ✓` : `<br>Saved here · will add to Google Calendar when it can reach Google`;
  if($("toast").classList.contains("show")) toast(`Added “${title}”`, dueLabel(date, time) + line, undo);
  return item;
}

// ===== Sleep log =====
// End-of-day check-in: finish or move today's open tasks, then log sleep
function tomorrowInfo(){
  const d = new Date(logical().date); d.setDate(d.getDate()+1);
  const k = ymd(d), dow = d.getDay();
  const due = upcomingItems(true).filter(x=>x.date && ymd(x.date)===k).map(x=>x.title);
  const blocks = baseBlocks(k, dow).filter(b=>!["rest","free"].includes(KIND(b.subj)));
  const first = blocks[0];
  let txt = `<b>Tomorrow</b> (${d.toLocaleDateString(undefined,{weekday:"long"})}): `;
  txt += due.length ? `${due.length} due: ${due.slice(0,3).map(esc).join(", ")}${due.length>3?"…":""}.` : "nothing due.";
  if(first) txt += ` First block: ${esc(first.what)} at ${fmt(dayMin(hhmmToMin(first.s)))}.`;
  return {k, txt};
}
$("sleepBtn").onclick = ()=>{
  const open = openTasks();
  if(!open.length) return logSleep();
  $("checkList").innerHTML = open.map(t=>`<li data-id="${t.id}">
      <label class="row-c"><input type="checkbox" class="cd"><span>${esc(t.text)}</span></label>
      <select class="cw"><option value="tomorrow">Move to tomorrow</option><option value="drop">Drop it</option></select></li>`).join("");
  $("checkTomorrow").innerHTML = tomorrowInfo().txt;
  $("checkin").classList.remove("hidden");
};
$("checkList").addEventListener("change", e=>{ if(e.target.matches(".cd")) e.target.closest("li").classList.toggle("done", e.target.checked); });
$("checkSkip").onclick = ()=>{ $("checkin").classList.add("hidden"); logSleep(); };
$("checkSave").onclick = async ()=>{
  const {dk} = logical(), tk = tomorrowInfo().k;
  let moved = 0;
  document.querySelectorAll("#checkList li").forEach(li=>{
    const t = state.tasks.find(x=>x.id===li.dataset.id); if(!t) return;
    if(li.querySelector(".cd").checked){ t.done = true; t.doneOn = dk; }
    else if(li.querySelector(".cw").value==="drop") state.tasks = state.tasks.filter(x=>x!==t);
    else { t.date = tk; moved++; }
  });
  await save("tasks"); renderAll();
  $("checkin").classList.add("hidden");
  logSleep(moved ? `Moved ${moved} to tomorrow.` : "");
};
async function logSleep(extra){
  const now = Date.now();
  const last = state.sleepLog[state.sleepLog.length-1];
  if(last && now-last < 30*60e3) state.sleepLog[state.sleepLog.length-1] = now; else state.sleepLog.push(now);
  await save("sleepLog");
  openSleep(`Logged ${fmt(logical(now).mins)}. ${extra ? extra+" " : ""}Good night 🌙`);
}
function openSleep(msg){
  const log = state.sleepLog.slice().reverse();
  $("sleepMsg").textContent = msg || "";
  const m = (ts)=>logical(ts).mins;
  const recent = state.sleepLog.slice(-7).map(m);
  const avg = recent.length ? recent.reduce((a,b)=>a+b,0)/recent.length : null;
  $("sleepStats").innerHTML = log.length ? `
    <div><b>${fmt(avg)}</b>avg bedtime (last ${recent.length})</div>
    <div><b>${fmt(Math.min(...recent))}</b>earliest</div>
    <div><b>${fmt(Math.max(...recent))}</b>latest</div>` : "";
  const last14 = state.sleepLog.slice(-14).map(m);
  const lo = Math.min(...last14, 1260)-30, hi = Math.max(...last14, 1500)+30;
  $("sleepChart").innerHTML = last14.map((v,i)=>`<div style="height:${(v-lo)/(hi-lo)*100}%" title="${fmt(v)}"></div>`).join("");
  $("sleepChart").style.display = last14.length>1 ? "" : "none";
  $("sleepList").innerHTML = log.length ? log.slice(0,30).map(ts=>{
    const L = logical(ts);
    return `<li data-ts="${ts}"><span class="d">${L.date.toLocaleDateString(undefined,{weekday:"short",month:"short",day:"numeric"})}</span><span>${fmt(L.mins)}</span><button class="x" title="Delete">✕</button></li>`;
  }).join("") : `<li class="muted small">No sleep times yet.</li>`;
  $("sleepModal").classList.remove("hidden");
}
$("sleepList").addEventListener("click", async e=>{
  const li = e.target.closest("li[data-ts]"); if(!li || !e.target.matches(".x")) return;
  state.sleepLog = state.sleepLog.filter(t=>t!==+li.dataset.ts); await save("sleepLog"); openSleep();
});
$("closeSleep").onclick = ()=>$("sleepModal").classList.add("hidden");

// ===== Lock-in mode =====
// The session lives in storage ("session"), not in this page, so it keeps running while you work in
// other tabs. The background script runs the end-of-session alarm, the toolbar badge (minutes left),
// BlockSite, and the "Session done" notification. Every Lock In tab shows the same session.
let timer = {end:0, remaining:25*60e3, running:false, used:false, segStart:0, subject:"Other"};
const saveSession = ()=> store.set("session", timer);
// Session lengths on the slider: 5-min steps up to an hour, then 15-min steps up to 5 hours
const FOCUS_STEPS = [...Array.from({length:12},(_,i)=>5*(i+1)), ...Array.from({length:16},(_,i)=>75+15*i)];   // 5…60, 75…300
const fmtLen = (m)=> m<60 ? `${m} min` : `${Math.floor(m/60)} hr${m%60 ? ` ${m%60} min` : ""}`;
function syncFocusSlider(){
  const m = state.focusMin || 25;
  let i = FOCUS_STEPS.findIndex(x=>x>=m); if(i<0) i = FOCUS_STEPS.length-1;
  $("focusSlider").value = i; $("focusLabel").textContent = fmtLen(FOCUS_STEPS[i]);
}
async function setFocusLen(i){
  i = Math.max(0, Math.min(FOCUS_STEPS.length-1, i));
  state.focusMin = FOCUS_STEPS[i]; $("focusSlider").value = i; $("focusLabel").textContent = fmtLen(state.focusMin);
  if(timer.running) startTimer(state.focusMin);                  // running: restart at the new length
  else resetTimer(state.focusMin);                                 // paused: just set the new length
  await save("focusMin");
}
function topTask(){
  const {cur} = currentBlock();
  if(cur && cur.task && !cur.task.done) return cur.task;
  if(cur && cur.queue && cur.queue.length) return cur.queue[0];
  const t = openTasks();
  return (cur && t.find(x=>x.subject===cur.subj)) || t[0] || null;
}
function applyDim(){
  // Text brightness (Lock in settings, bottom-right ⚙︎)
  const tx = state.lockText ?? 100;
  $("lockInner").style.opacity = (tx/100).toFixed(2);
  $("textSlider").value = tx; $("textVal").textContent = tx + "%";
}
function openLock(){
  const {cur} = currentBlock();
  $("lockTitle").textContent = cur ? cur.what : "Focus session";
  const t = topTask(); $("lockTask").textContent = t ? "→ "+t.text : "Pick ONE thing and do only that.";
  applyDim();
  $("lockOverlay").classList.remove("hidden");
  syncFocusSlider();
  if(!timer.running && !timer.used) resetTimer(state.focusMin || 25);   // opens paused — press ▶ to start (after a finished session it shows "Break")
  setPlayLabel(); tickTimer();
}
// Minimize: hide the big timer and go work — the session keeps running
function closeLock(){
  $("lockOverlay").classList.add("hidden");
  if(document.fullscreenElement) document.exitFullscreen().catch(()=>{});
  document.title = "New Tab"; renderSessPill();
}
async function endSession(){
  commitFocus();
  timer = {end:0, remaining:(state.focusMin||25)*60e3, running:false, used:false, segStart:0, subject:"Other"};
  await saveSession(); closeLock();
}
function startTimer(min){
  commitFocus();
  timer = {remaining:min*60e3, end:Date.now()+min*60e3, running:true, used:true, segStart:Date.now(), subject:focusSubject()};
  saveSession(); setPlayLabel(); document.title = "New Tab";
}
function resetTimer(min){ timer = {...timer, remaining:min*60e3, end:0, running:false, used:false, segStart:0}; saveSession(); setPlayLabel(); tickTimer(); }
function setPlayLabel(){
  const b = $("lockPause");
  b.textContent = timer.running ? "⏸ Pause" : timer.used && timer.remaining>0 ? "▶ Resume" : "▶ Start";
  b.className = timer.running ? "ghost" : "primary";
}
// ===== Focus stats: minutes the timer actually ran =====
function focusSubject(){
  const {cur} = currentBlock(), t = topTask();
  if(cur && CLASSES.some(c=>c.name===cur.subj)) return cur.subj;
  return (t && t.subject) || "Other";
}
function commitFocus(){
  if(!timer.running || !timer.segStart) return;
  const mins = (Math.min(Date.now(), timer.end) - timer.segStart)/60e3;
  timer.segStart = Date.now(); saveSession();          // the background reads this when time runs out
  if(mins < 0.05) return;
  const {dk} = logical(), r = state.focusLog[dk] = state.focusLog[dk] || {m:0, s:{}};
  r.m += mins; const sj = timer.subject || "Other"; r.s[sj] = (r.s[sj]||0) + mins;
  save("focusLog"); renderFocus();
}
const liveFocusMins = ()=> timer.running && timer.segStart ? Math.max(0, (Math.min(Date.now(), timer.end) - timer.segStart)/60e3) : 0;
// ===== BlockSite on while a session runs (the background script does the switching) =====
const sendBg = (msg)=> new Promise(res=>{ try{ chrome.runtime.sendMessage(msg, r=>{ void chrome.runtime.lastError; res(r||{}); }); }catch(e){ res({}); } });
const timeLeft = ()=> timer.running ? Math.max(0, timer.end-Date.now()) : timer.remaining;
const fmtClock = (ms)=>{ const s = Math.ceil(ms/1000), hh = Math.floor(s/3600), mm = Math.floor(s/60)%60, ss = s%60; return hh ? `${hh}:${pad(mm)}:${pad(ss)}` : `${pad(mm)}:${pad(ss)}`; };
function tickTimer(){
  renderSessPill();
  if($("lockOverlay").classList.contains("hidden")) return;
  const ms = timeLeft();
  if(timer.used && ms===0){ $("lockTimer").textContent = "Break ☕"; document.title = "⏰ Break time"; }
  else $("lockTimer").textContent = fmtClock(ms);
  setPlayLabel();
}
// Small "Locked in · 18:42" pill in the corner of Lock In while a session is going and the big timer is hidden
function renderSessPill(){
  const p = $("sessPill"), show = timer.used && $("lockOverlay").classList.contains("hidden");
  p.classList.toggle("hidden", !show);
  if(!show) return;
  const ms = timeLeft();
  p.innerHTML = ms===0 ? "☕ Session done · <b>take a break</b>" : `${timer.running ? "🔒" : "⏸"} ${timer.running ? "Locked in" : "Paused"} · <b>${fmtClock(ms)}</b>`;
}
$("sessPill").onclick = openLock;
$("lockBtn").onclick = openLock;
$("lockExit").onclick = closeLock;
$("lockEnd").onclick = endSession;
$("lockFull").onclick = ()=>{ if(document.fullscreenElement) document.exitFullscreen().catch(()=>{}); else document.documentElement.requestFullscreen?.().catch(()=>{}); };
$("textSlider").addEventListener("input", e=>{ state.lockText = +e.target.value; applyDim(); });
$("textSlider").addEventListener("change", ()=>save("lockText"));

$("focusSlider").addEventListener("input", e=>setFocusLen(+e.target.value));
$("focusSlider").addEventListener("wheel", e=>{ e.preventDefault(); setFocusLen(+$("focusSlider").value + (e.deltaY>0 ? -1 : 1)); }, {passive:false});
document.addEventListener("keydown", e=>{                       // Space = play / pause while locked in
  if(e.code!=="Space" || $("lockOverlay").classList.contains("hidden")) return;
  if(e.target.closest && e.target.closest("input,textarea,select,button")) return;
  e.preventDefault(); $("lockPause").click();
});
$("lockPause").onclick = ()=>{
  if(timer.running){ commitFocus(); timer.remaining = Math.max(0, timer.end-Date.now()); timer.running = false; timer.segStart = 0; saveSession(); }
  else if(timer.remaining<=0) return startTimer(state.focusMin || 25);    // after a finished session: start a new one
  else { timer.end = Date.now()+timer.remaining; timer.running = true; timer.used = true; timer.segStart = Date.now(); timer.subject = focusSubject(); saveSession(); }
  setPlayLabel(); tickTimer();
};
$("lockDone").onclick = async ()=>{
  const t = topTask(); if(t){ t.done=true; t.doneOn=logical().dk; await save("tasks"); renderAll(); }
  const n = topTask(); $("lockTask").textContent = n ? "→ "+n.text : "All tasks done. 🎉";
};
// another Lock In tab (or the background, when time's up) changed the session
function sessionFromStorage(s){
  if(!s) return;
  timer = s; setPlayLabel(); tickTimer(); renderFocus();
}

// ===== Accent color =====
const PRESETS = ["#ff1b2d","#fa1e4e","#ff5fa2","#a970ff","#7c9cff","#3fd0ff","#2ad4b0","#5ee0a8","#b6f35c","#ffd24a","#ff9f43","#e8eaf0"];
const SYS_OK = typeof CSS!=="undefined" && CSS.supports("color","AccentColor");
function onColor(hex){
  const n = parseInt(hex.slice(1),16), r=n>>16&255, g=n>>8&255, b=n&255;
  return (0.299*r+0.587*g+0.114*b) > 150 ? "#0b0d12" : "#ffffff";
}
function applyAccent(){
  const root = document.documentElement.style;
  if(state.accent==="system" && SYS_OK){ root.setProperty("--accent","AccentColor"); root.setProperty("--on-accent","AccentColorText"); }
  else {
    const c = /^#[0-9a-f]{6}$/i.test(state.accent) ? state.accent : "#7c9cff";
    // in light mode a very light accent (white, pale yellow…) would vanish, so it's shown as a deeper shade of itself
    let shown = c;
    if(typeof curMode==="function" && curMode()==="light" && lum(c) > .62){
      const n = parseInt(c.slice(1),16), k = Math.max(.35, 1 - (lum(c) - .38)*1.15);
      shown = "#" + [n>>16&255, n>>8&255, n&255].map(v=>Math.round(v*k*.62).toString(16).padStart(2,"0")).join("");
    }
    root.setProperty("--accent",shown); root.setProperty("--on-accent",onColor(shown)); $("customColor").value=c;
  }
  $("swatches").innerHTML = (SYS_OK?`<button class="sys ${state.accent==="system"?"on":""}" data-c="system" title="Match my system accent color"></button>`:"")
    + PRESETS.map(c=>`<button style="background:${c}" class="${state.accent===c?"on":""}" data-c="${c}" title="${c}"></button>`).join("");
}
async function setAccent(c){ state.accent=c; applyAccent(); await save("accent"); applyHoleTheme(); }
// ===== Black hole under Notes: original pink/purple, built from your accent color, or hidden =====
function holeThemeColor(){
  if(state.hole!=="theme") return null;
  const d = document.createElement("div"); d.style.color = "var(--accent)"; document.body.appendChild(d);
  const m = getComputedStyle(d).color.match(/[\d.]+/g); d.remove();
  return m ? m.slice(0,3).map(v=>Math.round(+v)) : null;
}
function applyHoleTheme(){
  const mode = state.hole || "original";
  document.querySelectorAll("#holeSeg [data-hole]").forEach(b=>b.classList.toggle("on", b.dataset.hole===mode));
  $("orbitCard").style.display = mode==="off" ? "none" : "";
  if(typeof SceneCustom!=="undefined"){ SceneCustom.show(mode==="custom"); SceneCustom.renderSettings(); }   // your own scene (scene.js)
  const rgb = holeThemeColor();
  try{ localStorage.setItem("lockin-hole", rgb ? JSON.stringify(rgb) : ""); }catch(e){}   // so the next tab starts in these colors
  if(typeof OrbitScene!=="undefined") OrbitScene.setTheme(rgb);
  // black hole or neutron star (your pick, in either light or dark mode), and which kind of neutron star
  if(!state.space) state.space = curMode()==="light" ? "neutron" : "blackhole";       // keeps what you were seeing before
  const ns = state.nstar || "both", neutron = state.space==="neutron";
  document.querySelectorAll("#spacePick [data-space]").forEach(b=>b.classList.toggle("on", b.dataset.space===state.space));
  document.querySelectorAll("#nsTiles [data-ns]").forEach(b=>b.classList.toggle("on", b.dataset.ns===ns));
  $("nsTiles").hidden = !neutron;
  try{ localStorage.setItem("lockin-nstar", ns); localStorage.setItem("lockin-hole-white", neutron ? "1" : ""); }catch(e){}
  if(typeof OrbitScene!=="undefined"){ if(OrbitScene.setStar) OrbitScene.setStar(ns); OrbitScene.setWhite(neutron); }
}
$("spacePick").addEventListener("click", async e=>{ const b = e.target.closest("[data-space]"); if(!b) return; state.space = b.dataset.space; await save("space"); applyHoleTheme(); });
$("nsTiles").addEventListener("click", async e=>{ const b = e.target.closest("[data-ns]"); if(!b) return; state.nstar = b.dataset.ns; await save("nstar"); applyHoleTheme(); });
$("holeSeg").addEventListener("click", async e=>{ const b = e.target.closest("[data-hole]"); if(!b) return; state.hole = b.dataset.hole; await save("hole"); applyHoleTheme();
  // "My own scene" opens the guide on the website: the prompt, and how to make one with Claude
  if(b.dataset.hole==="custom") window.open("https://luxry-xy.github.io/Lock-In/guide.html#scene", "_blank", "noopener");
});
// the two buttons that are left: they use the same file picker and remove button as before
$("scenePickNew").onclick = ()=> $("scenePick").click();
$("sceneRemoveNew").onclick = ()=> $("sceneRemove").click();
new MutationObserver(()=>{ $("sceneRemoveNew").style.display = $("sceneRemove").style.display; }).observe($("sceneRemove"), {attributes:true, attributeFilter:["style"]});
$("sceneRemoveNew").style.display = $("sceneRemove").style.display;
$("guideBtn").onclick = ()=>{ $("settings").classList.add("hidden"); loadExtras().then(()=>setTimeout(()=>Guide.start(), 150)); };
$("swatches").addEventListener("click", e=>{ const c=e.target.dataset.c; if(c) setAccent(c); });
$("customColor").addEventListener("input", e=>setAccent(e.target.value));
// keep all open tabs in sync when you change color/tasks in one
if(hasChrome && chrome.storage.onChanged) chrome.storage.onChanged.addListener(async (ch)=>{
  if(ch.captureQueue && (ch.captureQueue.newValue||[]).length){ processCaptures(); return; }
  if(ch.session) sessionFromStorage(ch.session.newValue);
  if(Object.keys(ch).every(k=>k==="syncLease" || k==="captureQueue" || k==="session")) return;      // bookkeeping only
  if(document.hidden){ staleTab = true; return; }                                  // catch up when you look at this tab
  // Take only the settings that actually changed, straight from the change itself. (Re-reading everything
  // could land after a newer edit in this tab and quietly undo it.) Our own saves match what we have → nothing to do.
  let changed = false;
  for(const [k, c] of Object.entries(ch)){
    if(!(k in state) || c.newValue===undefined) continue;
    if(JSON.stringify(c.newValue) === JSON.stringify(state[k])) continue;
    state[k] = c.newValue; changed = true;
  }
  if(!changed) return;
  if(ch.hole || ch.holeTheme || ch.accent || ch.sceneTint || ch.nstar || ch.space) applyHoleTheme();
  applyClasses(); applyAccent(); applyTheme(); if(ch.bg||ch.wall||ch.wallDim||ch.wallBw) applyBg(); renderAll(); });

// ===== Search bar (cursor is put here on every new tab) =====
// Search history: what you've searched from this bar (kept only in this browser). Up to 5 matches show as you type.
const HIST_MAX = 50, HIST_SHOW = 5;
let histItems = [], histSel = -1;
function rememberSearch(q){
  const k = q.toLowerCase();
  state.searchHist = [q, ...(state.searchHist||[]).filter(h=>h.toLowerCase()!==k)].slice(0, HIST_MAX);
  return save("searchHist");
}
// Suggestions come from three places (up to 5 total):
//   ↺ searches made from this bar · ↺ searches you've done anywhere in the browser · 🔍 Google's suggestions for what you're typing
function lockinMatches(q){
  const all = state.searchHist || [], t = q.trim().toLowerCase();
  if(!t) return all.slice(0, HIST_SHOW);
  const hits = all.filter(h=>{ const l = h.toLowerCase(); return l.includes(t) && l!==t; });
  return [...hits.filter(h=>h.toLowerCase().startsWith(t)), ...hits.filter(h=>!h.toLowerCase().startsWith(t))];
}
const SEARCH_HOSTS = /(^|\.)(google\.[a-z.]+|bing\.com|duckduckgo\.com|search\.yahoo\.com|ecosia\.org|search\.brave\.com)$/i;
function browserSearches(q){
  return new Promise(res=>{
    if(!(hasChrome && chrome.history && chrome.history.search)) return res([]);
    // ask for recent pages and match the search words ourselves (the browser's own text search misses encoded search links)
    chrome.history.search({text:"", startTime:Date.now()-365*864e5, maxResults:5000}, items=>{
      const seen = new Set(), out = [];
      for(const it of (items||[]).sort((x,y)=>(y.lastVisitTime||0)-(x.lastVisitTime||0))){
        try{
          const u = new URL(it.url); if(!SEARCH_HOSTS.test(u.hostname)) continue;
          const term = (u.searchParams.get("q") || u.searchParams.get("p") || "").trim();
          const k = term.toLowerCase(), t = q.trim().toLowerCase();
          if(!term || seen.has(k) || (t && !k.includes(t))) continue;
          seen.add(k); out.push(term);
        }catch(e){}
      }
      res(out);
    });
  });
}
// ===== Inline completion (like Google/Chrome): finish what you're typing, with the added part highlighted =====
// Sites get their logo. Completions come from sites you visit most, well-known sites, your past searches, then Google.
const SITES = [
  ["google.com",["google"]], ["youtube.com",["youtube","yt"]], ["mail.google.com",["gmail"]],
  ["drive.google.com",["drive","google drive"]], ["docs.google.com",["docs","google docs"]],
  ["classroom.google.com",["classroom","google classroom"]], ["calendar.google.com",["google calendar"]],
  ["github.com",["github"]], ["chatgpt.com",["chatgpt"]], ["claude.ai",["claude"]], ["reddit.com",["reddit"]],
  ["wikipedia.org",["wikipedia","wiki"]], ["amazon.com",["amazon"]], ["netflix.com",["netflix"]], ["spotify.com",["spotify"]],
  ["instagram.com",["instagram","insta"]], ["x.com",["twitter"]], ["discord.com",["discord"]], ["canva.com",["canva"]],
  ["quizlet.com",["quizlet"]], ["khanacademy.org",["khan academy","khan"]], ["desmos.com",["desmos"]], ["onshape.com",["onshape"]],
  ["notion.so",["notion"]], ["outlook.com",["outlook"]], ["apple.com",["apple"]], ["pinterest.com",["pinterest"]],
  ["twitch.tv",["twitch"]], ["linkedin.com",["linkedin"]], ["espn.com",["espn"]], ["collegeboard.org",["college board","collegeboard"]],
  ["apclassroom.collegeboard.org",["ap classroom"]], ["gemini.google.com",["gemini"]], ["maps.google.com",["google maps","maps"]],
  ["translate.google.com",["google translate","translate"]], ["slides.google.com",["slides","google slides"]], ["sheets.google.com",["sheets","google sheets"]],
];
const logoUrl = (host)=> "https://www.google.com/s2/favicons?sz=64&domain=" + encodeURIComponent(host);
const bareHost = (h)=> h.replace(/^www\./, "");
// the site a search is about ("google docs" → docs.google.com), or null
function siteFor(text){
  const t = text.trim().toLowerCase(); if(!t) return null;
  if(/^[^\s]+\.[a-z]{2,}(\/\S*)?$/i.test(t)){ try{ return bareHost(new URL("https://"+t.replace(/^https?:\/\//,"")).hostname); }catch(e){ return null; } }
  let best = null;
  for(const [host, names] of SITES) for(const n of names){
    if((t===n || t.startsWith(n+" ")) && (!best || n.length > best.n.length)) best = {host, n};
  }
  return best && best.host;
}
// what you visit, counted once from your history (only when you start typing)
let visitHosts = null;
function loadVisitHosts(){
  if(visitHosts || !(hasChrome && chrome.history && chrome.history.search)) return;
  visitHosts = [];
  chrome.history.search({text:"", startTime:Date.now()-90*864e5, maxResults:5000}, items=>{
    const n = new Map();
    for(const it of items||[]){ try{ const u = new URL(it.url); if(!/^https?:$/.test(u.protocol) || SEARCH_HOSTS.test(u.hostname) && u.pathname.startsWith("/search")) continue;
      const h = bareHost(u.hostname); n.set(h, (n.get(h)||0) + (it.visitCount||1)); }catch(e){} }
    visitHosts = [...n.entries()].filter(([,c])=>c >= 3).sort((x,y)=>y[1]-x[1]).map(([h])=>h);
  });
}
let typed = "", lastInputType = "", googleLast = [];
// the best way to finish what's typed: {text, host?}
function bestCompletion(t, extra=[]){
  const l = t.toLowerCase(); if(!l.trim()) return null;
  if(!/\s/.test(l)){
    const h = (visitHosts||[]).find(h=>h.startsWith(l)) || SITES.map(s=>s[0]).find(h=>h.startsWith(l));
    if(h && h!==l) return {text:h, host:h};
  }
  for(const [host, names] of SITES) for(const n of names) if(n.startsWith(l) && n!==l) return {text:n, host};
  const words = [...(state.searchHist||[]), ...extra];
  const w = words.find(s=>s.toLowerCase().startsWith(l) && s.length > l.length);
  return w ? {text:w, host:siteFor(w)} : null;
}
// Logos are shown in one color that matches your text (white in dark mode, black in light mode). Each logo is
// turned into a one-color shape once: icons on a solid tile (like YouTube's) become the tile with the symbol cut out.
const monoLogos = new Map();
let logoStore = null;
function monoLogo(host){
  if(monoLogos.has(host)) return monoLogos.get(host);
  if(!logoStore){ try{ logoStore = JSON.parse(localStorage.getItem("lockin-logos")||"{}"); }catch(e){ logoStore = {}; } }
  if(logoStore[host]){ const p = Promise.resolve(logoStore[host]); monoLogos.set(host, p); return p; }
  const p = new Promise(res=>{
    const img = new Image(); img.crossOrigin = "anonymous";
    img.onload = ()=>{ try{
      const S = 32, c = document.createElement("canvas"); c.width = c.height = S;
      const x = c.getContext("2d"); x.drawImage(img, 0, 0, S, S);
      const d = x.getImageData(0, 0, S, S), px = d.data;
      let solid = 0; for(let i=3; i<px.length; i+=4) if(px[i] > 200) solid++;
      let bg = null;
      if(solid > S*S*.6){                                   // a tile: find its color along a ring just inside the edge
        let n = 0, rr = 0, gg = 0, bb = 0;
        for(let k=4; k<S-4; k++) for(const [u,v] of [[k,4],[k,S-5],[4,k],[S-5,k]]){ const i = (v*S+u)*4; if(px[i+3] > 200){ rr += px[i]; gg += px[i+1]; bb += px[i+2]; n++; } }
        if(n) bg = [rr/n, gg/n, bb/n];
      }
      let ink = 0;
      for(let i=0; i<px.length; i+=4){
        let k = 1;
        if(bg){ const dist = Math.hypot(px[i]-bg[0], px[i+1]-bg[1], px[i+2]-bg[2]) / 441; k = 1 - Math.min(1, Math.max(0, (dist-.12)/.3)); }   // solid tile, symbol cut out
        const a = px[i+3] * k; px[i] = px[i+1] = px[i+2] = 255; px[i+3] = a; ink += a;
      }
      if(ink < 255*S*S*.03) return res(null);               // nothing left to show
      x.putImageData(d, 0, 0);
      const url = c.toDataURL("image/png");
      try{ const keys = Object.keys(logoStore); if(keys.length > 80) delete logoStore[keys[0]]; logoStore[host] = url; localStorage.setItem("lockin-logos", JSON.stringify(logoStore)); }catch(e){}
      res(url);
    }catch(e){ res(null); } };
    img.onerror = ()=>res(null);
    img.src = logoUrl(host);
  });
  monoLogos.set(host, p); return p;
}
// fill every logo spot for a site (the search bar and the list)
function paintLogo(el, host){
  el.dataset.host = host;
  el.style.backgroundImage = `url("${logoUrl(host)}")`; el.classList.add("sil"); el.classList.remove("mono");   // until the cut-out is ready
  monoLogo(host).then(url=>{ if(!url || el.dataset.host!==host) return;
    el.style.backgroundImage = ""; el.style.setProperty("--m", `url("${url}")`); el.classList.remove("sil"); el.classList.add("mono"); });
}
function refreshLogos(){ document.querySelectorAll(".fav[data-host], #searchLogo.on").forEach(el=>{ if(el.dataset.host) paintLogo(el, el.dataset.host); }); }
function setSearchLogo(host){
  const el = $("searchLogo"); if(!el) return;
  if(!host){ el.classList.remove("on"); return; }
  if(el.dataset.host!==host) paintLogo(el, host);
  el.classList.add("on");
}
// put the rest of the word in the box, selected, so typing replaces it and Backspace drops it
function inlineComplete(extra=[]){
  const s = $("search");
  if(document.activeElement!==s || /^delete/.test(lastInputType)){ setSearchLogo(null); return; }
  if(s.selectionStart!==s.value.length || s.value!==typed){ return; }
  const c = bestCompletion(typed, extra);
  if(!c){ setSearchLogo(siteFor(typed)); return; }
  s.value = typed + c.text.slice(typed.length);
  s.setSelectionRange(typed.length, s.value.length, "forward");
  setSearchLogo(c.host);
}
const hasCompletion = ()=>{ const s = $("search"); return s.selectionStart < s.selectionEnd && s.selectionEnd===s.value.length && s.value.length > typed.length; };
function acceptCompletion(){ const s = $("search"); s.setSelectionRange(s.value.length, s.value.length); typed = s.value; setSearchLogo(siteFor(typed)); showSuggestions(typed); }

let suggestCtl = null;
async function googleSuggest(q){
  if(!q.trim() || state.googleSuggest === false) return [];
  try{
    if(suggestCtl) suggestCtl.abort(); suggestCtl = new AbortController();
    const r = await fetch("https://suggestqueries.google.com/complete/search?client=firefox&q="+encodeURIComponent(q), {signal:suggestCtl.signal});
    const j = await r.json(); return Array.isArray(j[1]) ? j[1] : [];
  }catch(e){ return []; }
}
let histReq = 0;
async function showSuggestions(q, {google=true}={}){
  const id = ++histReq, t = q.trim().toLowerCase();
  const fits = (s)=>{ const l = s.toLowerCase(); return !t || (l.includes(t) && l!==t); };
  const past = [];
  const add = (s, kind)=>{ if(past.length < HIST_SHOW && !past.some(p=>p.text.toLowerCase()===s.toLowerCase())) past.push({text:s, kind}); };
  lockinMatches(q).forEach(s=>add(s,"past"));
  renderHist(past.slice(0, HIST_SHOW));                                    // show what we have right away
  (await browserSearches(q)).filter(fits).slice(0, 8).forEach(s=>add(s,"past"));
  if(id !== histReq) return;
  const keepPast = google && t ? Math.min(past.length, 3) : past.length;   // leave room for fresh suggestions
  let list = past.slice(0, keepPast);
  if(google && t){
    const g = await googleSuggest(q); if(id !== histReq) return;
    googleLast = g; if(q===typed && !hasCompletion()) inlineComplete(g);
    for(const s of g){ if(list.length >= HIST_SHOW) break; if(s.toLowerCase()!==t && !list.some(p=>p.text.toLowerCase()===s.toLowerCase())) list.push({text:s, kind:"suggest"}); }
  }
  for(const p of past){ if(list.length >= HIST_SHOW) break; if(!list.includes(p)) list.push(p); }
  // a site you probably mean goes first, with its logo
  const c = t && bestCompletion(q.trim());
  const site = (c && c.host && c.text===c.host) ? c.host : (t && /^[^\s]+\.[a-z]{2,}/i.test(t) ? siteFor(t) : null);
  if(site && !list.some(x=>x.text.toLowerCase()===site)) list = [{text:site, kind:"site"}, ...list].slice(0, HIST_SHOW);
  renderHist(list);
}
function renderHist(list){
  list = list.map(x=> typeof x==="string" ? {text:x, kind:"past"} : x);
  histItems = list.map(x=>x.text); histSel = -1;
  const box = $("searchHist"), q = typed.trim();
  if(!list.length){ closeHist(); return; }
  const mark = (h)=>{ if(!q) return esc(h); const i = h.toLowerCase().indexOf(q.toLowerCase());
    return i<0 ? esc(h) : esc(h.slice(0,i)) + "<b>"+esc(h.slice(i,i+q.length))+"</b>" + esc(h.slice(i+q.length)); };
  const icon = (x)=>{ const h = x.kind==="site" ? x.text : siteFor(x.text);
    return h ? `<span class="fav" data-host="${esc(h)}"></span>` : (x.kind==="suggest" ? "⌕" : "↺"); };
  box.innerHTML = list.map((x,i)=>`<li role="option" data-i="${i}" class="${x.kind}"><span class="ic">${icon(x)}</span><span class="t">${mark(x.text)}</span>${x.kind==="past" && (state.searchHist||[]).includes(x.text) ? `<button class="x" tabindex="-1" title="Remove from history">✕</button>` : ""}</li>`).join("");
  box.querySelectorAll(".fav[data-host]").forEach(el=>paintLogo(el, el.dataset.host));
  box.classList.remove("hidden"); $("search").setAttribute("aria-expanded","true");
}
function closeHist(){ $("searchHist").classList.add("hidden"); $("search").setAttribute("aria-expanded","false"); histSel = -1; }
function moveHist(d){
  if(!histItems.length) return;
  const n = histItems.length + 1;                                          // slots: each item + "what you typed"
  histSel = ((histSel + 1 + d) % n + n) % n - 1;                           // -1 = back to what you typed
  [...$("searchHist").children].forEach((li,i)=>li.classList.toggle("sel", i===histSel));
}
async function runSearch(q){
  q = q.trim(); if(!q) return;
  closeHist();
  await rememberSearch(q);
  const named = SITES.find(([, names])=>names.includes(q.toLowerCase()));          // "gmail" → mail.google.com
  if(named){ location.href = "https://" + named[0]; return; }
  const looksUrl = /^https?:\/\//i.test(q) || /^[^\s]+\.[a-z]{2,}(\/\S*)?$/i.test(q) || /^localhost(:\d+)?/.test(q);
  if(looksUrl){ location.href = /^https?:\/\//i.test(q) ? q : "https://"+q; return; }
  try{
    if(hasChrome && chrome.search && chrome.search.query){ chrome.search.query({text:q, disposition:"CURRENT_TAB"}); return; }
    if(typeof browser!=="undefined" && browser.search && browser.search.search){ browser.search.search({query:q}); return; }
  }catch(e){}
  location.href = "https://www.google.com/search?q="+encodeURIComponent(q);
}
$("searchForm").addEventListener("submit", e=>{
  e.preventDefault();
  runSearch(histSel >= 0 ? histItems[histSel] : $("search").value);
});
let suggestTimer = null;
$("search").addEventListener("input", e=>{
  loadVisitHosts();
  typed = $("search").value; lastInputType = e.inputType || "";
  if(!typed.trim()){ histReq++; closeHist(); setSearchLogo(null); return; }
  inlineComplete(googleLast.filter(g=>g.toLowerCase().startsWith(typed.toLowerCase())));
  clearTimeout(suggestTimer); suggestTimer = setTimeout(()=>showSuggestions(typed), 90);
});
$("search").addEventListener("keydown", e=>{
  const open = !$("searchHist").classList.contains("hidden");
  // Tab, → or End keeps the finished word; Esc drops it first
  if((e.key==="Tab" || e.key==="ArrowRight" || e.key==="End") && histSel < 0 && hasCompletion()){ e.preventDefault(); acceptCompletion(); return; }
  if(e.key==="Escape" && hasCompletion()){ e.preventDefault(); e.stopPropagation(); $("search").value = typed; setSearchLogo(siteFor(typed)); return; }
  if(e.key==="ArrowDown"){ e.preventDefault(); if(!open) showSuggestions($("search").value, {google:false}); else moveHist(1); }
  else if(e.key==="ArrowUp" && open){ e.preventDefault(); moveHist(-1); }
  else if(e.key==="Escape" && open){ e.preventDefault(); e.stopPropagation(); closeHist(); }
  else if((e.key==="Tab" || e.key==="ArrowRight") && open && histSel >= 0){ e.preventDefault(); $("search").value = histItems[histSel]; showSuggestions(histItems[histSel]); }
});
$("searchHist").addEventListener("mousedown", async e=>{
  e.preventDefault();                                     // keep the cursor in the search bar
  const li = e.target.closest("li[data-i]"); if(!li) return;
  const h = histItems[+li.dataset.i];
  if(e.target.closest(".x")){
    state.searchHist = state.searchHist.filter(x=>x!==h); await save("searchHist");
    showSuggestions($("search").value); return;
  }
  runSearch(h);
});
$("search").addEventListener("blur", ()=> setTimeout(closeHist, 120));
$("search").addEventListener("focus", loadVisitHosts, {once:true});
$("search").addEventListener("mousedown", ()=>{                       // click into an empty bar → your recent searches
  if(!$("search").value.trim() && $("searchHist").classList.contains("hidden")) setTimeout(()=>showSuggestions("", {google:false}), 0);
});
function focusSearch(){ if(!document.querySelector(".overlay:not(.hidden)")){ window.focus(); $("search").focus({preventScroll:true}); } }
// start typing anywhere → goes into the search bar
document.addEventListener("keydown", e=>{
  if(e.target.closest && e.target.closest("input,textarea,select,[contenteditable]")) return;
  if(document.querySelector(".overlay:not(.hidden)")) return;
  if(e.key.length===1 && !e.metaKey && !e.ctrlKey && !e.altKey) $("search").focus();
});
window.addEventListener("focus", ()=>{ if(window.scrollY < 30) focusSearch(); });
// Paste anywhere (even before clicking) → goes into the search bar
document.addEventListener("paste", e=>{
  if(e.target.closest && e.target.closest("input,textarea,select,[contenteditable]")) return;
  if(document.querySelector(".overlay:not(.hidden)")) return;
  const text = (e.clipboardData || window.clipboardData).getData("text");
  if(!text) return;
  e.preventDefault();
  const s = $("search"); s.focus(); s.value += text; typed = s.value; setSearchLogo(siteFor(typed));
});

// ===== Self-update: when newer files are copied into this folder, reload the extension automatically =====
async function checkForUpdate(){
  if(!hasChrome || !chrome.runtime || !chrome.runtime.getManifest) return;
  try{
    const disk = await (await fetch(chrome.runtime.getURL("manifest.json"), {cache:"no-store"})).json();
    if(disk.version && disk.version !== chrome.runtime.getManifest().version){
      await store.set("reopenAfterUpdate", true);
      chrome.runtime.reload();
    }
  }catch(e){}
}

// ===== Notes: separate entries, newest first =====
function migrateNotes(){
  if(!Array.isArray(state.noteList)) state.noteList = [];
  if(state.notes && !state.noteList.length){                          // old single box → one note per line
    const now = Date.now();
    state.noteList = state.notes.split(/\n+/).map(s=>s.trim()).filter(Boolean)
      .map((text,i)=>({id:Math.random().toString(36).slice(2), text, at: now - i}));
    state.notes = ""; save("noteList"); save("notes");
  }
}
const noteWhen = (ts)=>{
  const d = new Date(ts), today = logical().date, k = ymd(d);
  const day = k===ymd(today) ? "Today" : k===ymd(new Date(today.getTime()-864e5)) ? "Yesterday" : d.toLocaleDateString(undefined,{month:"short", day:"numeric"});
  return `${day}, ${d.toLocaleTimeString([], {hour:"numeric", minute:"2-digit"})}`;
};
function renderNotes(){
  migrateNotes();
  const list = $("noteList"), ae = document.activeElement;
  if(ae && ae.classList && ae.classList.contains("nt")) return;       // you're typing in a note — don't redraw under your cursor
  const notes = state.noteList;
  $("notesCount").textContent = notes.length ? `${notes.length}` : "";
  list.innerHTML = notes.length ? notes.map(n=>`<li class="note" data-id="${n.id}">
      <div class="nt" contenteditable="plaintext-only" spellcheck="true">${esc(n.text)}</div>
      <div class="meta">${noteWhen(n.edited || n.at)}${n.edited ? " · edited" : ""}</div>
      <button class="x" title="Delete note">✕</button></li>`).join("")
    : hint(`No notes yet. Jot down anything you don't want to forget.`, "note-empty");
}
function fitNoteInput(){ const t = $("noteInput"); t.style.height = "auto"; t.style.height = Math.min(180, t.scrollHeight + 2) + "px"; }
async function addNote(){
  const text = $("noteInput").value.trim(); if(!text) return;
  state.noteList = [{id:Math.random().toString(36).slice(2), text, at:Date.now()}, ...(state.noteList||[])];
  $("noteInput").value = ""; fitNoteInput();
  await save("noteList"); renderNotes();
}
$("noteForm").addEventListener("submit", e=>{ e.preventDefault(); addNote(); });
$("noteInput").addEventListener("input", fitNoteInput);
// Lists: Enter (or ⌘/Ctrl+Enter) starts a new "• " line below. Enter on an empty bullet ends the list.
const BUL = "• ";
// returns "end" when the cursor sits on an empty last bullet (and removes it), else inserts a new bullet line
function listEnter(t){
  const v = t.value, pos = t.selectionStart, ls = v.lastIndexOf("\n", pos-1) + 1;
  const line = v.slice(ls, pos);
  if(/^\s*•\s*$/.test(line) && !v.slice(pos).trim()){
    t.value = v.slice(0, ls).replace(/\n$/, ""); t.selectionStart = t.selectionEnd = t.value.length; return "end";
  }
  t.setRangeText("\n" + BUL, pos, t.selectionEnd, "end");
  t.dispatchEvent(new Event("input", {bubbles:true}));
  return "more";
}
$("noteInput").addEventListener("keydown", e=>{
  if(e.key!=="Enter" || e.isComposing) return;
  e.preventDefault();
  if(listEnter($("noteInput"))==="end") addNote(); else fitNoteInput();
});
// same in a saved note you're editing: Enter adds a bullet line
$("noteList").addEventListener("keydown", e=>{
  if(e.key!=="Enter" || e.isComposing || !e.target.classList.contains("nt")) return;
  e.preventDefault(); document.execCommand("insertText", false, "\n" + BUL);
});
// edit in place: saves as you type; empty a note and click away to delete it
let noteSaveTimer = null;
$("noteList").addEventListener("focusin", e=>{ const li = e.target.closest(".note"); if(li) li.classList.add("editing"); });
$("noteList").addEventListener("input", e=>{
  const li = e.target.closest(".note"); if(!li) return;
  const n = state.noteList.find(x=>x.id===li.dataset.id); if(!n) return;
  n.text = e.target.innerText.replace(/\n$/,""); n.edited = Date.now();
  clearTimeout(noteSaveTimer); noteSaveTimer = setTimeout(()=>save("noteList"), 350);
});
$("noteList").addEventListener("focusout", async e=>{
  const li = e.target.closest(".note"); if(!li) return;
  li.classList.remove("editing");
  const n = state.noteList.find(x=>x.id===li.dataset.id);
  if(n && !n.text.trim()) state.noteList = state.noteList.filter(x=>x!==n);
  clearTimeout(noteSaveTimer); await save("noteList");
  setTimeout(renderNotes, 0);
});
$("noteList").addEventListener("click", async e=>{
  if(!e.target.closest(".x")) return;
  const li = e.target.closest(".note"); const idx = state.noteList.findIndex(x=>x.id===li.dataset.id); if(idx<0) return;
  const [gone] = state.noteList.splice(idx,1);
  li.classList.add("leaving"); await save("noteList");
  setTimeout(renderNotes, 250);
  toast("Note deleted", esc(gone.text.length>60 ? gone.text.slice(0,60)+"…" : gone.text), async ()=>{
    state.noteList.splice(Math.min(idx, state.noteList.length), 0, gone); await save("noteList"); renderNotes();
  });
});

// ===== Backup: so a lost or reinstalled Lock In doesn't mean rebuilding your schedule =====
// 1) once a day (only if something changed) a copy goes quietly to your Google account, through your Google sync
//    script. Nothing is downloaded. Restore it from Settings → Sync → Backup.
// 2) a quiet copy of your weekly schedule in the browser's sync storage, restored by itself if Lock In starts with none
// 3) "Download a backup file" in Settings, only when you click it
const BACKUP_SKIP = new Set(["wall","calCache","calFetchedAt","calError","todoCache","todoAt","todoError","gtasks","gtasksAt","gtasksError","doneQueue","doneCatchUp","moveQueue","searchHist"]);
function backupData(){
  const data = {}; for(const k of Object.keys(state)) if(!BACKUP_SKIP.has(k)) data[k] = state[k];
  let v = ""; try{ v = chrome.runtime.getManifest().version; }catch(e){}
  return {app:"Lock In", version:v, savedAt:new Date().toISOString(), data};
}
function hashStr(str){ let h = 5381; for(let i=0;i<str.length;i++) h = (h*33 ^ str.charCodeAt(i)) >>> 0; return h.toString(36); }
const fmtWhen = t=>new Date(t).toLocaleString(undefined,{weekday:"short",month:"short",day:"numeric",hour:"numeric",minute:"2-digit"});
function downloadBackup(){
  const url = URL.createObjectURL(new Blob([JSON.stringify(backupData(), null, 1)], {type:"application/json"}));
  const a = document.createElement("a"); a.href = url; a.download = `lockin-backup-${logical().dk}.json`; a.click();
  setTimeout(()=>URL.revokeObjectURL(url), 60e3);
}
// send the backup to your Google sync script (POST, since it's too big for a link)
async function cloudSave(){
  if(!state.tasksUrl) return {ok:false, error:"no-google"};
  const b = backupData(), body = JSON.stringify({action:"saveBackup", data: JSON.stringify(b)});
  const r = await fetch(state.tasksUrl, {method:"POST", body, headers:{"Content-Type":"text/plain;charset=utf-8"}, redirect:"follow", cache:"no-store"});
  let j = null; try{ j = JSON.parse(await r.text()); }catch(e){}
  if(j && j.ok){
    try{ localStorage.removeItem("lockin-cloud-hold"); localStorage.setItem("lockin-cloud-at", j.savedAt || Date.now()); localStorage.setItem("lockin-cloud-hash", hashStr(JSON.stringify(b.data))); localStorage.removeItem("lockin-cloud-old"); }catch(e){}
    return {ok:true};
  }
  // an older script doesn't know about backups yet
  try{ localStorage.setItem("lockin-cloud-old", "1"); }catch(e){}
  return {ok:false, error:(j && j.error) || "old-script"};
}
// is there anything of yours to keep? (a brand-new Lock In has nothing — never back that up over a real backup)
function hasUserData(){
  return Object.keys(state.templates||{}).length || (state.tasks||[]).length || (state.skills||[]).length
      || (state.noteList||[]).length || (state.dueItems||[]).length || (state.reminders||[]).length;
}
// once a day at most, and only if something changed
async function autoBackup(){
  if(state.autoBackup===false || !state.tasksUrl) return;
  let at = 0, last = "", hold = 0;
  try{ at = +localStorage.getItem("lockin-cloud-at") || 0; last = localStorage.getItem("lockin-cloud-hash") || ""; hold = +localStorage.getItem("lockin-cloud-hold") || 0; }catch(e){}
  // first run on this install: if Google already has a backup, offer it instead of overwriting it
  if(!at && !hold){
    try{
      const r = await gtasksCall({action:"getBackup"});
      if(r && r.ok && r.data){
        try{ localStorage.setItem("lockin-cloud-hold", Date.now()); }catch(e){}
        toast("Found your backup", `Lock In has a backup in Google from ${fmtWhen(r.savedAt)}.`, ()=>applyBackup(JSON.parse(r.data)), "Restore");
        return;
      }
    }catch(e){ return; }
  }
  if(hold && Date.now() - hold < 3*864e5) return;                  // waiting on you to restore (asks again for 3 days)
  if(!hasUserData()) return;
  if(Date.now() - at < 20*3600e3) return;
  if(hashStr(JSON.stringify(backupData().data)) === last) return;
  try{ await cloudSave(); }catch(e){}
  showBackupStatus();
}
async function applyBackup(b){
  if(!b || b.app!=="Lock In" || !b.data) return toast("That backup didn't work", "Try another one.");
  const when = b.savedAt ? fmtWhen(b.savedAt) : "an earlier backup";
  if(!confirm(`Restore your Lock In from ${when}?\n\nThis replaces your current schedule, tasks, skills, notes and settings with the ones in the backup.`)) return;
  const data = {}; for(const k of Object.keys(b.data)) if(k in state && !BACKUP_SKIP.has(k)) data[k] = b.data[k];
  await new Promise(res=>chrome.storage.local.set(data, res));
  location.reload();
}
async function restoreBackup(file){
  let b; try{ b = JSON.parse(await file.text()); }catch(e){ return toast("That file didn't work", "Pick a lockin-backup .json file."); }
  applyBackup(b);
}
async function restoreFromGoogle(){
  if(!state.tasksUrl) return toast("Connect Google sync first", "Settings → Sync → Google sync.");
  try{
    const r = await gtasksCall({action:"getBackup"});
    if(Array.isArray(r.tasks)) return toast("Update your Google script first", "Settings → Sync → Google sync → Copy script, paste it at script.google.com, then Deploy → Manage deployments → ✎ → New version.");
    if(!r.ok || !r.data) return toast("No backup in Google yet", "Lock In saves one once a day, or click Back up now.");
    applyBackup(JSON.parse(r.data));
  }catch(e){ toast("Couldn't reach Google", "Check your internet and try again."); }
}
// the weekly schedule (and classes) also lives in sync storage, which is small but survives more
async function backupSchedToSync(){
  try{
    if(!chrome.storage.sync) return;
    const sched = {templates:state.templates, classes:state.classes, homeBase:state.homeBase, homeDays:state.homeDays, homeOn:state.homeOn, savedAt:Date.now()};
    if(!Object.keys(state.templates||{}).length) return;          // nothing of yours to keep yet
    await chrome.storage.sync.set({schedBackup: sched});
  }catch(e){}
}
async function restoreSchedFromSync(){
  try{
    if(!chrome.storage.sync || Object.keys(state.templates||{}).length) return false;
    const {schedBackup:b} = await chrome.storage.sync.get("schedBackup");
    if(!b || !b.templates || !Object.keys(b.templates).length) return false;
    state.templates = b.templates; await save("templates");
    if(b.classes && !state.classes){ state.classes = b.classes; await save("classes"); applyClasses(); }
    for(const k of ["homeBase","homeDays","homeOn"]) if(b[k]!=null){ state[k] = b[k]; await save(k); }
    renderAll(); toast("Schedule restored", "Lock In found your saved schedule and put it back.");
    return true;
  }catch(e){ return false; }
}
function showBackupStatus(){
  const el = $("backupStatus"); if(!el) return;
  let at = 0, old = false; try{ at = +localStorage.getItem("lockin-cloud-at") || 0; old = !!localStorage.getItem("lockin-cloud-old"); }catch(e){}
  el.textContent = !state.tasksUrl ? "Connect Google sync (above) to keep a backup in your Google account."
    : old ? "Update your Google script to turn on Google backups (Google sync → Copy script → New version)."
    : at ? `Last saved to Google: ${fmtWhen(at)}` : "Not saved to Google yet.";
  document.querySelectorAll("#autoBackupSeg [data-ab]").forEach(b=>b.classList.toggle("on", (b.dataset.ab==="on") === (state.autoBackup!==false)));
}
$("backupNow").onclick = async ()=>{
  $("backupNow").disabled = true;
  let r; try{ r = await cloudSave(); }catch(e){ r = {ok:false, error:"offline"}; }
  $("backupNow").disabled = false; showBackupStatus();
  toast(r.ok ? "Backed up to Google" : "Couldn't back up to Google",
    r.ok ? "Restore it anytime from here." : r.error==="no-google" ? "Connect Google sync first, or download a backup file." : r.error==="old-script" ? "Update your Google script first (Google sync → Copy script → New version)." : "Check your internet and try again.");
};
$("restoreGoogle").onclick = restoreFromGoogle;
$("backupFile").onclick = downloadBackup;
$("restorePick").onclick = ()=>$("restoreFile").click();
$("restoreFile").addEventListener("change", e=>{ const f = e.target.files[0]; e.target.value = ""; if(f) restoreBackup(f); });
$("autoBackupSeg").addEventListener("click", async e=>{ const b = e.target.closest("[data-ab]"); if(!b) return; state.autoBackup = b.dataset.ab==="on"; await save("autoBackup"); showBackupStatus(); });

// ===== Esc closes things =====
document.addEventListener("keydown", e=>{
  if(e.key!=="Escape") return;
  document.querySelectorAll(".overlay").forEach(o=>{ if(o.id!=="lockOverlay" && o.id!=="setup") o.classList.add("hidden"); });
  if(!$("lockOverlay").classList.contains("hidden")) closeLock();
});

// ===== Only clock + search at first. The rest fades in as you scroll down (fully by the space animation) — and then stays =====
let revealed = false;
function reveal(){
  if(revealed) return; revealed = true;
  if(!state.hintsSeen){ state.hintsSeen = true; save("hintsSeen"); }
  const c = $("content"); c.classList.add("shown"); c.style.opacity = 1; c.style.pointerEvents = "auto";
  document.querySelector(".scroll-hint").style.opacity = 0;
  document.body.classList.remove("idle");
}
// The fade finishes once the top of the black hole / neutron star card scrolls into view (not at the very bottom),
// and you can click and edit things well before that.
function revealAt(){
  const max = document.documentElement.scrollHeight - window.innerHeight;
  const oc = $("orbitCard");
  if(oc && oc.offsetParent){
    const top = oc.getBoundingClientRect().top + window.scrollY;
    return Math.max(40, Math.min(max, top - window.innerHeight * 0.9));
  }
  return max * 0.6;
}
function onScroll(){
  if(revealed) return;
  const end = revealAt();
  const p = end > 0 ? window.scrollY / end : 1;
  if(p >= 0.98){ reveal(); return; }
  const o = Math.max(0, Math.min(1, (p - 0.04) / 0.94));
  const c = $("content"); c.style.opacity = (o*o*(3-2*o)).toFixed(3);   // smooth ease
  c.style.pointerEvents = o > 0.3 ? "auto" : "none";
  document.querySelector(".scroll-hint").style.opacity = Math.max(0, 1 - p*4);
}
window.addEventListener("scroll", onScroll, {passive:true});
// if the page can't scroll any further (big screen / zoomed out), a scroll down still reveals it
window.addEventListener("wheel", e=>{ if(e.deltaY > 0 && window.innerHeight + window.scrollY >= document.documentElement.scrollHeight - 6) reveal(); }, {passive:true});
function dim(){}

// ===== settings =====
// ===== Background: Art / Blank =====
let wallShown = "";
function applyBg(){
  const blank = state.bg==="blank", custom = state.bg==="custom" && !!state.wall;
  document.body.classList.toggle("no-art", blank); document.documentElement.classList.remove("no-art-early");
  document.body.classList.toggle("has-wall", custom);
  const w = $("wall"), wi = $("wallImg");
  if(custom && wallShown!==state.wall){ wi.style.backgroundImage = `url("${state.wall}")`; wallShown = state.wall; }
  if(!custom){ wi.style.backgroundImage = ""; wallShown = ""; }
  w.style.setProperty("--wall-dim", (state.wallDim??35)/100);
  // Black & white: true grayscale by brightness, with a touch more contrast so shapes stay clear
  wi.style.filter = state.wallBw ? "grayscale(1) contrast(1.12)" : ""; wi.style.transform = "";
  try{
    localStorage.setItem("lockin-bg", state.bg);
    if(custom){ if(localStorage.getItem("lockin-wall")!==state.wall) localStorage.setItem("lockin-wall", state.wall); }
    else localStorage.removeItem("lockin-wall");
  }catch(e){ try{ localStorage.removeItem("lockin-wall"); }catch(_){} }       // too big to cache — it still loads, just a moment later
  document.querySelectorAll("#bgSeg [data-bg]").forEach(b=>b.classList.toggle("on", b.dataset.bg===state.bg));
  try{ $("verLabel").textContent = "Lock In v" + chrome.runtime.getManifest().version; }catch(e){}
  const hasArt = document.querySelectorAll(".art img").length > 0;
  $("bgNote").textContent = state.bg==="art" && !hasArt ? "No art images added yet — see art/README.md"
                          : state.bg==="custom" && !state.wall ? "Make one with Claude or choose a picture below" : "";
  $("wallOpts").style.display = state.bg==="custom" ? "" : "none";
  $("wallThumb").src = state.wall || "";
  $("wallRemove").style.display = state.wall ? "" : "none";
  $("wallDim").value = state.wallDim??35; $("wallDimV").textContent = (state.wallDim??35)+"%";
  document.querySelectorAll("#bwSeg [data-bw]").forEach(b=>b.classList.toggle("on", (b.dataset.bw==="on") === !!state.wallBw));
}
async function setBg(v){
  state.bg = v; await save("bg"); applyBg();
  // No picture yet: open the guide with the "make your own background" prompt
  if(v==="custom" && !state.wall) window.open("https://luxry-xy.github.io/Lock-In/guide.html#background", "_blank", "noopener");
}
$("bgSeg").addEventListener("click", e=>{ const b = e.target.closest("[data-bg]"); if(b) setBg(b.dataset.bg); });
// Your own picture: shrunk to screen size and kept only in this browser
function loadWallpaper(file){
  return new Promise((res, rej)=>{
    if(!file || !/^image\//.test(file.type)) return rej(new Error("That isn't an image."));
    const url = URL.createObjectURL(file), img = new Image();
    img.onload = ()=>{
      const iw = img.naturalWidth || 2560, ih = img.naturalHeight || 1440, max = 2560, k = Math.min(1, max/Math.max(iw, ih));
      img.width = iw; img.height = ih;
      const c = document.createElement("canvas"); c.width = Math.round(img.width*k); c.height = Math.round(img.height*k);
      c.getContext("2d").drawImage(img, 0, 0, c.width, c.height); URL.revokeObjectURL(url);
      let q = 0.86, out = c.toDataURL("image/jpeg", q);
      while(out.length > 3.5e6 && q > 0.4){ q -= 0.12; out = c.toDataURL("image/jpeg", q); }
      res(out);
    };
    img.onerror = ()=>{ URL.revokeObjectURL(url); rej(new Error("Couldn't open that picture.")); };
    img.src = url;
  });
}
$("wallPick").onclick = ()=>$("wallFile").click();
$("wallFile").onchange = async e=>{
  const f = e.target.files[0]; e.target.value = "";
  if(!f) return;
  try{ state.wall = await loadWallpaper(f); state.bg = "custom"; await save("wall"); await save("bg"); applyBg(); if(tourOpen()) renderTour(); }
  catch(err){ $("bgNote").textContent = err.message; }
};
$("wallRemove").onclick = async ()=>{ state.wall = ""; state.bg = "blank"; await save("wall"); await save("bg"); applyBg(); };
$("wallDim").oninput = e=>{ state.wallDim = +e.target.value; applyBg(); };
$("wallDim").onchange = e=>{ state.wallDim = +e.target.value; save("wallDim"); };
$("bwSeg").addEventListener("click", async e=>{ const b = e.target.closest("[data-bw]"); if(!b) return; state.wallBw = b.dataset.bw==="on"; await save("wallBw"); applyBg(); });
let wallSaveT;
// scroll the mouse wheel over the Darken slider to change them
for(const id of ["wallDim"]) $(id).addEventListener("wheel", e=>{
  e.preventDefault(); const s = $(id), step = +s.step || 1;
  s.value = Math.max(+s.min, Math.min(+s.max, +s.value + (e.deltaY < 0 ? step : -step)));
  s.dispatchEvent(new Event("input")); s.dispatchEvent(new Event("change"));
}, {passive:false});

// ===== Colors =====
// Light or dark: each has its own colors, so changing one never messes up the other
const curMode = ()=> state.mode==="light" || (state.mode==="auto" && prefersLight()) ? "light" : "dark";
const themeKey = ()=> curMode()==="light" ? "themeLight" : "theme";
function applyTheme(){
  const mode = curMode(), custom = state[themeKey()] || {};
  setThemeVars(custom, mode);
  const t = {...(mode==="light" ? THEME_LIGHT : THEME_DEFAULTS), ...custom};
  document.querySelectorAll("#themeGrid [data-t]").forEach(i=>{ i.value = t[i.dataset.t]; });
  document.querySelectorAll("#modeSeg [data-mode]").forEach(b=>b.classList.toggle("on", b.dataset.mode===(state.mode||"dark")));
  try{ localStorage.setItem("lockin-theme", JSON.stringify({...t, _mode:mode})); }catch(e){}   // so new tabs start in the right colors
  if(typeof refreshLogos==="function") refreshLogos();
  if(typeof applyAccent==="function" && state.accent) applyAccent();       // a pale accent gets deeper in light mode

}
let themeSaveT;
$("themeGrid").addEventListener("input", e=>{
  const k = e.target.dataset.t; if(!k) return;
  const key = themeKey(); state[key] = {...(state[key]||{}), [k]: e.target.value}; applyTheme();
  clearTimeout(themeSaveT); themeSaveT = setTimeout(()=>save(key), 300);
});
$("resetTheme").onclick = async ()=>{ const key = themeKey(); state[key] = {}; await save(key); applyTheme(); };
$("modeSeg").addEventListener("click", async e=>{ const b = e.target.closest("[data-mode]"); if(!b) return; state.mode = b.dataset.mode; await save("mode"); applyTheme(); });
if(window.matchMedia) matchMedia("(prefers-color-scheme: light)").addEventListener("change", ()=>{ if(state.mode==="auto") applyTheme(); });

// ===== Got home at (settings) =====
function applyHomeSettings(){
  document.querySelectorAll("#homeSeg [data-h]").forEach(b=>b.classList.toggle("on", (b.dataset.h==="on") === !!state.homeOn));
  document.querySelectorAll("#homeDaysSeg [data-d]").forEach(b=>b.classList.toggle("on", b.dataset.d===(state.homeDays||"weekdays")));
  $("homeOpts").style.display = state.homeOn ? "" : "none";
  $("homeBase").value = minToHHMM(state.homeBase ?? HOME_DEFAULT);
}
async function setHomeOn(on){ state.homeOn = on; await save("homeOn"); applyHomeSettings(); renderSchedule(); renderNow(); }
$("homeSeg").addEventListener("click", e=>{ const b = e.target.closest("[data-h]"); if(b) setHomeOn(b.dataset.h==="on"); });
$("homeDaysSeg").addEventListener("click", async e=>{ const b = e.target.closest("[data-d]"); if(!b) return; state.homeDays = b.dataset.d; await save("homeDays"); applyHomeSettings(); renderSchedule(); renderNow(); });
$("homeBase").addEventListener("change", async e=>{
  if(!e.target.value) return;
  state.homeBase = hhmmToMin(e.target.value); state.arrival = {}; await save("homeBase"); await save("arrival");
  renderSchedule(); renderNow();
});

// ===== classes =====
function applyClasses(){
  CLASSES = Array.isArray(state.classes) ? state.classes : DEFAULT_CLASSES.map(c=>({...c}));
  CATEGORIES = Array.isArray(state.categories) ? state.categories : [];
  refreshSubjects(); refreshEditorSelects();
}
function classRow(c){
  const d = document.createElement("div"); d.className = "class-row";
  d.innerHTML = `<input class="cn" value="${esc(c.name)}" placeholder="Class name">
    <select class="cl">${Object.entries(LEVELS).map(([k,v])=>`<option value="${k}" ${k===c.level?"selected":""}>${v}</option>`).join("")}</select>
    <input class="ck" value="${esc(c.keys||"")}" placeholder="e.g. bio, biology">
    <button class="del" title="Remove class">✕</button>`;
  d.querySelector(".del").onclick = ()=>{ d.remove(); saveClasses(); };
  return d;
}
function renderClassRows(){ const box=$("classRows"); box.innerHTML=""; CLASSES.forEach(c=>box.appendChild(classRow(c))); }
async function saveClasses(){
  state.classes = [...document.querySelectorAll("#classRows .class-row")].map(r=>({
    name:r.querySelector(".cn").value.trim(), level:r.querySelector(".cl").value, keys:r.querySelector(".ck").value.trim()
  })).filter(c=>c.name);
  await save("classes"); applyClasses(); renderAll();
}
$("classRows").addEventListener("change", saveClasses);
$("addClass").onclick = ()=>{ const r = classRow({name:"", level:"minor", keys:""}); $("classRows").appendChild(r); r.querySelector(".cn").focus(); };
// Block types (your own entries for the schedule dropdown)
function catRow(c){
  const d = document.createElement("div"); d.className = "cat-row";
  d.innerHTML = `<input class="cn" value="${esc(c.name)}" placeholder="e.g. Practice">
    <select class="ck">${Object.entries(CAT_KINDS).map(([k,v])=>`<option value="${k}" ${k===c.kind?"selected":""}>${v}</option>`).join("")}</select>
    <button class="del" title="Remove">✕</button>`;
  d.querySelector(".del").onclick = ()=>{ d.remove(); saveCats(); };
  return d;
}
function renderCatRows(){ const box=$("catRows"); box.innerHTML=""; CATEGORIES.forEach(c=>box.appendChild(catRow(c))); }
async function saveCats(){
  state.categories = [...document.querySelectorAll("#catRows .cat-row")].map(r=>({ name:r.querySelector(".cn").value.trim(), kind:r.querySelector(".ck").value })).filter(c=>c.name);
  await save("categories"); applyClasses(); renderAll();
}
$("catRows").addEventListener("change", saveCats);
$("addCat").onclick = ()=>{ const r = catRow({name:"", kind:"study"}); $("catRows").appendChild(r); r.querySelector(".cn").focus(); };
$("rerunTour").onclick = ()=>{ $("settings").classList.add("hidden"); openTour(); };

function applySuggestToggle(){ document.querySelectorAll("#suggestSeg [data-g]").forEach(b=>b.classList.toggle("on", (b.dataset.g==="on") === (state.googleSuggest!==false))); }
$("suggestSeg").addEventListener("click", async e=>{
  const b = e.target.closest("[data-g]"); if(!b) return;
  if(b.dataset.g==="on") askHostAccess();                       // Firefox: allow reaching Google's suggestion service
  state.googleSuggest = b.dataset.g==="on"; await save("googleSuggest"); applySuggestToggle();
});
function updateHistCount(){ const n = (state.searchHist||[]).length; $("histCount").textContent = n ? `${n} saved` : "Empty"; }
$("clearHist").onclick = async ()=>{ state.searchHist = []; await save("searchHist"); updateHistCount(); closeHist(); };
function openSettings(section){ if(typeof SettingsUI==="undefined"){ loadExtras().then(()=>openSettings(section)); return; } SettingsUI.build(); applyHoleTheme(); applyShortcutNote(); updateHistCount(); applySuggestToggle(); applyBg(); applyTheme(); applyBlockSettings(); applyHomeSettings(); showBackupStatus(); renderClassRows(); renderCatRows(); $("todoUrl").value = state.todoUrl; $("tasksUrl").value = state.tasksUrl; $("icalUrls").value = state.icalUrls.join("\n"); $("settingsMsg").textContent=""; $("settings").classList.remove("hidden");
  if(typeof section==="string" && $(section)){                     // jump straight to one setting
    const el = $(section); if(typeof SettingsUI!=="undefined") SettingsUI.reveal(el);
    requestAnimationFrame(()=>{ (el.closest(".set-card") || el).scrollIntoView({block:"start"}); if(el.matches("input,textarea")) el.focus({preventScroll:true}); }); } }
$("settingsBtn").onclick = ()=>openSettings();
$("closeSettings").onclick = $("closeSettingsX").onclick = ()=>$("settings").classList.add("hidden");
$("copyScript").onclick = async ()=>{
  await loadExtras();
  try{ await navigator.clipboard.writeText(GTASKS_SCRIPT); $("copyScript").textContent = "Copied ✓"; }
  catch(e){ $("copyScript").textContent = "Copy failed — it's in google-tasks-script.gs"; }
};
const HOSTS = ["https://calendar.google.com/*","https://script.google.com/*","https://script.googleusercontent.com/*","https://suggestqueries.google.com/*"];
// Firefox treats these as opt-in, so ask (inside the click, before any await). Chromium browsers grant them at install.
function askHostAccess(){
  try{
    if(typeof browser!=="undefined" && browser.permissions) return browser.permissions.request({origins:HOSTS}).catch(()=>false);
    if(hasChrome && chrome.permissions) return new Promise(r=>chrome.permissions.request({origins:HOSTS}, ok=>r(!!ok)));
  }catch(e){}
  return Promise.resolve(true);
}
$("saveSettings").onclick = async ()=>{
  const access = ($("todoUrl").value.trim() || $("tasksUrl").value.trim() || $("icalUrls").value.trim()) ? askHostAccess() : Promise.resolve(true);
  if(!(await access)){ $("settingsMsg").textContent = "Lock In needs permission to read your Google links — click Save & sync again and choose Allow."; return; }
  const tu = $("tasksUrl").value.trim();
  state.tasksUrl = /^https:\/\/script\.google(usercontent)?\.com\//.test(tu) ? tu : "";
  if(!state.tasksUrl){ state.gtasks = null; await save("gtasks"); }
  state.icalUrls = $("icalUrls").value.split(/\s+/).map(s=>s.trim()).filter(s=>/^https:\/\/calendar\.google\.com\//.test(s));
  if(!state.icalUrls.length){ state.calCache = null; await save("calCache"); }
  const td = $("todoUrl").value.trim();
  if(td && !/^https:\/\/calendar\.google\.com\/calendar\/ical\//.test(td)){ $("settingsMsg").textContent = "The To-do link should start with https://calendar.google.com/calendar/ical/ — copy the \"Secret address in iCal format\"."; return; }
  state.todoUrl = td; if(!td){ state.todoCache = null; await save("todoCache"); }
  await save("todoUrl"); await save("tasksUrl"); await save("icalUrls");
  if(tu && !state.tasksUrl){ $("settingsMsg").textContent = "That doesn't look like an Apps Script Web app link (script.google.com/macros/s/…/exec)."; return; }
  $("settingsMsg").textContent = "Syncing…";
  await Promise.all([syncTodo(true), syncTasks(true), syncCalendar(true)]);
  const errs = [state.todoError && "To-do calendar: "+state.todoError, state.gtasksError && "Google Tasks: "+state.gtasksError, state.calError].filter(Boolean);
  $("settingsMsg").textContent = errs.length ? "Problem: "+errs.join("; ") : "Connected ✓";
};

// ===== background art: optional — any image that isn't in the art/ folder is simply hidden =====
document.querySelectorAll(".art img").forEach(img=>{
  const hide = ()=>img.remove();
  if(img.complete && !img.naturalWidth) hide(); else img.addEventListener("error", hide);
});

// ===== boot =====
// ===== Skills to work on (stay until you remove them; tick "practiced" each day) =====
function skillStreak(s){
  const days = new Set(s.days||[]); let n = 0; const d = new Date(logical().date);
  if(!days.has(ymd(d))) d.setDate(d.getDate()-1);           // streak still alive if you practiced yesterday
  while(days.has(ymd(d))){ n++; d.setDate(d.getDate()-1); }
  return n;
}
// ===== Reminders: a tab next to Suggestions; today's show up flagged in the Schedule, with a pop-up at their time =====
function remOccurs(r, dk){
  if(!r.date || dk < r.date) return false;
  if(r.repeat==="daily") return true;
  const [y,m,d] = dk.split("-").map(Number), dow = new Date(y,m-1,d).getDay();
  if(r.repeat==="weekdays") return dow>=1 && dow<=5;
  if(r.repeat==="weekly"){ const [a,b,c] = r.date.split("-").map(Number); return new Date(a,b-1,c).getDay()===dow; }
  return dk===r.date;
}
const remDone = (r, dk)=> (r.doneDays||[]).includes(dk);
function remindersOn(dk){ return (state.reminders||[]).filter(r=>remOccurs(r, dk)); }
function remWhen(r){
  const t = r.time ? fmt(hhmmToMin(r.time)) : "";
  const [y,m,d] = r.date.split("-").map(Number), dt = new Date(y,m-1,d);
  if(r.repeat==="daily") return "Every day" + (t?` · ${t}`:"");
  if(r.repeat==="weekdays") return "Weekdays" + (t?` · ${t}`:"");
  if(r.repeat==="weekly") return "Every " + dt.toLocaleDateString(undefined,{weekday:"long"}) + (t?` · ${t}`:"");
  const n = Math.round((dt - new Date(logical().date))/864e5);
  const day = n===0 ? "Today" : n===1 ? "Tomorrow" : dt.toLocaleDateString(undefined,{weekday:"short",month:"short",day:"numeric"});
  return day + (t?` · ${t}`:"");
}
// next day (from today) this reminder happens, for sorting
function remNext(r){
  const base = new Date(logical().date);
  for(let i=0;i<370;i++){ const d = new Date(base); d.setDate(d.getDate()+i); const k = ymd(d); if(remOccurs(r,k) && !(i===0 && remDone(r,k))) return k; }
  return null;
}
function renderReminders(){
  const dk = logical().dk, list = state.reminders||[];
  const today = list.filter(r=>remOccurs(r, dk)).sort((a,b)=>(a.time||"99").localeCompare(b.time||"99"));
  const later = list.filter(r=>!remOccurs(r, dk) && remNext(r)).sort((a,b)=>(remNext(a)+(a.time||"")).localeCompare(remNext(b)+(b.time||"")));
  const past = list.filter(r=>!remOccurs(r, dk) && !remNext(r));
  const row = (r, isToday)=>`<li class="rem ${isToday && remDone(r,dk)?"done":""}" data-id="${r.id}">
      ${isToday ? `<input type="checkbox" ${remDone(r,dk)?"checked":""} title="Done for today">` : `<span class="rem-bell">🔔</span>`}
      <span class="rem-t">${esc(r.text)}<span class="rem-w">${esc(remWhen(r))}</span></span>
      <button class="x" title="Delete reminder">✕</button></li>`;
  let html = "";
  html += `<h3>Today</h3><ul class="rem-ul">${today.length ? today.map(r=>row(r,true)).join("") : `<li class="muted small">Nothing to remember today.</li>`}</ul>`;
  if(later.length) html += `<h3>Coming up</h3><ul class="rem-ul">${later.slice(0,20).map(r=>row(r,false)).join("")}</ul>`;
  if(past.length) html += `<h3>Past</h3><ul class="rem-ul past">${past.slice(-8).map(r=>row(r,false)).join("")}</ul>`;
  $("remList").innerHTML = html;
  const open = today.filter(r=>!remDone(r,dk)).length;
  $("remCount").textContent = open ? open : "";
}
$("remForm").addEventListener("submit", async e=>{
  e.preventDefault();
  const text = $("remText").value.trim(); if(!text) return $("remText").focus();
  const date = $("remDate").value || logical().dk;
  state.reminders = [...(state.reminders||[]), {id:Math.random().toString(36).slice(2), text, date, time:$("remTime").value||"", repeat:$("remRepeat").value, doneDays:[]}];
  $("remText").value = ""; $("remTime").value = ""; $("remRepeat").value = "none"; $("remDate").value = logical().dk;
  await save("reminders"); renderReminders(); renderSchedule();
});
async function toggleRem(id){
  const r = (state.reminders||[]).find(x=>x.id===id); if(!r) return;
  const dk = logical().dk; r.doneDays = r.doneDays||[];
  r.doneDays = remDone(r,dk) ? r.doneDays.filter(d=>d!==dk) : [...r.doneDays, dk].slice(-60);
  await save("reminders"); renderReminders(); renderSchedule();
}
$("remList").addEventListener("click", async e=>{
  const li = e.target.closest("li[data-id]"); if(!li) return;
  if(e.target.matches("input[type=checkbox]")) return toggleRem(li.dataset.id);
  if(e.target.closest(".x")){
    const idx = state.reminders.findIndex(x=>x.id===li.dataset.id); if(idx<0) return;
    const [gone] = state.reminders.splice(idx,1); await save("reminders"); renderReminders(); renderSchedule();
    toast("Reminder deleted", esc(gone.text), async ()=>{ state.reminders.splice(idx,0,gone); await save("reminders"); renderReminders(); renderSchedule(); });
  }
});
// clicking a flag in the Schedule checks it off
$("schedule").addEventListener("click", e=>{ const li = e.target.closest("li.rem-line[data-id]"); if(li) toggleRem(li.dataset.id); });
$("remFlags").addEventListener("click", e=>{ const b = e.target.closest(".rem-flag[data-id]"); if(b) toggleRem(b.dataset.id); });

let skillOpen = null;          // id of the skill whose edit panel is open
const DOW = ["Sun","Mon","Tue","Wed","Thu","Fri","Sat"];
function skillPanel(s){
  const base = new Date(logical().date), days = new Set(s.days||[]);
  const chips = [...Array(7)].map((_,i)=>{ const d = new Date(base); d.setDate(d.getDate()-(6-i)); const k = ymd(d);
    return `<button type="button" class="sk-day ${days.has(k)?"on":""}" data-day="${k}" title="${d.toLocaleDateString(undefined,{weekday:"long",month:"short",day:"numeric"})}">${i===6?"Today":DOW[d.getDay()]}</button>`; }).join("");
  const i = state.skills.indexOf(s);
  return `<div class="sk-edit">
    <label>Name<input class="sk-name" value="${esc(s.text)}" maxlength="80"></label>
    <label>Notes <span class="muted">(what to practice, links, goals)</span><textarea class="sk-note" rows="2" placeholder="e.g. 2 practice SAQs from the review book">${esc(s.note||"")}</textarea></label>
    <div class="sk-label">Days practiced this week <span class="muted">(tap to fix a day you forgot)</span></div>
    <div class="sk-days">${chips}</div>
    <div class="sk-actions">
      <button type="button" class="ghost mini sk-up" ${i===0?"disabled":""}>↑ Move up</button>
      <button type="button" class="ghost mini sk-down" ${i===state.skills.length-1?"disabled":""}>↓ Move down</button>
      <span style="flex:1"></span>
      <button type="button" class="ghost mini sk-del">Remove</button>
      <button type="button" class="primary mini sk-done">Done</button>
    </div></div>`;
}
function renderSkills(){
  const ae = document.activeElement;
  if(ae && ae.classList && ae.classList.contains("nt") && ae.closest("#skillList")) return;   // renaming — don't redraw under the cursor
  if(ae && ae.closest && ae.closest(".sk-edit") && /INPUT|TEXTAREA/.test(ae.tagName)) return; // typing in the edit panel
  const {dk} = logical();
  const list = state.skills;
  $("skillList").innerHTML = list.length ? list.map(s=>{
    const on = (s.days||[]).includes(dk), streak = skillStreak(s), total = (s.days||[]).length;
    const meta = streak ? `🔥 ${streak}-day streak · ${total} day${total===1?"":"s"} total` : total ? `${total} day${total===1?"":"s"} practiced` : "Not practiced yet";
    const open = skillOpen===s.id;
    return `<li class="note skill ${open?"open":""}" data-id="${s.id}">
      <div class="sk-row">
      <div class="sk"><div class="nt" contenteditable="plaintext-only" spellcheck="true" title="Click to rename">${esc(s.text)}</div>
        ${s.note && !open ? `<div class="sk-notes">${esc(s.note)}</div>` : ""}
        <div class="meta ${streak>=3?"hot":""}">${meta}</div></div>
      <button class="prac ghost ${on?"on":""}">${on ? "✓ Practiced today" : "Practiced today?"}</button>
      <button class="ed" title="Edit skill" aria-label="Edit skill">✎</button>
      <button class="x" title="Remove skill">✕</button></div>
      ${open ? skillPanel(s) : ""}</li>`;
  }).join("") : hint(`Add skills you want to get better at. Tick "Practiced today" whenever you work on one.`, "note-empty");
  const done = list.filter(s=>(s.days||[]).includes(dk)).length;
  $("skillCount").textContent = list.length ? `${done}/${list.length} today` : "";
}
$("skillForm").addEventListener("submit", async e=>{
  e.preventDefault();
  const text = $("skillInput").value.trim(); if(!text) return;
  state.skills.push({id:Math.random().toString(36).slice(2), text, days:[]});
  $("skillInput").value = ""; await save("skills"); renderSkills();
});
$("skillList").addEventListener("click", async e=>{
  const li = e.target.closest("li[data-id]"); if(!li) return;
  const s = state.skills.find(x=>x.id===li.dataset.id); if(!s) return;
  const {dk} = logical();
  if(e.target.matches(".prac")){ s.days = s.days||[]; s.days = s.days.includes(dk) ? s.days.filter(d=>d!==dk) : [...s.days, dk]; }
  else if(e.target.closest(".ed")){ skillOpen = skillOpen===s.id ? null : s.id; renderSkills(); if(skillOpen) $("skillList").querySelector(`[data-id="${s.id}"] .sk-name`)?.focus(); return; }
  else if(e.target.closest(".sk-done")){ skillOpen = null; renderSkills(); return; }
  else if(e.target.closest(".sk-day")){ const k = e.target.closest(".sk-day").dataset.day; s.days = s.days||[];
    s.days = s.days.includes(k) ? s.days.filter(d=>d!==k) : [...s.days, k].sort(); }
  else if(e.target.closest(".sk-up, .sk-down")){
    const i = state.skills.indexOf(s), j = i + (e.target.closest(".sk-up") ? -1 : 1);
    if(j<0 || j>=state.skills.length) return;
    [state.skills[i], state.skills[j]] = [state.skills[j], state.skills[i]];
  }
  else if(e.target.closest(".x, .sk-del")){
    if(skillOpen===s.id) skillOpen = null;
    const idx = state.skills.indexOf(s); state.skills = state.skills.filter(x=>x!==s);
    li.classList.add("leaving"); await save("skills"); setTimeout(renderSkills, 250);
    toast("Skill removed", esc(s.text), async ()=>{ state.skills.splice(Math.min(idx, state.skills.length), 0, s); await save("skills"); renderSkills(); });
    return;
  }
  else return;
  await save("skills"); renderSkills();
});
// rename a skill in place (saves as you type; erase it all to remove it)
let skillSaveTimer = null;
$("skillList").addEventListener("focusin", e=>{ const li = e.target.closest(".skill"); if(li && e.target.classList.contains("nt")) li.classList.add("editing"); });
$("skillList").addEventListener("input", e=>{
  const li = e.target.closest(".skill"); if(!li) return;
  const s = state.skills.find(x=>x.id===li.dataset.id); if(!s) return;
  if(e.target.classList.contains("sk-name")){ const v = e.target.value.trim(); if(v){ s.text = v; li.querySelector(".nt").textContent = v; } }
  else if(e.target.classList.contains("sk-note")) s.note = e.target.value.trim();
  else s.text = e.target.innerText.replace(/\n/g," ").trim();
  clearTimeout(skillSaveTimer); skillSaveTimer = setTimeout(()=>save("skills"), 350);
});
$("skillList").addEventListener("keydown", e=>{
  if(e.key==="Enter" && e.target.classList.contains("nt")){ e.preventDefault(); e.target.blur(); }
  if(e.key==="Enter" && e.target.classList.contains("sk-note") && !e.isComposing){ e.preventDefault(); listEnter(e.target); return; }
  if((e.key==="Enter" && e.target.classList.contains("sk-name")) || (e.key==="Escape" && e.target.closest(".sk-edit"))){
    e.preventDefault(); skillOpen = null; e.target.blur(); clearTimeout(skillSaveTimer); save("skills"); renderSkills(); }
});
$("skillList").addEventListener("focusout", async e=>{
  const li = e.target.closest(".skill"); if(!li || !e.target.classList.contains("nt")) return;
  li.classList.remove("editing");
  const s = state.skills.find(x=>x.id===li.dataset.id);
  if(s && !s.text) state.skills = state.skills.filter(x=>x!==s);
  clearTimeout(skillSaveTimer); await save("skills"); setTimeout(renderSkills, 0);
});


// ===== This week: how loaded each of the next 7 days is =====
function renderWeek(){
  const base = logical().date, items = upcomingItems(true).filter(x=>x.date);
  let busiest = null;
  const cells = [];
  for(let i=0;i<7;i++){
    const d = new Date(base); d.setDate(d.getDate()+i);
    const k = ymd(d);
    const its = items.filter(x=>ymd(x.date)===k);
    const tests = its.filter(x=>isTestTitle(x.title));
    const tasks = i===0 ? openTasks().length : state.tasks.filter(t=>!t.done && t.date===k).length;
    const load = tests.length*3 + (its.length-tests.length)*1.5 + tasks*0.5;
    const lvl = load===0 ? "free" : load<3 ? "light" : load<6 ? "medium" : "heavy";
    if(load>0 && (!busiest || load>busiest.load)) busiest = {load, d, tests:tests.length, n:its.length};
    const parts = [tests.length ? `${tests.length} test${tests.length>1?"s":""}` : "", (its.length-tests.length) ? `${its.length-tests.length} due` : "", tasks ? `${tasks} task${tasks>1?"s":""}` : ""].filter(Boolean);
    const tip = its.map(x=>"• "+x.title).join("\n") || "Nothing due";
    const glow = Math.min(1, load/9);                                   // busier day → brighter outline glow
    cells.push(`<button class="wk ${lvl} ${i===0?"today":""} ${glow>=0.85?"packed":""}" data-k="${k}" title="${esc(tip)}" style="--g:${glow.toFixed(2)}">
      <span class="wd">${i===0 ? "Today" : d.toLocaleDateString(undefined,{weekday:"short"})}</span>
      <span class="wn">${d.getDate()}</span>
      <span class="wbar"><i style="width:${Math.min(100, load/8*100)}%"></i></span>
      <span class="wc">${parts.join(" · ") || "Free"}</span></button>`);
  }
  $("weekStrip").innerHTML = cells.join("");
  $("weekNote").textContent = busiest && busiest.load>=3 ? `Busiest: ${busiest.d.toLocaleDateString(undefined,{weekday:"long"})}${busiest.tests ? ` (${busiest.tests} test${busiest.tests>1?"s":""})` : ""}. Get ahead before then.` : "Light week so far.";
}
$("weekStrip").addEventListener("click", e=>{
  const b = e.target.closest(".wk"); if(!b) return;
  const [y,m] = b.dataset.k.split("-").map(Number);
  calView = {y, m:m-1}; calUserMoved = true; calSel = b.dataset.k; renderUpcoming();
  $("calGrid").scrollIntoView({behavior:"smooth", block:"center"});
});

// ===== Focus card =====
function renderFocus(){
  const base = logical().date, days = [];
  for(let i=6;i>=0;i--){ const d = new Date(base); d.setDate(d.getDate()-i); days.push({d, r:state.focusLog[ymd(d)] || {m:0, s:{}}}); }
  const live = liveFocusMins();
  const today = days[6].r.m + live, week = days.reduce((a,x)=>a+x.r.m, 0) + live;
  // streak: days in a row with 20+ focused minutes (today counts once you hit 20)
  let streak = 0; const d = new Date(base);
  if((state.focusLog[ymd(d)]||{m:0}).m < 20) d.setDate(d.getDate()-1);
  while((state.focusLog[ymd(d)]||{m:0}).m >= 20){ streak++; d.setDate(d.getDate()-1); }
  $("focusStreak").textContent = streak ? `🔥 ${streak} day${streak>1?"s":""}` : "";
  const f = (m)=> m<1 ? "0 min" : fmtLen(Math.round(m));
  $("focusStats").innerHTML = `<div><b>${f(today)}</b>today</div><div><b>${f(week)}</b>last 7 days</div><div><b>${streak}</b>day streak</div>`;
  const max = Math.max(60, ...days.map(x=>x.r.m));
  $("focusChart").innerHTML = days.map((x,i)=>`<div class="fc-col" title="${f(x.r.m)}"><div class="fc-bar" style="height:${x.r.m/max*100}%"></div><span>${i===6?"Today":x.d.toLocaleDateString(undefined,{weekday:"narrow"})}</span></div>`).join("");
  const subj = {}; days.forEach(x=>Object.entries(x.r.s||{}).forEach(([k,v])=>subj[k]=(subj[k]||0)+v));
  const top = Object.entries(subj).sort((a,b)=>b[1]-a[1]).slice(0,5);
  const bigs = CLASSES.filter(c=>c.level==="big").map(c=>c.name).filter(n=>!subj[n] || subj[n] < 30);
  $("focusSubjects").innerHTML = top.length
    ? top.map(([k,v])=>`<div class="fs-row"><span>${esc(k)}</span><span class="fs-bar"><i style="width:${v/top[0][1]*100}%"></i></span><b>${f(v)}</b></div>`).join("")
      + (bigs.length ? `<div class="muted small" style="margin-top:6px">Under 30 min this week: ${bigs.map(esc).join(", ")}</div>` : "")
    : `<div class="muted small">Hit <b>Lock in</b> to start a focus session. Your minutes show up here.</div>`;
}

// ===== Settings: During Lock in =====
async function applyBlockSettings(){
  document.querySelectorAll("#blockSeg [data-b]").forEach(b=>b.classList.toggle("on", (b.dataset.b==="on") === !!state.blockSite));
  if(!state.blockSite){ $("blockNote").textContent = "Lock In can switch your BlockSite extension on just for focus sessions."; return; }
  const r = await sendBg({type:"findBlockSite"});
  $("blockNote").innerHTML = r.found
    ? `Found <b>${esc(r.name)}</b> ✓. Keep it switched <b>off</b> on your extensions page. Lock In turns it on when a session starts and off when it ends or you pause.`
    : "BlockSite isn't installed in this browser. Add it from your browser's extension store, then come back here.";
}
$("blockSeg").addEventListener("click", async e=>{ const b = e.target.closest("[data-b]"); if(!b) return;
  if(b.dataset.b==="on"){                                         // ask for "manage extensions" only if you use this
    const ok = await new Promise(r=>{ try{ chrome.permissions.request({permissions:["management"]}, g=>r(!!g)); }catch(err){ r(false); } });
    if(!ok){ $("blockNote").textContent = "Lock In needs permission to switch BlockSite on and off. Click On again and choose Allow."; return; }
  }
  state.blockSite = b.dataset.b==="on"; await save("blockSite"); if(!state.blockSite) sendBg({type:"focusStop"}); applyBlockSettings(); });

// ===== Sync once for all tabs: a short shared "lease" so two Lock In tabs never fetch the same thing at once =====
const TAB_ID = Math.random().toString(36).slice(2);
let staleTab = false;
async function syncAll(){
  if(hasChrome){
    const lease = await store.get("syncLease");
    if(lease && lease.tab!==TAB_ID && lease.until > Date.now()) return;   // another tab is syncing right now
    await store.set("syncLease", {tab:TAB_ID, until:Date.now()+45e3});
  }
  try{ await Promise.allSettled([syncTodo(false), syncTasks(false), syncCalendar(false), syncDueItems()]); await catchUpDone(); await flushDone(); await flushMoves(); }
  finally{ if(hasChrome) store.set("syncLease", {tab:TAB_ID, until:0}); }
}

// ===== Extras that aren't needed to start typing: loaded once the page is idle (or the moment you need one) =====
// the black hole, your own scene, the tour, the Settings pictures and layout, and the Google script you can copy
let extrasP = null;
function loadExtras(){
  if(extrasP) return extrasP;
  extrasP = Promise.all(["orbit.js","scene.js","settings-art.js","settings-ui.js","guide.js","gtasks-script.js"].map(src=>new Promise(res=>{
    const s = document.createElement("script"); s.src = src; s.async = false; s.onload = s.onerror = res; document.head.appendChild(s);
  }))).then(()=>{ applyHoleTheme(); });
  return extrasP;
}


// ===== Quick add (⌘B / Ctrl+B anywhere): tasks typed on other pages wait in a queue until Lock In picks them up =====
let capBusy = false;
async function processCaptures(){
  if(capBusy || !hasChrome) return; capBusy = true;
  try{
    const q = (await store.get("captureQueue")) || [];
    if(!q.length) return;
    await store.set("captureQueue", []);
    state.tasks = (await store.get("tasks")) || state.tasks;
    const {dk} = logical();
    for(const c of q){
      if(state.tasks.some(t=>t.id===c.id)) continue;
      const p = parseTask(c.text);
      state.tasks.push({id:c.id, text:p.text, subject:detectSubject(p.text), date:dk, done:false, from:p.from, to:p.to});
    }
    await save("tasks"); renderAll();
  } finally { capBusy = false; }
}
if(hasChrome && chrome.runtime.onMessage) chrome.runtime.onMessage.addListener(msg=>{
  if(msg && msg.type==="focusTaskBox"){ reveal(); showTab("tasks"); $("taskInput").scrollIntoView({block:"center"}); $("taskInput").focus(); }
  if(msg && msg.type==="quickBar") openQuickBar();
});
// the same floating quick-add bar as on other sites (quickbar.js, loaded the first time it's needed)
function openQuickBar(){
  const show = ()=>window.__lockinQuickBar({accent: /^#[0-9a-f]{6}$/i.test(state.accent||"") ? state.accent : getComputedStyle(document.documentElement).getPropertyValue("--accent").trim()});
  if(window.__lockinQuickBar) return show();
  const sc = document.createElement("script"); sc.src = "quickbar.js"; sc.onload = show; document.head.appendChild(sc);
}
async function applyShortcutNote(){
  try{
    const c = (await chrome.commands.getAll()).find(x=>x.name==="quick-capture");
    const isMac = /Mac/i.test(navigator.platform);
    $("capKey").textContent = c && c.shortcut ? c.shortcut : "not set";
    $("capNote").textContent = c && c.shortcut ? "" : `Another extension may be using ${isMac ? "⌘B" : "Ctrl+B"}. Pick a different key on the shortcuts page.`;
  }catch(e){}
}
$("capChange").onclick = (e)=>{ e.preventDefault(); const opera = /OPR\//.test(navigator.userAgent); chrome.tabs.create({url: opera ? "opera://extensions/shortcuts" : "chrome://extensions/shortcuts"}); };

// ===== Projects: break a big thing into steps with mini-deadlines =====
const PROJECT_STEPS = {
  competition:[["Read the rules and rubric",.12],["Research and gather info",.32],["Build or write your materials",.62],["Practice with someone",.85],["Final polish and run-through",1]],
  build:[["Research and list requirements",.15],["Sketch or CAD the design",.35],["Build or print it",.65],["Test and fix problems",.85],["Write-up and presentation",1]],
  essay:[["Pick a topic and research",.2],["Outline your argument",.35],["Write the first draft",.65],["Revise and get feedback",.88],["Final check and submit",1]],
  presentation:[["Research the topic",.25],["Outline or script",.45],["Make the slides",.7],["Practice it twice",.9],["Final run-through",1]],
  other:[["Plan it out",.15],["First half",.5],["Second half",.8],["Review it",.92],["Finish and turn in",1]],
};
function planSteps(type, dueK){
  const {dk} = logical();
  const span = Math.max(0, daysFrom(logical().date, dueK) - 1);       // finish a day early
  return PROJECT_STEPS[type].map(([t, f])=>({t, date: addDays(dk, Math.max(0, Math.round(span*f))), done:false}));
}
function renderProjPreview(){
  const due = $("projDue").value, name = $("projName").value.trim();
  if(!due){ $("projPreview").innerHTML = ""; return; }
  if(daysFrom(logical().date, due) < 1){ $("projPreview").innerHTML = `<li class="muted">Pick a due date after today.</li>`; return; }
  $("projPreview").innerHTML = planSteps($("projType").value, due).map(s=>`<li><b>${shortDay(s.date)}</b> · ${esc(s.t)}</li>`).join("")
    + `<li class="muted">Due ${shortDay(due)}${name ? ` · ${esc(name)}` : ""}</li>`;
}
function renderProjList(){
  const ps = state.projects||[];
  $("projList").innerHTML = ps.length ? ps.map(p=>{
    const done = p.steps.filter(s=>s.done).length;
    return `<div class="proj-row" data-id="${p.id}"><div class="grow"><div><b>${esc(p.name)}</b> <span class="muted small">due ${shortDay(p.due)}</span></div>
      <div class="proj-steps">${p.steps.map((s,i)=>`<label class="small ${s.done?"done":""}"><input type="checkbox" data-i="${i}" ${s.done?"checked":""}> ${shortDay(s.date).split(",")[0]}: ${esc(s.t)}</label>`).join("")}</div></div>
      <span class="pill">${done}/${p.steps.length}</span><button class="x" title="Delete project">✕</button></div>`;
  }).join("") : `<div class="muted small">No projects yet.</div>`;
}
$("projBtn").onclick = ()=>{ $("projModal").classList.remove("hidden"); if(!$("projDue").value){ $("projDue").value = addDays(logical().dk, 14); } renderProjPreview(); renderProjList(); $("projName").focus(); };
$("projClose").onclick = ()=>$("projModal").classList.add("hidden");
["projName","projDue","projType"].forEach(id=>$(id).addEventListener("input", renderProjPreview));
$("projType").addEventListener("change", renderProjPreview);
$("projForm").addEventListener("submit", async e=>{
  e.preventDefault();
  const name = $("projName").value.trim(), due = $("projDue").value;
  if(!name || !due || daysFrom(logical().date, due) < 1) return renderProjPreview();
  const type = $("projType").value;
  state.projects = [...(state.projects||[]), {id:Math.random().toString(36).slice(2), name, type, due, subject:detectSubject(name), steps:planSteps(type, due)}];
  await save("projects");
  $("projName").value = ""; renderProjPreview(); renderProjList(); renderAll();
});
$("projList").addEventListener("change", async e=>{
  const row = e.target.closest(".proj-row"); if(!row || !e.target.dataset.i) return;
  const p = state.projects.find(x=>x.id===row.dataset.id); p.steps[+e.target.dataset.i].done = e.target.checked;
  await save("projects"); renderProjList(); renderAll();
});
$("projList").addEventListener("click", async e=>{
  const row = e.target.closest(".proj-row"); if(!row || !e.target.matches(".x")) return;
  const p = state.projects.find(x=>x.id===row.dataset.id);
  state.projects = state.projects.filter(x=>x!==p); await save("projects"); renderProjList(); renderAll();
  toast(`Deleted “${p.name}”`, "", async ()=>{ state.projects = [...state.projects, p]; await save("projects"); renderProjList(); renderAll(); });
});

// ===== Existing installs (from before the setup tour): keep everything working, no tour =====
function migrateOldInstall(){
  if(state.setupDone) return;
  const used = Object.values(state.templates||{}).concat(Object.values(state.dayPlans||{})).flat();
  const old = used.length || state.classes || state.tasks.length || state.sleepLog.length || state.todoUrl || state.tasksUrl
           || (state.searchHist||[]).length || Object.keys(state.arrival||{}).length;
  if(!old) return;
  state.setupDone = true; save("setupDone");
  if(state.homeOn==null){ state.homeOn = true; save("homeOn"); }               // they already had the slider
  if(!Array.isArray(state.categories)){
    const classNames = new Set((Array.isArray(state.classes) ? state.classes : DEFAULT_CLASSES).map(c=>c.name));
    const kindOf = (n)=> /free/i.test(n) ? "free" : /break|reset|shutdown|dinner|sleep/i.test(n) ? "rest" : "study";
    const seen = new Set(); state.categories = [];
    for(const b of used){ const n = b.subj; if(!n || n==="Other" || n==="Big class" || classNames.has(n) || seen.has(n)) continue; seen.add(n); state.categories.push({name:n, kind:kindOf(n)}); }
    save("categories");
  }
}

// ===== Setup tour: first time someone opens Lock In (or Settings → Run the setup tour again) =====
let tour = null;
const tourOpen = ()=> !$("setup").classList.contains("hidden");
const TOUR_STEPS = ["welcome","classes","blocks","home","look","done"];
function openTour(){
  tour = { step:0, classes: CLASSES.map(c=>({...c})), cats: CATEGORIES.map(c=>({...c})) };
  if(!Array.isArray(state.classes) && !state.setupDone) tour.classes = [];   // brand-new: start from nothing
  renderTour(); $("setup").classList.remove("hidden");
  setTimeout(()=>$("tourNext").focus(), 50);
}
function tourList(kind){
  const items = kind==="classes" ? tour.classes : tour.cats;
  const opts = kind==="classes" ? LEVELS : CAT_KINDS;
  const key = kind==="classes" ? "level" : "kind";
  if(!items.length) return `<div class="empty">${kind==="classes" ? "No classes yet. Tap one above or type your own." : "Nothing yet. Tap one above or type your own. Skip it if you only want classes."}</div>`;
  return items.map((c,i)=>`<div class="tour-row" data-i="${i}">
      <input class="tn" value="${esc(c.name)}">
      <select class="tk">${Object.entries(opts).map(([k,v])=>`<option value="${k}" ${k===c[key]?"selected":""}>${v}</option>`).join("")}</select>
      <button class="del" title="Remove">✕</button></div>`).join("");
}
function tourChips(kind){
  const have = new Set((kind==="classes" ? tour.classes : tour.cats).map(c=>c.name.toLowerCase()));
  const list = (kind==="classes" ? CLASS_SUGGEST : CAT_SUGGEST).filter(c=>!have.has(c.name.toLowerCase()));
  return list.length ? `<div class="chips">${list.map(c=>`<button class="ghost" data-add="${esc(c.name)}">+ ${esc(c.name)}</button>`).join("")}</div>` : "";
}
function renderTour(){
  const step = TOUR_STEPS[tour.step], b = $("tourBody");
  $("tourDots").innerHTML = TOUR_STEPS.map((_,i)=>`<i class="${i<=tour.step?"on":""}"></i>`).join("");
  $("tourBack").style.visibility = tour.step>0 && step!=="done" ? "visible" : "hidden";
  $("tourSkip").style.visibility = "visible";
  $("tourSkip").textContent = step==="done" ? "Start adding instead" : "Skip setup";
  $("tourNext").textContent = step==="welcome" ? "Let's go" : step==="done" ? "Show me around →" : "Next";
  if(step==="welcome") b.innerHTML = `<h2>Welcome to Lock In</h2>
    <p>Quick setup, about a minute. You'll add your classes, the kinds of blocks you use in your day, and pick a look.</p>
    <p>You can change all of it later in ⚙︎ Settings.</p>`;
  if(step==="classes") b.innerHTML = `<h2>What classes are you taking?</h2>
    <p><b>Big</b> classes get your deep study time. <b>Medium</b> ones get regular work, <b>Minor</b> ones just get done, and <b>Club</b> is for activities.</p>
    ${tourChips("classes")}<div class="tour-rows">${tourList("classes")}</div>
    <form class="row-c tour-add" data-kind="classes"><input placeholder="Add your own class" style="flex:1"><button class="ghost mini">Add</button></form>`;
  if(step==="blocks") b.innerHTML = `<h2>What else goes in your day?</h2>
    <p>These show up in your schedule's dropdown next to your classes. Pick only what you use. <b>Study</b> blocks get your to-dos slotted in; <b>Break</b> and <b>Free time</b> stay free.</p>
    ${tourChips("cats")}<div class="tour-rows">${tourList("cats")}</div>
    <form class="row-c tour-add" data-kind="cats"><input placeholder="Add your own, like Robotics or Piano" style="flex:1"><button class="ghost mini">Add</button></form>`;
  if(step==="home") b.innerHTML = `<h2>Do you get home at different times?</h2>
    <p>Turn on <b>Got home at</b> for a slider that moves your schedule when you get home early or late. Leave it off if your days start the same way.</p>
    <div class="big-choice" style="grid-template-columns:1fr 1fr">
      <button class="ghost ${state.homeOn?"on":""}" data-home="on">On</button>
      <button class="ghost ${!state.homeOn?"on":""}" data-home="off">Off</button></div>
    ${state.homeOn ? `<div class="row-c wrap"><label class="small muted row-c">I usually get home at <input type="time" id="tourHomeBase" value="${minToHHMM(state.homeBase??HOME_DEFAULT)}"></label>
      <span class="row-c seg"><button class="ghost mini ${state.homeDays!=="all"?"on":""}" data-days="weekdays">Weekdays</button><button class="ghost mini ${state.homeDays==="all"?"on":""}" data-days="all">Every day</button></span></div>` : ""}`;
  if(step==="look") b.innerHTML = `<h2>Make it yours</h2>
    <p>Pick a background and an accent color. Text, card and clock colors are in ⚙︎ Settings → Colors.</p>
    <div class="big-choice">
      <button class="ghost ${state.bg==="blank"?"on":""}" data-tbg="blank">Blank</button>
      <button class="ghost ${state.bg==="art"?"on":""}" data-tbg="art">Art</button>
      <button class="ghost ${state.bg==="custom"?"on":""}" data-tbg="custom">${state.wall ? "My picture ✓" : "My picture…"}</button></div>
    <div class="row-c wrap"><div class="swatches" id="tourSwatches">${PRESETS.map(c=>`<button style="background:${c}" class="${state.accent===c?"on":""}" data-c="${c}"></button>`).join("")}</div></div>`;
  if(step==="done") b.innerHTML = `<h2>You're set!</h2>
    <p>Want a quick look around? I'll point out each part of Lock In one at a time. It takes about a minute.</p>
    <p class="small">Or start building your schedule right away. You can replay the tour anytime from ⚙︎ Settings.</p>`;
}
function tourReadRows(){
  const step = TOUR_STEPS[tour.step]; if(step!=="classes" && step!=="blocks") return;
  const items = step==="classes" ? tour.classes : tour.cats, key = step==="classes" ? "level" : "kind";
  document.querySelectorAll("#tourBody .tour-row").forEach(r=>{ const it = items[+r.dataset.i]; if(!it) return; it.name = r.querySelector(".tn").value.trim(); it[key] = r.querySelector(".tk").value; });
}
function tourAdd(kind, name, extra){
  name = String(name||"").trim(); if(!name) return;
  tourReadRows();
  const list = kind==="classes" ? tour.classes : tour.cats;
  if(list.some(c=>c.name.toLowerCase()===name.toLowerCase())) return;
  const sug = (kind==="classes" ? CLASS_SUGGEST : CAT_SUGGEST).find(c=>c.name.toLowerCase()===name.toLowerCase());
  list.push(kind==="classes" ? {name, level:(sug||{}).level||"medium", keys:""} : {name, kind:(sug||{}).kind||"study"});
  renderTour();
  const f = document.querySelector(`#tourBody .tour-add[data-kind="${kind}"] input`); if(f && !extra) f.focus();
}
$("tourBody").addEventListener("click", async e=>{
  const t = e.target, step = TOUR_STEPS[tour.step];
  if(t.dataset.add!=null){ tourAdd(step==="classes"?"classes":"cats", t.dataset.add, true); return; }
  if(t.classList.contains("del")){ tourReadRows(); const i = +t.closest(".tour-row").dataset.i; (step==="classes"?tour.classes:tour.cats).splice(i,1); renderTour(); return; }
  if(t.dataset.home){ await setHomeOn(t.dataset.home==="on"); renderTour(); return; }
  if(t.dataset.days){ state.homeDays = t.dataset.days; await save("homeDays"); renderTour(); renderSchedule(); return; }
  if(t.dataset.tbg){ await setBg(t.dataset.tbg); renderTour(); return; }
  if(t.dataset.c){ await setAccent(t.dataset.c); renderTour(); return; }
});
$("tourBody").addEventListener("submit", e=>{ e.preventDefault(); const f = e.target; tourAdd(f.dataset.kind, f.querySelector("input").value); });
$("tourBody").addEventListener("change", async e=>{
  if(e.target.id==="tourHomeBase" && e.target.value){ state.homeBase = hhmmToMin(e.target.value); state.arrival = {}; await save("homeBase"); await save("arrival"); renderSchedule(); }
});
async function finishTour(startAdding){
  tourReadRows();
  state.classes = tour.classes.filter(c=>c.name).map(c=>({name:c.name, level:c.level, keys:c.keys||""}));
  state.categories = tour.cats.filter(c=>c.name);
  state.setupDone = true;
  await save("classes"); await save("categories"); await save("setupDone");
  applyClasses(); renderAll();
  $("setup").classList.add("hidden");
  if(startAdding){
    reveal();
    $("schedule").scrollIntoView({block:"center"});
    openEditor(); if(!document.querySelector("#editRows .edit-row")) $("addRow").click();
    const w = document.querySelector("#editRows .edit-row .ew"); if(w) w.focus();
  } else focusSearch();
}
$("tourNext").onclick = async ()=>{ tourReadRows();
  if(TOUR_STEPS[tour.step]==="done"){ await finishTour(false); if(typeof Guide!=="undefined") setTimeout(()=>Guide.start(), 250); return; }   // then the guided tour
  tour.step++; renderTour(); };
$("tourBack").onclick = ()=>{ tourReadRows(); tour.step = Math.max(0, tour.step-1); renderTour(); };
$("tourSkip").onclick = ()=> finishTour(TOUR_STEPS[tour.step]==="done");   // on the last step this is "Start adding instead"

function renderAll(){ renderNow(); renderSchedule(); renderTasks(); renderReminders(); renderSkills(); renderUpcoming(); renderNotes(); renderWeek(); renderFocus(); }
(async function(){
  await load();
  showHints = !state.hintsSeen;
  migrateOldInstall();
  if(!state.setupDone && !Array.isArray(state.classes)) state.classes = [];     // brand-new: no preset classes, the tour adds yours
  applyClasses(); applyBg(); applyTheme();
  applyAccent(); applyHoleTheme();                                       // black hole colors from your saved choice
  focusSearch();
  sessionFromStorage(await store.get("session"));
  applyAccent(); renderAll(); showTab(["sugg","rem"].includes(state.taskTab) ? state.taskTab : "tasks");
  if(!state.setupDone) openTour();                                       // first time ever: the setup tour
  // Everything that isn't needed to type waits until the page is idle (or you start scrolling):
  // syncing with Google, the heading font, the update check.
  let lateDone = false;
  const late = ()=>{
    if(lateDone) return; lateDone = true;
    const f = document.createElement("link"); f.rel = "stylesheet";
    f.href = "https://fonts.googleapis.com/css2?family=Plus+Jakarta+Sans:wght@500;600;700&display=swap";
    document.head.appendChild(f);
    loadExtras(); checkForUpdate(); syncAll(); processCaptures();
    restoreSchedFromSync().then(()=>{ backupSchedToSync(); autoBackup(); });
  };
  (window.requestIdleCallback || ((fn)=>setTimeout(fn, 800)))(late, {timeout:1500});
  window.addEventListener("scroll", late, {once:true, passive:true});
  // Tabs in the background do nothing: no clock ticks, no syncing. The tab you're looking at does the work,
  // and only one tab syncs at a time (the others just get the new data through storage).
  setInterval(()=>{ if(!document.hidden){ renderNow(); tickTimer(); } }, 1000);
  setInterval(()=>{ if(!document.hidden){ renderSchedule(); if(!calUserMoved) renderUpcoming(); } }, 60e3);
  setInterval(()=>{ if(!document.hidden) syncAll(); }, 3*60e3);
  document.addEventListener("visibilitychange", async ()=>{
    if(document.hidden) return;
    if(staleTab){ staleTab = false; await load(); applyClasses(); applyAccent(); applyTheme(); applyBg(); }
    renderAll(); syncAll();
  });
})();

// Full screen for the black hole / neutron star (or your own scene): button in the card's top-left, Esc or the button again to exit
$("orbitFull").addEventListener("click", e=>{
  e.stopPropagation();
  const card = $("orbitCard");
  if(document.fullscreenElement) document.exitFullscreen().catch(()=>{});
  else (card.requestFullscreen ? card.requestFullscreen() : Promise.reject()).catch(()=>{});
});
document.addEventListener("fullscreenchange", ()=>{
  const on = document.fullscreenElement === $("orbitCard");
  $("orbitCard").classList.toggle("is-full", on);
  $("orbitFull").title = on ? "Exit full screen (Esc)" : "Full screen (Esc to exit)";
  $("orbitCanvas").title = on ? "" : "Click me";                   // no "Click me" tooltip in full screen
});
