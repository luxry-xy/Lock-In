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

let state = { tasks:[], calDone:{}, arrival:{}, templates:{}, dayPlans:{}, sleepLog:[], accent:"#7c9cff", calMode:"month", taskGroup:"class", taskFold:{}, dim:45, lockText:100,
              taskTab:"tasks", reminders:[], calEnds:{}, calTitles:{}, autoBackup:true, calMoves:{}, moveQueue:[], nstar:"both", space:null, mode:"dark", themeLight:{}, holeTheme:false, hole:null, sceneTint:false, doneQueue:[], calDeleted:{}, doneCatchUp:false, projects:[], reviews:[],  homeOn:null, homeBase:960, homeDays:"weekdays", focusLog:{}, blockSite:false, lockArt:true, lockArtPick:"same", bg:"art", wall:"", wallDim:35, wallBw:false, theme:{}, googleSuggest:true, hintsSeen:false, setupDone:false, categories:null, focusMin:25, notes:"", noteList:[], searchHist:[], dueItems:[], classes:null, classesBase:null, noClasses:false, skills:[], tasksUrl:"", gtasks:null, gtasksAt:0, gtasksError:"",
              todoUrl:"", todoCache:null, todoAt:0, todoError:"", todoDone:{},
              icalUrls:[], calCache:null, calFetchedAt:0, calError:"", recoHidden:{}, layout:null, prepOff:{}, prepPlans:{}, prepKinds:{}, prepTab:"tests", projKinds:[], mailOn:false, mailKey:"", mail:null, mailDays:7, mailSeen:{}, mailGroups:null, mailGroupsV:0, mailOpen:{}, fileNotes:[], fileSeen:{}, filesAt:0, fileChecks:{}, fileOpen:{}, filesV:0, fileHidden:{}, fileGroupsOff:{}, clubOpen:{}, favColor:"accent", subs:[], lockedLog:{}, lockedCourseIdx:{}, testsGone:{}, balanceOn:true, bedtime:1380, studyCap:150, balanceAdj:1, balanceHeavy:0, balanceAt:"", dayLog:{}, srOn:true, canvasOn:false, canvasUrl:"", canvasNames:null, canvasItems:[], canvasAt:0, canvasError:"", scriptV:0, gtDoneIds:[], todoMoved:false, gtToday:true, gtSeen:{}, canvasToTasks:true, gtMovedAt:{}, canvasKeep:{} };
// your block list, check-ins when a block ends, "10 more min" pushes, auto breaks, auto-schedule new tasks, checklist blocks
Object.assign(state, {blockList:[], checks:{}, pushes:{}, autoBreaks:true, autoSched:true, schedCompact:true, routines:null, routineDone:{}});
// mistake log, honest time guesses, Sunday recap, school breaks (plus.js)
Object.assign(state, {missOn:true, mistakes:[], guessOn:true, timeLog:[], timeSpent:{}, recapOn:true, recapDay:0, recapSeen:"", schoolBreaks:[], breakPlan:null, breakCap:60});
// easy start (start.js)
Object.assign(state, {easyOn:true, easyMin:5});
// Default or Advanced mode ("" = not picked yet, so it starts in Default)
Object.assign(state, {uiMode:""});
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
const homeActive = (dow, dk)=> !!state.homeOn && !(dk && breakOn(dk)) && (state.homeDays==="all" || isSchoolDay(dow));
const homeBase = ()=> dayMin(state.homeBase ?? HOME_DEFAULT);

// ===== one-time hints: the gray "how to" text only shows the first time someone opens Lock In =====
let showHints = true;                                     // set once saved state loads (see boot)
const hint = (html, cls="muted small")=> showHints ? `<li class="${cls}">${html}</li>` : "";
// When you're home and can study on a day: the "Got home at" slider (today) or your usual time.
// School days always have one; other days only if Got home at is on for every day. null = no limit.
function homeFloor(dk){
  if(breakOn(dk)) return null;                                                   // no school: you're home all day
  const [y,m,d] = dk.split("-").map(Number), dow = new Date(y,m-1,d).getDay();
  if(!homeActive(dow) && !isSchoolDay(dow)) return null;
  return (state.arrival||{})[dk] ?? homeBase();
}
// Test study sessions start when you get home: the first open spot from then on (after anything else you've timed),
// one after another in order. Regular blocks make room for them like they do for any timed task.
function homeSlot(dk, len, skip){
  const lo = homeFloor(dk); if(lo==null) return null;
  let s = lo, hit;
  if(dk===logical().dk) s = Math.max(s, Math.ceil((logical().mins+5)/5)*5);       // not in the past
  const gap = t=> breaksOn() && t.to - t.from >= 25 ? BREAK_LEN : 0;           // a short break after a real session, not back to back
  while((hit = state.tasks.find(t=>t!==skip && !t.done && t.date===dk && t.from!=null && s < t.to + gap(t) && s+len > t.from))) s = hit.to + gap(hit);
  if(s + len > studyEnd()) return null;                                         // past your bedtime goal: let findSlotOn pick a better spot (it can still go late)
  return {s, e:s+len};
}
// a test study session whose time Lock In picks (not one you set yourself)
const autoTimed = t=> t.prepFor && !t.done && t.from!=null && !t.fixedTime && !t.timeSet;
// Sessions put before you got home (or before the slider's new time) move to right when you get home.
// moved = the slider just moved from this time: today's sessions that started from there follow it.
function fixPrepTimes(moved){
  const {dk:today, mins:now} = logical(); let n = 0;
  const list = state.tasks.filter(t=>autoTimed(t) && t.date>=today).sort((a,b)=>a.date<b.date?-1:a.date>b.date?1:a.from-b.from);
  const redo = list.filter(t=>{ const lo = homeFloor(t.date); if(lo==null) return false;
    return t.from < lo || moved!=null && t.date===today && t.from >= moved && t.from >= now; });
  redo.forEach(t=>{ t._len = t.to - t.from; t.from = t.to = null; });
  for(const t of redo){ const slot = homeSlot(t.date, t._len, t) || findSlotOn(t.date, t._len, taskClass(t)); t.from = slot ? slot.s : null; t.to = slot ? slot.e : null; delete t._len; n++; }
  return n;
}

// ===== Balance: work smarter, finish earlier =====
// Sleep isn't spare study time, but sometimes an assignment just has to get done. With Balance on (Settings → Planner →
// Bedtime and balance), bedtime is a goal, not a wall: Lock In tries to fit work before a wind-down window before bed
// (and outside your free time) first, and only when there's no room there does it plan later, like it used to. It also
// keeps each day to an amount you can actually finish. When there's more than that, the work that can wait is what moves: to the earliest day with
// room that's still before its deadline. If you keep ending up overloaded, it plans a bit less per day (balanceLearn).
const BED_DEFAULT = 23*60;                               // 11 pm (times after midnight count as the same night, see dayMin)
const WIND_DOWN = 45;                                    // nothing new starts in the last 45 min before bed
const CAP_DEFAULT = 150;                                 // 2 hr 30 of planned work a day
const MAX_SESSION = 45;                                  // test study sessions Lock In picks stay focused: 45 min tops
const balanceOn = ()=> state.balanceOn !== false;
const bedMin = ()=> dayMin(state.bedtime ?? BED_DEFAULT);
const studyEnd = ()=> balanceOn() ? bedMin() - WIND_DOWN : 23*60+30;     // the goal: study done by here
// the real limit when there's no room before the goal (it used to be 11:30 pm; never earlier than that, up to an hour past bed)
const lateEnd = ()=> balanceOn() ? Math.max(23*60+30, bedMin() + 60) : 23*60+30;
// the most work Lock In plans for one day: your setting, a bit less after a run of overloaded days
function capFor(dk){ const off = breakOn(dk || logical().dk), c = off ? Math.min(state.breakCap || 60, state.studyCap || CAP_DEFAULT) : state.studyCap || CAP_DEFAULT, a = balanceOn() ? (state.balanceAdj || 1) : 1; return Math.max(off ? 30 : 60, Math.round(c*a/15)*15); }
const taskLen = t=> t.from!=null && t.to!=null ? Math.max(5, t.to - t.from) : (t.est || 30);
const notStudy = b=> b.kind==="free" || b.kind==="rest" || b.kind==="routine" || b.subj==="Other";   // free time, breaks, dinner, practice, clubs…
// when a task is really due: its test, project step or calendar item. null = no deadline Lock In knows about
function dueIndex(){
  return memoPass("dueIdx", ()=>{ const byKey = new Map(), byName = new Map();
    for(const x of upcomingItems(true)){ if(!x.date) continue; const k = ymd(x.date); byKey.set(x.key, k); const n = norm(x.title); if(!byName.has(n)) byName.set(n, k); }
    return {byKey, byName}; });
}
function dueOf(t){
  const {byKey, byName} = dueIndex(), u = String(t.recoUid || "");
  if(t.prepFor) return byKey.get(t.prepFor) || null;
  if(t.projFor){ const p = (state.projects||[]).find(x=>x.id===t.projFor); if(!p) return null; const s = p.steps.find(s=>!s.done); return s ? s.date : p.due || null; }
  if(u.startsWith("p|")){ const [,id,i] = u.split("|"); const p = (state.projects||[]).find(x=>x.id===id); return p && p.steps[+i] ? p.steps[+i].date : null; }
  if(/^[rfm]\|/.test(u)) return null;
  return (u && byKey.get(u)) || byName.get(norm(t.text)) || null;
}
// days of slack: 0 = has to happen today (due by tomorrow, or a time you picked yourself), more = could move
function slackOf(t, dk){
  if(t.timeSet || t.fixedTime) return 0;
  const due = dueOf(t);
  if(due) return Math.max(0, daysBetween(dk, due) - 1);
  if(/^[rfm]\|/.test(t.recoUid||"")) return 2;                          // a review can slide a day or two
  return 1;                                                              // you put it on today, but nothing says it's due tomorrow
}
// how much it matters: tests and big classes first, then the rest
function weightOf(t){ const lv = {big:3, medium:2, minor:1, club:1}[levelOf(t.subject)] || 1; return lv + (t.prepFor || isTestTitle(t.text) ? 1 : 0); }
// time you can study on a day, from when you're home until wind-down, minus free time, breaks, dinner and practice in your schedule
let dayCache = null;                                   // per todayPlan run: other days' room and load, worked out once
function availOn(dk, from){
  if(dayCache && from==null && dayCache.av.has(dk)) return dayCache.av.get(dk);
  const v = availOnRaw(dk, from); if(dayCache && from==null) dayCache.av.set(dk, v); return v;
}
function availOnRaw(dk, from){
  const today = dk===logical().dk, end = today ? lateEnd() : studyEnd();       // today you can still push late if you need to; other days aim for bedtime
  const start = Math.max(from ?? 0, homeFloor(dk) ?? 9*60);
  let n = Math.max(0, end - start);
  const blocks = today ? todaysBlocks(true) : (()=>{ const [y,m,d] = dk.split("-").map(Number);
    return baseBlocks(dk, new Date(y,m-1,d).getDay()).map(b=>{ const s = dayMin(hhmmToMin(b.s)); let e = dayMin(hhmmToMin(b.e)); if(e<=s) e+=1440; return {s, e, subj:b.subj, kind:KIND(b.subj)}; }); })();
  for(const b of blocks) if(notStudy(b)) n -= Math.max(0, Math.min(b.e, end) - Math.max(b.s, start));
  return Math.max(0, n);
}
function plannedOn(dk){
  if(dayCache){ if(!dayCache.load){ dayCache.load = new Map(); for(const t of state.tasks) if(!t.done) dayCache.load.set(t.date, (dayCache.load.get(t.date)||0) + taskLen(t)); } return dayCache.load.get(dk) || 0; }
  return state.tasks.filter(t=>!t.done && t.date===dk).reduce((n,t)=>n+taskLen(t), 0);
}
// the best other day for something that can wait: the earliest day with room before it's due (else the lightest one)
function waitDay(t, len, dk, extra){
  const due = dueOf(t), last = due ? addDays(due, -1) : addDays(dk, 3);
  let best = null, bestLoad = 1e9;
  for(let k = addDays(dk, 1), i = 0; k <= last && i < 10; k = addDays(k, 1), i++){
    const room = Math.min(capFor(k), availOn(k)), load = plannedOn(k) + (extra[k] || 0);
    if(load + len <= room) return k;
    if(room > 0 && load - room < bestLoad){ best = k; bestLoad = load - room; }
  }
  return best;
}
// Today's plan: what fits, what can wait, and whether you're done
function todayPlan(){
  return memoPass("plan", ()=>{ dayCache = {av:new Map()}; try{ return todayPlanRaw(); } finally{ dayCache = null; } });
}
function todayPlanRaw(){
  {
    const {dk, mins} = logical(), end = studyEnd(), bed = bedMin();
    const open = state.tasks.filter(t=>!t.done && t.date<=dk);
    const doneToday = state.tasks.filter(t=>t.done && t.doneOn===dk);
    const doneMin = doneToday.reduce((n,t)=>n+taskLen(t), 0);
    const avail = availOn(dk, mins), budget = Math.max(0, Math.min(capFor() - doneMin, avail));
    const starters = starterIds(dk);                                            // kept getting pushed: today it's a short start, and it stays (start.js)
    const ranked = open.map(t=>{ const st = starters.has(t.id); return {t, st, slack:slackOf(t, dk), w:weightOf(t), len:st && !(t.from!=null && t.date===dk && t.starter) ? STARTER_LEN : taskLen(t)}; })
      .sort((a,b)=>a.slack-b.slack || b.st-a.st || b.w-a.w || a.len-b.len);
    let used = 0; const keep = [], wait = [];
    for(const x of ranked){ if(x.slack<=0 || x.st || used + x.len <= budget){ keep.push(x); used += x.len; } else wait.push(x); }
    const extra = {};
    for(const x of wait){ x.to = waitDay(x.t, x.len, dk, extra); if(x.to) extra[x.to] = (extra[x.to]||0) + x.len; }
    const moveable = wait.filter(x=>x.to);
    for(const x of wait.filter(x=>!x.to)){ keep.push(x); used += x.len; }  // no room before it's due: it stays today
    // about when you'd be done: work through today's study time from now, skipping free time and breaks
    const rest = todaysBlocks(true).filter(b=>notStudy(b) && b.e <= end);          // past wind-down, free time doesn't push it later
    let at = Math.max(mins, homeFloor(dk) ?? mins), left = used - keep.filter(x=>x.t.from!=null && x.t.date===dk).reduce((n,x)=>n+x.len, 0), guard = 0;
    while(left > 0 && guard++ < 400){ const r = rest.find(b=>at>=b.s && at<b.e); if(r){ at = r.e; continue; } at += 5; left -= 5; }
    const timedEnd = Math.max(0, ...keep.filter(x=>x.t.from!=null && x.t.date===dk && x.t.to > mins).map(x=>x.t.to));
    const finish = used ? Math.max(at, timedEnd) : null;
    return {dk, mins, end, bed, cap:capFor(), budget, avail, used, doneMin, keep, wait:moveable, waitIds:new Set(moveable.map(x=>x.t.id)),
      must:keep.filter(x=>x.slack<=0), late: mins >= end, done: !open.length && doneToday.length>0, finish, tight: finish!=null && finish > end};
  }
}
// move things that can wait to their day (one, or all of them); Undo puts them back
async function moveWaiting(ids){
  const p = todayPlan(), list = p.wait.filter(x=>!ids || ids.includes(x.t.id));
  if(!list.length) return;
  const old = list.map(x=>({t:x.t, date:x.t.date, from:x.t.from, to:x.t.to}));
  for(const x of list){ const t = x.t; t.date = x.to; t.slips = (t.slips||0) + 1;
    if(t.from!=null){ const s = autoTimed(t) ? (homeSlot(x.to, x.len, t) || findSlotOn(x.to, x.len, taskClass(t))) : null; t.from = s ? s.s : null; t.to = s ? s.e : null; } }
  const log = state.dayLog = {...(state.dayLog||{})}; log[p.dk] = {...(log[p.dk]||{}), moved:((log[p.dk]||{}).moved||0) + list.length};
  await save("tasks"); await save("dayLog"); renderAll();
  const days = [...new Set(list.map(x=>shortDay(x.to).split(",")[0]))].join(", ");
  toast(list.length===1 ? `Moved to ${shortDay(list[0].to)}` : `Moved ${list.length} to ${days}`, list.length===1 ? esc(list[0].t.text) : "Each one is still before its due date.", async ()=>{
    for(const o of old){ o.t.slips = Math.max(0, (o.t.slips||0) - 1); o.t.date = o.date; o.t.from = o.from; o.t.to = o.to; }
    log[p.dk].moved = Math.max(0, (log[p.dk].moved||0) - list.length); await save("tasks"); await save("dayLog"); renderAll(); });
}
// Learns from how your days actually went (once a day): days where work got left over, a lot had to move, you went to
// bed well past your bedtime, or way more was planned than fits count as heavy. 3+ heavy days in the last week →
// plan 10% less per day (down to 70%) and start test prep a day earlier; a week with none → back up 10%.
function balanceLearn(){
  const {dk} = logical(); if(!balanceOn() || state.balanceAt===dk) return false;
  const log = {...(state.dayLog||{})}, bedLate = bedMin() + 30;
  for(let i=7; i>=1; i--){
    const k = addDays(dk, -i); if(log[k] && log[k].f) continue;
    const mine = state.tasks.filter(t=>t.date===k || (t.done && t.doneOn===k));
    const late = (state.sleepLog||[]).some(ts=>{ const L = logical(ts); return L.dk===k && L.mins > bedLate; });
    if(!mine.length && !late && !log[k]) continue;
    log[k] = {...(log[k]||{}), f:1, plan:mine.reduce((n,t)=>n+taskLen(t), 0), left:mine.filter(t=>!t.done && t.date===k).length, late:late?1:0};
  }
  for(const k of Object.keys(log)) if(k < addDays(dk, -30)) delete log[k];
  const week = Object.entries(log).filter(([k,e])=>k >= addDays(dk,-7) && k < dk && e.f).map(([,e])=>e);
  const heavy = week.filter(e=>e.left>=2 || e.late || (e.moved||0)>=2 || e.plan > capFor()*1.25).length;
  let adj = state.balanceAdj || 1;
  if(heavy >= 3) adj = Math.max(.7, adj - .1); else if(heavy===0 && week.length>=4) adj = Math.min(1, adj + .1);
  state.dayLog = log; state.balanceAdj = Math.round(adj*100)/100; state.balanceHeavy = heavy; state.balanceAt = dk;
  save("dayLog"); save("balanceAdj"); save("balanceHeavy"); save("balanceAt");
  return true;
}
// Lock in: sessions keep their full length near bedtime (bedtime is a goal, not a wall); lockBedNote just mentions it
function bedCap(min){ return min; }

// ===== Checklist blocks ("Daily routine"): one schedule block that's a short list you check off each day =====
// Made in Settings → Planner → Checklist blocks. A block's type is "routine:<id>". What's checked is saved per day
// (state.routineDone[day][id] = [item names]), so it starts fresh every morning.
const DEFAULT_ROUTINES = [{id:"daily", name:"Daily routine", items:["Read","Exercise","Pack my bag"]}];
const routines = ()=> state.routines || DEFAULT_ROUTINES;
const rtOpen = new Set();           // checklist blocks start closed; clicking one shows its things (until the page reloads)
const routineOf = subj=> typeof subj==="string" && subj.startsWith("routine:") ? routines().find(r=>r.id===subj.slice(8)) || null : null;
const routineDoneList = (r, dk)=> (((state.routineDone||{})[dk]||{})[r.id]) || [];
const routineLeft = (r, dk)=> r.items.filter(x=>!routineDoneList(r, dk).includes(x));
function routineTip(subj){
  const r = routineOf(subj); if(!r) return "";
  const left = routineLeft(r, logical().dk);
  return !r.items.length ? "This list is empty. Add things to it in Settings → Planner." : left.length ? `Still to do: ${left.join(", ")}. Click it in Schedule to check things off.` : "All done for today.";
}
async function toggleRoutineItem(r, item, dk){
  const keep = addDays(dk, -7);
  state.routineDone = Object.fromEntries(Object.entries(state.routineDone||{}).filter(([k])=>k >= keep));
  const day = state.routineDone[dk] = state.routineDone[dk] || {};
  const list = day[r.id] = (day[r.id] || []).filter(x=>r.items.includes(x));
  const i = list.indexOf(item); if(i>=0) list.splice(i, 1); else list.push(item);
  await save("routineDone");
  return i < 0;
}
// Click a checklist block: its list in the same glass pop-up as a task, with a box for each thing
function openRoutinePop(anchor, r){
  closeTaskPop(true);
  const dk = logical().dk;
  const pop = document.createElement("div"); pop.className = "task-pop rt-pop"; pop.id = "taskPop"; pop.setAttribute("role","dialog"); pop.dataset.rt = r.id;
  const left = routineLeft(r, dk);
  const count = ()=>{ const l = routineLeft(r, dk).length; return l ? `${r.items.length - l} of ${r.items.length} done` : "All done today"; };
  pop.innerHTML = `
    <div class="tp-tags"><span class="tp-tag soft rt-count">${count()}</span></div>
    <div class="tp-title">${esc(r.name)}</div>
    <div class="rt-list">${r.items.length ? r.items.map((x,i)=>`<label class="rt-item ${left.includes(x)?"":"done"}"><input type="checkbox" data-i="${i}" ${left.includes(x)?"":"checked"}><span>${esc(x)}</span></label>`).join("") : `<div class="small muted">Nothing on this list yet.</div>`}</div>
    <div class="tp-actions"><button class="ghost mini rt-edit">Edit list</button><button class="primary mini tp-close">Close</button></div>`;
  document.body.appendChild(pop);
  anchor.classList.add("tp-from"); pop._anchor = anchor;
  placeTaskPop(pop); requestAnimationFrame(()=>pop.classList.add("open"));
  pop.querySelector(".tp-close").onclick = ()=>closeTaskPop();
  pop.querySelector(".rt-edit").onclick = ()=>{ closeTaskPop(true); openSettings("rtRows"); };
  pop.querySelector(".rt-list").addEventListener("change", async e=>{
    const cb = e.target.closest("input[data-i]"); if(!cb) return;
    const item = r.items[+cb.dataset.i];
    await toggleRoutineItem(r, item, dk);
    cb.closest(".rt-item").classList.toggle("done", cb.checked);
    pop.querySelector(".rt-count").textContent = count();
    renderSchedule(); renderNow();
    if(cb.checked && !routineLeft(r, dk).length) toast(`${esc(r.name)}: all done`, "Nice. It resets tomorrow.");
  });
}

// ===== schedule =====
function baseBlocks(dk, dow){
  return (state.dayPlans[dk] || breakBlocks(dk, dow) || state.templates[dow] || defaultBlocks(dow)).map(b=>({...b}));
}
// ===== class blocks that fit your workload =====
// How much a class has going on: its open tasks today, plus anything due for it in the next 3 days (tests count double)
function classLoad(subj, dk){
  let n = state.tasks.filter(t=>!t.done && t.subject===subj && !t.prepFor && (t.date===dk || t.date<dk)).length;
  const soon = addDays(dk, 3);
  for(const x of upcomingItems()){ if(!x.date) continue; const k = ymd(x.date); if(k < dk || k > soon || detectSubject(x.title)!==subj) continue; n += isTestTitle(x.title) ? 2 : 1; }
  return n;
}
const ADAPT = [[0, .7], [2, .85]];                      // load 0 → 70% of the block, 1-2 → 85%, 3+ → all of it
const LATER_RX = /\bskills?\b/i;                       // nice-to-have blocks that move to the end of a busy day
function busyMinutes(dk){
  return state.tasks.filter(t=>!t.done && (t.date===dk || (t.date<dk && t.from==null))).reduce((n,t)=>n + (t.from!=null ? t.to-t.from : 30), 0);
}
function adaptClassBlocks(blocks, dk){
  const busy = busyMinutes(dk) >= 60, later = [];
  let prevOrig = null, prevNew = null;
  for(const b of blocks){
    const os = b.s, oe = b.e, len = oe - os;
    if(busy && LATER_RX.test(b.what) && b.kind!=="task"){ later.push(b); if(prevOrig===os) prevOrig = oe; continue; }   // its time goes to what's after it
    if(prevOrig!=null && os===prevOrig && prevNew < os){ b.s = prevNew; b.e = b.s + len; }   // slide up into time that was freed
    if(CLASSES.some(c=>c.name===b.subj) && len >= 20){
      const load = classLoad(b.subj, dk), f = load===0 ? ADAPT[0][1] : load<=ADAPT[1][0] ? ADAPT[1][1] : 1;
      const nl = Math.max(15, Math.round(len*f/5)*5);
      if(nl < len){ b.full = len; b.note = `Shorter: ${load ? "not much" : "nothing"} due`; b.e = b.s + nl; }
    }
    prevOrig = oe; prevNew = b.e;
  }
  if(!later.length) return;
  // put them after the last real block (before Free time / Shutdown), and nudge anything after that back
  const rest = blocks.filter(b=>!later.includes(b));
  const work = rest.filter(b=>!["free","rest"].includes(KIND(b.subj)));
  let at = work.length ? Math.max(...work.map(b=>b.e)) : (rest.length ? rest[rest.length-1].e : 20*60);
  for(const b of later){ const len = b.e - b.s; b.s = at; b.e = at + len; at = b.e; b.note = "Moved to the end: busy day"; }
  const from = later[0].s;
  for(const b of rest.filter(b=>!work.includes(b) && b.e > from).sort((a,c)=>a.s-c.s)){
    if(b.s < at){ const len = b.e - b.s; b.s = at; b.e = at + len; }
    at = Math.max(at, b.e);
  }
  blocks.sort((a,c)=>a.s-c.s);
}
// a block for any kind of work: one of your Study block types (or the old Homework / Flex)
const isWorkBlk = subj=> (catOf(subj)||{}).kind==="study" || ["Homework","Flex"].includes(subj);
// a session's class (null if it's not one of your classes)
const taskClass = t=> t && t.subject && CLASSES.some(c=>c.name===t.subject) ? t.subject : null;
// dkIn: another day's schedule (the Schedule card's day strip): same blocks, classes and timed tasks/test study for that day,
// with its untimed tasks queued into blocks. Nothing is "now" or past on a day ahead, and there are no check-ins or pushes.
function todaysBlocks(base, dkIn){
  const L0 = logical(), ahead = !!dkIn && dkIn !== L0.dk;
  const dk = ahead ? dkIn : L0.dk, dow = ahead ? dowOf(dk) : L0.dow;
  let blocks = baseBlocks(dk, dow).map((b,i)=>{
    let s = dayMin(hhmmToMin(b.s)), e = dayMin(hhmmToMin(b.e));
    if(e<=s) e+=1440;
    return {s, e, what:b.what, subj:b.subj, kind:KIND(b.subj), src:i, ts:s};
  });
  if(homeActive(dow, dk)){
    const base = homeBase(), delta = (state.arrival[dk] ?? base) - base;
    blocks.forEach(b=>{ if(b.s>=base){ b.s+=delta; b.e+=delta; } });
  }
  blocks.forEach(b=>{ b.off = b.s - b.ts; });            // how far "Got home at" shifted it (for dragging)
  blocks.sort((a,b)=>a.s-b.s);
  // Label "Big class" blocks with your Big classes — whichever has something coming up first
  const order = bigClassOrder(); let bi = 0;
  blocks.forEach(b=>{ if(b.subj==="Big class"){ const s = order[bi++ % order.length]; b.subj = s; b.what = `${b.what}: ${s}`; b.big = true; } });
  if(state.adaptBlocks !== false) adaptClassBlocks(blocks, dk);
  if(base) return blocks.filter(b=>b.e-b.s>=5);
  // Timed tasks take over their slot; overlapping blocks get trimmed around them.
  const timed = state.tasks.filter(t=>t.date===dk && t.from!=null).map(t=>({s:t.from, e:t.to, what:t.text, subj:t.subject, kind:"task", task:t}));
  // Class blocks move around your other work: a session for another class (or no class) pushes the class block
  // to the closest open spot before or after it, keeping its length. Its own class's sessions just use its time.
  const nowM0 = ahead ? 0 : logical().mins;
  const isCls = b=> CLASSES.some(c=>c.name===b.subj);
  const placed = [];
  for(const c of blocks.filter(isCls)){
    const L = c.e - c.s;
    const walls = timed.filter(t=>taskClass(t.task)!==c.subj).concat(placed);
    const clash = s=> walls.filter(w=>s < w.e && s+L > w.s);
    if(clash(c.s).length){
      let a = c.s, n = 0, h; while(n++<30 && (h = clash(a)).length) a = Math.max(...h.map(w=>w.e));               // later
      let b = c.s; n = 0; while(n++<30 && (h = clash(b)).length) b = Math.min(...h.map(w=>w.s)) - L;               // earlier
      const ok = b >= Math.max(nowM0, c.s - 180, homeFloor(dk) ?? 0) && !clash(b).length;   // never before you get home
      const ns = ok && (c.s - b) < (a - c.s) ? b : a;
      c.s = ns; c.e = ns + L; c.note = (c.note ? c.note + " · " : "") + "moved for other work"; c.moved = true;
    }
    placed.push({s:c.s, e:c.e});
  }
  // a class block that moved bumps the regular blocks it landed on back (they keep their length, the rest follow)
  if(blocks.some(b=>isCls(b) && b.moved)){
    const cls = blocks.filter(isCls), out = [...cls];
    let end = -1;
    for(let b of blocks.filter(b=>!isCls(b)).sort((a,c)=>a.s-c.s)){
      const L = b.e - b.s; let st = Math.max(b.s, end), h, n = 0;
      while(n++<30 && (h = cls.find(c=>st < c.e && st+L > c.s))){
        if(h.s > st && h.s - st >= 10 && st===b.s){ out.push({...b, e:h.s}); const left = L-(h.s-st); st = h.e; if(left<5){ st = -1; break; } b = {...b, s:st, e:st+left}; continue; }
        st = h.e;
      }
      if(st < 0) continue;
      const nb = {...b, s:st, e:st + (b.e - b.s)}; out.push(nb); end = nb.e;
    }
    blocks = out.sort((a,c)=>a.s-c.s);
  }
  for(const t of timed){
    const next = [];
    for(const b of blocks){
      if(b.e<=t.s || b.s>=t.e){ next.push(b); continue; }
      if(b.s < t.s) next.push({...b, e:t.s});
      if(b.e > t.e) next.push({...b, s:t.e});
    }
    blocks = next;
  }
  blocks = blocks.filter(b=>b.e-b.s>=5).concat(timed).sort((a,b)=>a.s-b.s);
  if(breaksOn()) blocks = addBreaks(blocks);
  if(!ahead) blocks = applyPushes(blocks, dk);
  // Tasks without a time go into the next block that fits: same class first, then your study block types, then any non-break block
  const nowM = ahead ? 0 : logical().mins;
  const waiting = !ahead && balanceOn() ? todayPlan().waitIds : new Set(), endM = studyEnd();      // things that can wait don't take today's time
  const open = state.tasks.filter(t=>!t.done && t.from==null && (ahead ? t.date===dk : (t.date===dk || t.date<dk)) && !waiting.has(t.id));
  const pick = (t, fits)=> blocks.find(b=>fits(b) && b.subj===t.subject)
           || blocks.find(b=>fits(b) && ((catOf(b.subj)||{}).kind==="study" || ["Homework","Flex"].includes(b.subj)))
           || blocks.find(b=>fits(b) && !["rest","free","task","routine"].includes(b.kind) && !CLASSES.some(c=>c.name===b.subj));   // never in another class's time
  for(const t of open){
    const live = b=> b.kind!=="task" && (ahead || b.e > nowM || checkOpen(b, nowM, dk));      // a block that's checking in keeps its tasks for those 2 min
    const b = pick(t, b=> live(b) && b.s < endM) || pick(t, live);    // before your bedtime goal if it can, later if it has to
    if(b) (b.queue = b.queue || []).push(t);
  }
  return blocks;
}
// ===== Breaks and check-ins =====
// Back-to-back study gets a short break about every 50 min (Settings → Planner → Breaks). When a study block ends,
// the Right now card doesn't jump straight to the next thing: for 2 min it asks how it went (done / 10 more min /
// didn't get to it), and if you don't answer it just moves along.
const BREAK_AFTER = 50, BREAK_LEN = 10, CHECK_MIN = 2, CHECK_LATE = 30, EXTRA_MIN = 10;
const breaksOn = ()=> state.autoBreaks !== false;
const isStudyBlk = b=> !!b && (b.kind==="task" || (!notStudy(b) && b.subj!=="Shutdown"));
const blkKey = b=> b.task ? "t:"+b.task.id : b.src!=null ? "b:"+b.src : null;
const brk = (s, e)=> ({s, e, what:"Break", subj:"Break", kind:"rest", auto:true, note:"stand up, water, no scrolling"});
function addBreaks(blocks){
  const out = [], canCut = b=> b.kind!=="task";               // a task's time stays exactly what it is
  let run = 0, last = null;
  for(let b of blocks){
    if(!isStudyBlk(b)){ out.push(b); if(b.e - b.s >= 5) run = 0; last = b.e; continue; }
    if(last==null || b.s - last >= 5) run = 0;                // a real gap already is a break
    if(run >= BREAK_AFTER - 10 || (run >= 25 && run + (b.e - b.s) > BREAK_AFTER + 10)){   // been going a while: breathe before this one
      const p = out[out.length-1];
      if(canCut(b) && b.e - b.s >= 25){ out.push(brk(b.s, b.s + BREAK_LEN)); b = {...b, s:b.s + BREAK_LEN}; run = 0; }
      else if(p && isStudyBlk(p) && canCut(p) && p.e - p.s >= 25 && p.e >= b.s - 1){ p.e -= BREAK_LEN; out.push(brk(p.e, p.e + BREAK_LEN)); run = 0; }
    }
    while(canCut(b) && run + (b.e - b.s) > BREAK_AFTER + 20){  // one long block: a break inside it
      const cut = b.s + Math.max(15, BREAK_AFTER - run);
      if(cut - b.s < 20 || b.e - (cut + BREAK_LEN) < 20) break;
      out.push({...b, e:cut, part:true}, brk(cut, cut + BREAK_LEN)); b = {...b, s:cut + BREAK_LEN}; run = 0;
    }
    out.push(b); run += b.e - b.s; last = b.e;
  }
  return out;
}
// "10 more min": the block runs longer and the rest of today's blocks slide back (timed tasks stay put; blocks go around them)
function applyPushes(blocks, dk){
  const ps = (state.pushes||{})[dk]; if(!ps || !ps.length) return blocks;
  for(const p of ps){
    for(const b of blocks){
      if(b.kind==="task") continue;
      if(blkKey(b)===p.k && Math.abs(b.e - p.at) < 1){ b.e += p.by; b.more = (b.more||0) + p.by; }
      else if(b.s >= p.at - 0.5){ b.s += p.by; b.e += p.by; }
    }
  }
  let out = blocks;
  for(const t of blocks.filter(b=>b.kind==="task")){
    const next = [];
    for(const b of out){
      if(b===t || b.kind==="task" || b.e<=t.s || b.s>=t.e){ next.push(b); continue; }
      if(b.s < t.s) next.push({...b, e:t.s});
      if(b.e > t.e) next.push({...b, s:t.e});
    }
    out = next;
  }
  return out.filter(b=>b.e-b.s>=5).sort((a,b)=>a.s-b.s);
}
// a study block that just ended and hasn't been answered: open for 2 min from when you first see it (up to 30 min after it ends)
function checkOpen(b, mins, dk){
  if(!isStudyBlk(b) || b.part || b.e - b.s < 15 || b.e > mins || mins >= b.e + CHECK_LATE) return false;
  if(b.task && b.task.done) return false;
  const k = blkKey(b); if(!k) return false;
  const c = (state.checks||{})[dk] || {};
  if(c[k]) return false;
  return c["~"+k]==null || mins < c["~"+k] + CHECK_MIN;
}
function pendingCheck(blocks, mins){
  const {dk} = logical();
  const b = blocks.filter(x=>checkOpen(x, mins, dk)).pop(); if(!b) return null;
  const tasks = b.task ? [b.task] : (b.queue||[]);
  if(tasks.length && tasks.every(t=>t.done)) return null;     // already checked off: nothing to ask
  // did you touch it? the timer ran during it, something got checked off, or the timer's going now
  const segs = ((state.focusLog||{})[dk]||{}).seg || [];
  const timed = segs.some(([a, z])=> a < b.e && z > b.s);
  const ticked = state.tasks.some(t=>t.done && t.doneOn===dk && t.doneAt!=null && t.doneAt >= b.s && t.doneAt <= b.e + 1);
  return {b, k:blkKey(b), tasks, touched: timed || ticked || timer.running};
}
async function answerCheck(how){
  const {dk, mins} = logical(), {blocks} = currentBlock(), pc = pendingCheck(blocks, mins); if(!pc) return;
  state.checks = Object.fromEntries(Object.entries(state.checks||{}).filter(([k])=>k >= addDays(dk, -3)));
  const c = state.checks[dk] = state.checks[dk] || {};
  c[pc.k] = how;
  const open = pc.tasks.filter(t=>!t.done);
  if(how==="now"){ await save("checks"); return easyStart(open[0]); }
  if(how==="later" && !pc.touched) for(const t of open) t.dodged = (t.dodged||0) + 1;         // start.js: twice and it comes back as a short starter
  if(how==="done"){
    for(const t of open){ t.done = true; t.doneOn = dk; t.doneAt = mins; noteTime(t); if(t.recoUid) await finishSuggestion(t.recoUid); await syncTaskDone(t); }
    await save("tasks"); await save("checks"); renderAll();
    toast(open.length ? `Checked off ${open.length===1 ? "“"+open[0].text+"”" : open.length+" tasks"}` : `Nice, ${pc.b.what} done`, nextLine());
  } else if(how==="more"){
    delete c[pc.k];                                            // it'll ask again when the extra time is up
    if(pc.b.task){
      const t = pc.b.task, old = t.to; if(t.planLen==null) t.planLen = t.to - t.from; t.to += EXTRA_MIN; let end = t.to;
      for(const x of state.tasks.filter(x=>x!==t && !x.done && x.date===dk && x.from!=null && x.from >= old - 0.5).sort((a,c)=>a.from-c.from)){
        if(x.from >= end) break;
        if(x.timeSet || x.fixedTime) continue;                   // a time you picked yourself stays put
        const by = end - x.from; x.from += by; x.to += by; end = x.to;   // what was right after it slides back
      }
      await save("tasks");
    } else {
      state.pushes = Object.fromEntries(Object.entries(state.pushes||{}).filter(([k])=>k >= addDays(dk, -3)));
      (state.pushes[dk] = state.pushes[dk] || []).push({k:pc.k, at:pc.b.e, by:EXTRA_MIN}); await save("pushes");
    }
    delete c["~"+pc.k]; await save("checks"); renderAll();
    toast(`${EXTRA_MIN} more minutes`, `${esc(pc.b.what)} now ends at ${fmt(pc.b.e + EXTRA_MIN)}. What was right after it moved back to fit.`);
  } else {                                                     // didn't get to it: its tasks go to the next block that has room
    if(pc.b.task && !pc.b.task.fixedTime){ pc.b.task.from = pc.b.task.to = null; await save("tasks"); }
    await save("checks"); renderAll();
    const ids = new Set(open.map(t=>t.id)), nb = currentBlock().blocks.find(b=>(b.queue||[]).some(t=>ids.has(t.id)));
    const re = open.find(t=>t.from!=null && t.date===dk && t.from >= mins);
    if(re) toast("No worries, moved it", re.starter ? `It's just a ${durTxt(re.to-re.from)} start now, at ${fmt(re.from)}: ${esc(stepOf(re))}.` : `${esc(re.text)} is now at ${fmt(re.from)}.`); else
    toast("No worries, moved it", open.length ? (nb ? `${open.length===1 ? "It's" : "They're"} in ${esc(nb.what)} at ${fmt(nb.s)}.` : "No room left in today's schedule. It's still in Today's tasks.") : nextLine());
  }
}
function nextLine(){ const {cur, next} = currentBlock(), n = cur || next; return n ? `Up now: ${esc(n.what)}${n===next ? " at "+fmt(n.s) : ""}.` : "That's it for the schedule today."; }
// ===== Google Tasks → suggestions =====
function detectSubject(title){ return passMemo ? memoPass("subj|"+title, ()=>detectSubjectRaw(title)) : detectSubjectRaw(title); }
function detectSubjectRaw(title){
  const norm = (s)=> String(s).toLowerCase().replace(/[^a-z0-9]/g,"");
  const hint = canvasHints().get(cleanTitle(title).toLowerCase());       // a Canvas assignment: its class comes from Canvas
  if(hint) return hint;
  const t = norm(title);
  for(const c of CLASSES){
    const keys = [c.name, c.name.replace(/^ap\s+/i,""), ...(c.keys||"").split(",")].map(norm).filter(k=>k.length>=3);
    if(keys.some(k=>t.includes(k))) return c.name;
  }
  return "Other";
}
const cleanTitleRaw = (t)=> String(t||"").replace(/\\([,;\\])/g,"$1").replace(/\\n/g," ").replace(/\s*\[[^\]]*\]\s*/g," ").replace(/\s+/g," ").trim();
const cleanMemo = new Map();                       // the same titles get cleaned over and over while drawing, so remember them
const cleanTitle = (t)=>{ const k = String(t||""); let v = cleanMemo.get(k); if(v===undefined){ if(cleanMemo.size > 5000) cleanMemo.clear(); v = cleanTitleRaw(k); cleanMemo.set(k, v); } return v; };
const dueDate = (due)=>{ const [y,m,d]=due.slice(0,10).split("-").map(Number); return new Date(y,m-1,d); };
// Everything for "Coming up": your To-do calendar first, plus Google Tasks (backup) if connected
// a date moved to another day (keeps the time of day, unless it's all-day)
function movedDate(d, dk, dateOnly){
  if(!dk) return d;
  const [y,m,dd] = dk.split("-").map(Number);
  return dateOnly ? new Date(y, m-1, dd) : new Date(y, m-1, dd, d.getHours(), d.getMinutes());
}
// Coming up gets asked for many times while the page draws (suggestions, schedule, calendar…), so it's worked out once
// and reused until something it depends on changes (a sync, a move, a tick, a new day).
// Tests you deleted (✕ / Delete test) or finished studying for (Test done). Saved by the test's id AND its name + day,
// so the same test coming in again from another place (a Google Tasks copy, a re-sync) stays gone too.
//   t:"del"  = gone everywhere in Lock In (calendar, Tests, Suggestions, sessions)
//   t:"done" = Test done: also gone everywhere (finished tests come off the calendar too); open sessions are kept
function testNameKey(title, dk){ return String(title||"").toLowerCase().replace(/^\s*✓\s*/,"").replace(/\s+/g," ").trim()+"|"+dk; }
function goneTest(uid, title, dk, onlyDel){
  const g = state.testsGone||{}; let hit = uid && g[uid];
  if(!hit && title && dk){ const k = testNameKey(title, dk); for(const id in g) if(g[id].k===k){ hit = g[id]; break; } }
  return hit && (!onlyDel || hit.t==="del") ? hit : null;
}
const upMemo = {sig:null, res:{}}, refIds = new WeakMap(); let refN = 0;
const refId = (o)=> o && typeof o==="object" ? (refIds.get(o) || (refIds.set(o, ++refN), refN)) : 0;
function upcomingItems(all){
  const sig = [logical().dk, state.todoUrl ? 1 : 0, refId(state.todoCache), (state.todoCache||[]).length, state.tasksUrl ? 1 : 0, refId(state.gtasks), (state.gtasks||[]).length,
    state.canvasOn ? 1 : 0, refId(state.canvasItems), (state.canvasItems||[]).length, refId(state.canvasNames),
    gtMode() ? 1 : 0, state.gtasksAt, state.canvasAt, JSON.stringify(state.canvasKeep||{}),
    JSON.stringify(state.todoDone), JSON.stringify(state.calMoves), JSON.stringify(state.calEnds), JSON.stringify(state.calTitles||{}), JSON.stringify(state.dueItems||[]), JSON.stringify(state.testsGone||{})].join("\u0001");
  if(upMemo.sig!==sig){ upMemo.sig = sig; upMemo.res = {}; }
  const r = upMemo.res[all ? 1 : 0] || (upMemo.res[all ? 1 : 0] = upcomingItemsRaw(all));
  return r.map(o=>({...o, date: o.date ? new Date(o.date) : o.date}));   // copies, so nobody can change the saved one
}
function upcomingItemsRaw(all){
  const today = new Date(logical().date);
  const oldest = new Date(today); oldest.setDate(oldest.getDate()-3);
  const out = [], seen = new Set();
  const myDesc = {}; for(const t of (state.dueItems||[])) if(t.desc) myDesc[t.title.toLowerCase()+"|"+t.date] = t.desc;
  const doneDue = new Set((state.dueItems||[]).filter(x=>x.done).map(x=>x.title.toLowerCase()+"|"+x.date));
  const gtOn = gtMode(), gtById = new Map((state.tasksUrl && state.gtasks || []).map(g=>[g.id, g]));
  const canvasTask = new Set(gtOn && state.canvasOn ? (state.canvasItems||[]).filter(t=>t.task).map(t=>t.task.id) : []);
  if(state.todoUrl && state.todoCache && !gtOn) for(const e of state.todoCache){
    const key = "c|"+e.uid+"|"+e.start, d = movedDate(new Date(e.start), state.calMoves[key]);
    const day = new Date(d); day.setHours(0,0,0,0);
    if(state.todoDone[key] || /^\s*✓/.test(e.title)){ seen.add(cleanTitle(e.title.replace(/^\s*✓\s*/,"")).toLowerCase()+"|"+ymd(day)); continue; }   // done here, or ✓ in Google Calendar (and keep other copies of it away)
    if(doneDue.has(cleanTitle(e.title).toLowerCase()+"|"+ymd(day))) continue;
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
    if(gtOn && t.taskId && (gtById.has(t.taskId) || state.gtasksAt > (t.syncedAt||0) + 3000)) continue;   // it's in Google Tasks now: show that one (or it was finished / deleted there)
    if(seen.has(t.title.toLowerCase()+"|"+t.date)) continue;           // Google Calendar already has it — show that copy
    const [y,m,d] = t.date.split("-").map(Number);
    const dt = new Date(y, m-1, d, ...(t.time ? t.time.split(":").map(Number) : [0,0]));
    const day = new Date(y, m-1, d);
    if(!all && day < oldest) continue;
    out.push({key:"l|"+t.id, uid:"l|"+t.id, title:t.title, date:dt, endK:(t.end && t.end > t.date) ? t.end : null, allDay:!t.time, src:"local", local:t, pending:!t.synced, desc:t.desc||""});
    seen.add(t.title.toLowerCase()+"|"+t.date);
  }
  if(state.tasksUrl && state.gtasks) for(const t of state.gtasks){
    const key = "g|"+t.id; if(state.todoDone[key] || canvasTask.has(t.id)) continue;   // (a Canvas one shows as its Canvas item, below)
    const tm = gtTime(t.notes);
    let d = state.calMoves[key] ? movedDate(new Date(), state.calMoves[key], true) : t.due ? dueDate(t.due) : null;
    if(d && tm) d = new Date(d.getFullYear(), d.getMonth(), d.getDate(), tm.h, tm.m);
    if(d && seen.has(cleanTitle(t.title).toLowerCase()+"|"+ymd(d))) continue;
    out.push({key, uid:key, title:cleanTitle(t.title), date:d, endK:(d && state.calEnds[key] > ymd(d)) ? state.calEnds[key] : null, allDay:!(d && tm), src:"gt", list:t.listName, gt:t, desc:gtBody(t.notes)});
    if(d) seen.add(cleanTitle(t.title).toLowerCase()+"|"+ymd(d));
  }
  if(state.canvasOn && state.canvasItems) for(let t of state.canvasItems){     // Canvas assignments (through your Google script)
    const key = "k|"+t.id; if(state.todoDone[key] || canvasSkipped(t.cls) || isNoSchool(t.title)) continue;
    const g = gtOn && t.task ? gtById.get(t.task.id) : null;         // it's in Google Tasks too: what you change there wins
    if(gtOn && t.task && !g && state.gtasksAt > state.canvasAt + 3000 && !(state.canvasKeep||{})[t.id]) continue;   // checked off or deleted in Google Tasks
    const timed = !!(t.at || t.local);
    let base = t.at ? new Date(t.at) : t.local ? new Date(t.local) : dueDate(t.date);
    if(g && g.due && ymd(dueDate(g.due))!==ymd(base)){ const n = dueDate(g.due); base = timed ? new Date(n.getFullYear(), n.getMonth(), n.getDate(), base.getHours(), base.getMinutes()) : n; }
    if(g) t = {...t, title:g.title};
    const d = state.calMoves[key] ? movedDate(base, state.calMoves[key], !timed) : base;
    const day = new Date(d); day.setHours(0,0,0,0);
    if(!all && day < oldest) continue;
    if(seen.has(cleanTitle(t.title).toLowerCase()+"|"+ymd(day))) continue;   // you also put it in your To-do calendar: show that one
    out.push({key, uid:key, title:cleanTitle(t.title), date:d, endK:(state.calEnds[key] > ymd(d)) ? state.calEnds[key] : null, allDay:!timed, src:"canvas", canvas:t, cls:canvasClass(t.cls), desc:t.notes||"", gt:g||null});
    seen.add(cleanTitle(t.title).toLowerCase()+"|"+ymd(day));
  }
  const names = state.calTitles||{};                                     // names you changed here (Study plan → rename)
  for(const x of out) if(names[x.key]) x.title = names[x.key];
  const left = Object.keys(state.testsGone||{}).length ? out.filter(x=>!goneTest(x.key, x.title, x.date && ymd(x.date))) : out;   // tests you deleted or marked Test done
  return left.sort((x,y)=>(x.date?x.date.getTime():9e15)-(y.date?y.date.getTime():9e15));
}
// ===== Google Tasks is where what's due lives (script v2+). Google Tasks only keeps a date, so a time goes on the
// first line of its notes ("Time: 3:30 PM"), which you can also type there yourself.
const gtMode = ()=> !!state.tasksUrl && state.scriptV >= 2 && state.useTasks !== false;
const GT_TIME = /^\s*time:\s*(\d{1,2})(?::(\d{2}))?\s*([ap])\.?\s*m?\.?\s*$/im;
function gtTime(notes){
  const m = String(notes||"").match(GT_TIME); if(!m) return null;
  let h = +m[1] % 12; if(/p/i.test(m[3])) h += 12; const mm = +(m[2]||0);
  return h < 24 && mm < 60 ? {h, m:mm} : null;
}
const gtBody = (notes)=> String(notes||"").replace(GT_TIME, "").trim();
function gtNotes(time, desc){
  let line = "";
  if(time){ const [h,m] = time.split(":").map(Number); line = `Time: ${(h%12)||12}:${pad(m)} ${h<12?"AM":"PM"}`; }
  return [line, desc||""].filter(Boolean).join("\n");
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
// While one drawing pass runs (renderAll, the clock tick), nothing changes underneath it, so the heavy lookups
// (suggestions, which big class is next, which class a title belongs to) are worked out once per pass, not dozens of times.
let passMemo = null;
function inPass(fn){ if(passMemo) return fn(); passMemo = new Map(); try{ return fn(); } finally{ passMemo = null; } }
function memoPass(key, fn){ if(!passMemo) return fn(); if(!passMemo.has(key)) passMemo.set(key, fn()); return passMemo.get(key); }
function suggestions(all){ return memoPass("sugg"+(all?1:0), ()=>suggestionsRaw(all)).map(o=>({...o})); }
function suggestionsRaw(all){
  const {date, dk} = logical();
  const out = [];
  for(const e of schoolEvents()){
    const day = new Date(e.start); day.setHours(0,0,0,0);
    const days = Math.round((day - date)/864e5);
    const isTest = /test|quiz|exam|midterm|final|assessment/i.test(e.title);
    if(days < 0 || days > 10) continue;                // only things due in the next 10 days
    if(isTest && (state.prepOff[e.uid] || goneTest(e.uid, e.title, ymd(day)))) continue;   // you removed it or finished studying for it
    const key = e.uid+"|"+dk;
    if(!all && state.recoHidden[key]) continue;
    if(!all && state.tasks.some(t=>t.date===dk && t.recoUid===e.uid)) continue;
    const subject = detectSubject(e.title), name = cleanTitle(e.title);
    let text = name, how = "Do the next concrete piece", desc = "";
    if(isTest && days <= 5){                                   // 5-day test prep: one step per day, shaped by the kind of test
      const tk = days>0 && (5-days < learnDays("auto", 5) ? "learn" : techFor(5-days-learnDays("auto", 5), 5-learnDays("auto", 5), kindFor({uid:e.uid, title:e.title}).kind)), hw = tk && howIn(tk, {title:e.title}), p = tk ? {title:TECH[tk].t, how:hw ? hw.steps[0] : TECH[tk].how} : TEST_PREP[days];
      if(hw) desc = howText(hw);
      text = `${p.title}: ${name}`;
      how = `${p.how} · ${days===0 ? "test is today" : days===1 ? "test tomorrow" : `${days} days left`}`;
    } else if(isTest){
      const start = new Date(day); start.setDate(start.getDate()-5);
      text = `Heads up: ${name}`;
      how = `Your 5-day prep plan starts ${start.toLocaleDateString(undefined,{weekday:"long"})}. For now, skim your notes.`;
    }
    out.push({key, uid:e.uid, days, subject, isTest, text, how, ...(desc ? {desc} : {}), kind:"due", len: isTest ? 45 : 30});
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
  // spaced review: topics come back 1, 2, 4, 7, 14 and 30 days apart (each gap longer than the last)
  const hasOpen = (uid)=> state.tasks.some(t=>t.recoUid===uid && (!t.done || t.date===dk || t.doneOn===dk));
  for(const r of state.reviews||[]){
    const dueK = reviewDue(r), days = daysFrom(date, dueK);
    if(days > 0) continue;
    const uid = `r|${r.id}|${r.step}`, key = uid+"|"+dk;
    if(!all && state.recoHidden[key]) continue;
    if(!all && hasOpen(uid)) continue;
    out.push({key, uid, days, subject:r.subject, text:`Review: ${r.topic}`, how:`Blurt what you remember, then check your notes · review ${r.step+1} of ${REVIEW_GAPS.length}`, kind:"review", len:15, rev:r});
  }
  // things you missed on tests and homework, back for another try (the mistake log), one task per class
  for(const m of missGroups(dk)){
    const uid = `m|${m.subject}`, key = uid+"|"+dk;
    if(!all && state.recoHidden[key]) continue;
    if(!all && hasOpen(uid)) continue;
    out.push({key, uid, days:0, subject:m.subject, text:`Redo what you missed: ${m.subject==="Other" ? "mixed" : m.subject}`, how:`${m.list.length} from your mistake log. Try each one again without looking`, desc:m.list.map(x=>"• "+x.what).join("\n"), kind:"review", len:Math.min(30, 10 + 5*Math.ceil(m.list.length/2)), miss:m.subject});
  }
  // flashcards from Locked that are due again (Locked spaces each card by how well you knew it)
  for(const [u, lg] of Object.entries(state.lockedLog||{})){
    const n = cardsDue(lg, dk); if(n < 1) continue;
    if(u!=="_" && ((state.testsGone||{})[u]||{}).t==="del") continue;
    const uid = `f|${u}`, key = uid+"|"+dk;
    if(!all && state.recoHidden[key]) continue;
    if(!all && hasOpen(uid)) continue;
    const name = lg.name || (u==="_" ? "your cards" : "an old test");
    out.push({key, uid, days:0, subject:lg.cls || detectSubject(name), text:`Flashcards: ${name}`, how:`${n} card${n>1?"s":""} due in Locked · the ones you miss come back sooner`, kind:"review", len:Math.min(25, Math.max(10, Math.ceil(n/12)*5)), cards:n, test:u});
  }
  return out.sort((a,b)=>a.days-b.days);
}
const daysFrom = (base, k)=>{ const [y,m,d] = k.split("-").map(Number); return Math.round((new Date(y,m-1,d) - base)/864e5); };
const shortDay = (k)=>{ const [y,m,d] = k.split("-").map(Number); return new Date(y,m-1,d).toLocaleDateString(undefined,{weekday:"short", month:"short", day:"numeric"}); };
const addDays = (k, n)=>{ const [y,m,d] = k.split("-").map(Number); return ymd(new Date(y,m-1,d+n)); };
// Spaced review: days between reviews. Each one you get through pushes the next one further out.
const REVIEW_GAPS = [1,2,4,7,14,30];
const OLD_GAPS = [1,3,7];                                                  // reviews used to be counted from the day you studied
const reviewDue = (r)=> r.due || addDays(r.start, OLD_GAPS[Math.min(r.step, 2)]);
// Locked's summary says how many seen cards were due when it was written, and how many come due on later days
function cardsDue(lg, dk){
  if(!lg || !lg.revDk) return 0;
  let n = lg.revDk <= dk ? (lg.rev||0) : 0;
  for(const [d, c] of Object.entries(lg.revAt||{})) if(d <= dk && d > lg.revDk) n += c;
  return n;
}

// ===== Auto-fit: find open time today for a study block =====
// First an empty gap in your schedule; if there isn't one, a Flex, Homework or Free block that has room.
// With Balance on it tries to be done before your bedtime goal (and leaves free time alone); if nothing fits, it goes later.
function findSlot(len, subj){
  return findSlotUntil(len, subj, studyEnd(), !balanceOn()) || (balanceOn() ? findSlotUntil(len, subj, lateEnd(), true) : null);
}
function findSlotUntil(len, subj, dayEnd, useFree){
  const now = logical().mins, lo = homeFloor(logical().dk);
  const start = Math.max(Math.ceil((now+5)/15)*15, lo ?? 0);          // nothing before you get home
  const blocks = todaysBlocks().filter(b=>b.e > start);
  if(subj) for(const b of blocks){                       // its own class's time first
    if(b.subj!==subj || b.kind==="task") continue;
    const s = Math.max(b.s, start);
    if(b.e - s >= len && s+len <= dayEnd && !blocks.some(x=>x.kind==="task" && s < x.e && s+len > x.s)) return {s, e:s+len};
  }
  let cur = start;
  for(const b of blocks){
    if(b.s - cur >= len && cur+len <= dayEnd) return {s:cur, e:cur+len};
    cur = Math.max(cur, b.e);
  }
  if(dayEnd - cur >= len) return {s:cur, e:cur+len};
  // your Study block types first, then Free time (only when nothing else fits)
  const prefs = [(b)=>(catOf(b.subj)||{}).kind==="study" || ["Flex","Homework"].includes(b.subj)];
  if(useFree) prefs.push((b)=>(catOf(b.subj)||{}).kind==="free" || b.subj==="Free");
  for(const pref of prefs){
    for(const b of blocks){
      if(!pref(b) || b.kind==="task") continue;
      const s = Math.max(b.s, start);
      if(b.e - s >= len && s+len <= dayEnd) return {s, e:s+len};
    }
  }
  return null;
}
// ===== Auto-schedule: every task you add gets a time in today's schedule =====
// A task with no time gets the next open spot today (Settings → Planner → Auto-schedule): its own class's time first,
// then Homework/Flex or a gap, before your bedtime goal if it can (later only if it has to), and with a short break
// when it'd make 50+ min back to back. Stuff that can wait (More than fits today) doesn't take a spot. If an auto time
// goes by and it isn't done, it slides to the next open spot. A time you set or drag yourself always stays put.
const autoSchedOn = ()=> state.autoSched !== false;
const isAutoTime = t=> !!t.auto && !t.timeSet && !t.fixedTime;
// how long it'll take: what you typed ("45 min", "1 hr"), else a guess from what it is
function guessLen(t){
  if(t.est) return t.est;
  const n = rawLen(t); if(typedLen(t)) return n;
  t.base = n; return learnedLen(n, t);                                  // stretched (or trimmed) by how long that class really takes you
}
const typedLen = t=> /\b\d{1,3}\s*(?:m|mins?|minutes?)\b|\b\d(?:\.\d)?\s*(?:h|hrs?|hours?)\b/i.test(String(t.text||""));
function rawLen(t){
  const s = String(t.text||"");
  let m = s.match(/\b(\d{1,3})\s*(?:m|mins?|minutes?)\b/i); if(m && +m[1] >= 5 && +m[1] <= 180) return Math.round(+m[1]/5)*5;
  m = s.match(/\b(\d(?:\.\d)?)\s*(?:h|hrs?|hours?)\b/i); if(m && +m[1] > 0 && +m[1] <= 3) return Math.round(+m[1]*60/5)*5;
  if(/\b(quick|email|sign|print|submit|turn in|form|reply|text|call)\b/i.test(s)) return 15;
  if(/\b(essay|project|paper|lab|presentation|study|test|exam|outline|draft|research)\b/i.test(s)) return 45;
  return 30;
}
// the chain of timed tasks that runs right up to (dir -1) or right after (dir 1) minute m, with no 5 min gap
function taskRun(dk, m, dir, skip){
  const ts = state.tasks.filter(t=>t!==skip && !t.done && t.date===dk && t.from!=null);
  let edge = m, run = 0, hit;
  while((hit = ts.find(t=> dir < 0 ? (t.to <= edge && edge - t.to < 5) : (t.from >= edge && t.from - edge < 5)))){
    run += hit.to - hit.from; edge = dir < 0 ? hit.from : hit.to; if(run > 600) break;
  }
  return {run, edge};
}
// the earliest open spot today for a task: inside its own class's time, Homework or Flex, or an empty gap between
// blocks (never someone else's class, dinner, breaks or other plans). Free time only when useFree.
function autoFind(len, subj, dayEnd, useFree){
  const {dk, mins} = logical(), lo = homeFloor(dk);
  const start = Math.max(Math.ceil((mins+5)/5)*5, lo ?? 0);
  if(start + len > dayEnd) return null;
  const blocks = todaysBlocks(), n = dayEnd - start, ok = new Uint8Array(n).fill(1);
  const mark = (s, e, v)=>{ for(let m = Math.max(s, start); m < Math.min(e, dayEnd); m++) ok[m - start] = v; };
  for(const b of blocks){
    const fine = b.kind!=="task" && (b.subj===subj && !!subj || isWorkBlk(b.subj) || (useFree && KIND(b.subj)==="free"));
    if(!fine) mark(b.s, b.e, 0);
  }
  for(const b of blocks) if(b.kind==="task") mark(b.s, b.e, 0);       // a timed task's time is taken, whatever's under it
  for(let s = 0; s + len <= n; s += 5){
    let i = 0; while(i < len && ok[s+i]) i++;
    if(i===len) return {s:start + s, e:start + s + len};
    s = Math.ceil((s + i + 1)/5)*5 - 5;                               // skip past what's in the way
  }
  return null;
}
// before your bedtime goal (free time left alone) first; if it has to get done and nothing's left, past the goal, then free time
function autoFindAny(len, subj){
  if(!balanceOn()) return autoFind(len, subj, studyEnd(), true);
  return autoFind(len, subj, studyEnd(), false) || autoFind(len, subj, lateEnd(), false) || autoFind(len, subj, lateEnd(), true);
}
// an open spot today, keeping a break between tasks when they'd stack up past ~50 min
function autoSlot(len, subj, skip){
  const dk = logical().dk, holds = [];
  try{
    for(let i = 0; i < 8; i++){
      const s = autoFindAny(len, subj); if(!s || !breaksOn()) return s;
      const before = taskRun(dk, s.s, -1, skip), after = taskRun(dk, s.e, 1, skip);
      if(before.run + len + after.run <= BREAK_AFTER + 10) return s;
      // hold a break right after what's before it (or hold this spot, if it's what comes after that's too long) and look again
      const h = before.run ? {s:s.s, e:s.s + BREAK_LEN} : {s:s.s, e:s.e};
      const ph = {id:"~hold"+i, text:"", subject:"Other", date:dk, done:false, from:h.s, to:h.e};
      state.tasks.push(ph); holds.push(ph);
    }
    return null;
  } finally { for(const ph of holds){ const i = state.tasks.indexOf(ph); if(i>=0) state.tasks.splice(i, 1); } }
}
// what would happen if you added this now (for the hint under the box): {s, e}, {wait:day}, or null
function autoPreview(text, subj){
  const t = {id:"~preview", text, subject:subj, date:logical().dk, done:false, from:null, to:null}; t.est = guessLen(t);
  state.tasks.push(t);
  try{
    const plan = balanceOn() ? todayPlan() : null, w = plan && plan.wait.find(x=>x.t===t);
    if(w) return {wait:w.to};
    return autoSlot(t.est, taskClass(t), t);
  } catch(e){ return null; }
  finally{ const i = state.tasks.indexOf(t); if(i>=0) state.tasks.splice(i, 1); }
}
// give one task a time today. Returns true if it got one.
function autoPlace(t, plan){
  const {dk} = logical();
  if(t.done || t.from!=null || t.noAuto) return false;
  if(plan && plan.waitIds.has(t.id)) return false;                 // can wait: it doesn't take today's time
  const len = t._st ? STARTER_LEN : t._len || (t.starter ? restLen(t) : guessLen(t));
  const s = autoSlot(len, taskClass(t), t); if(!s) return false;
  if(t.date < dk){ t.carriedFrom = t.carriedFrom || t.date; t.date = dk; t.slips = (t.slips||0) + 1; }
  t.from = s.s; t.to = s.e; t.auto = true; delete t._len; if(t._st) t.starter = true; else delete t.starter;
  return true;
}
// keep today's tasks on the schedule: untimed ones get a spot, auto times that went by unfinished slide forward,
// and auto times for stuff that can wait get let go (it isn't today's anymore). Returns how many changed.
function autoPlaceToday(){
  if(!autoSchedOn()) return 0;
  const {dk, mins} = logical(); let n = easySettle();
  for(const t of state.tasks) if(!t.done && t.from==null && !t.est && t.date<=dk && !t.noAuto) t.est = guessLen(t);   // so "what fits today" counts its real length
  const st = starterIds(dk);
  for(const t of state.tasks) if(st.has(t.id) && isAutoTime(t) && t.from!=null && !t.starter && (t.date < dk || t.from > mins)){   // pushed again and again: swap the full block for a starter
    if(t.date < dk){ t.carriedFrom = t.carriedFrom || t.date; t.date = dk; t.slips = (t.slips||0) + 1; } t.from = t.to = null; n++; }
  if(n && passMemo) passMemo.clear();
  const plan = balanceOn() ? todayPlan() : null;
  for(const t of state.tasks){
    if(t.done || !isAutoTime(t) || t.from==null) continue;
    if(plan && plan.waitIds.has(t.id) && t.from > mins){ t.from = t.to = null; n++; continue; }
    const gone = t.date < dk || (t.date===dk && t.to <= mins && !timer.running && !checkOpen({s:t.from, e:t.to, kind:"task", task:t}, mins, dk));
    if(gone){ if(!t.starter) t._len = t.to - t.from; t.from = t.to = null; if(t.date < dk){ t.carriedFrom = t.carriedFrom || t.date; t.date = dk; t.slips = (t.slips||0) + 1; } n++; }
  }
  const order = plan ? plan.keep.map(x=>x.t) : state.tasks.filter(t=>!t.done && t.date<=dk);
  for(const t of state.tasks) if(st.has(t.id)) t._st = true;
  for(const t of [...order.filter(t=>t._st), ...order.filter(t=>!t._st)]) if(!t.done && t.from==null && t.date<=dk && autoPlace(t, plan)) n++;   // starters get the first open spot
  for(const t of state.tasks){ delete t._len; delete t._st; }
  return n;
}
// the clock ticks every second and asks for this each time; reuse it for up to a minute (any change you make redraws and clears it)
let bigCache = null;
function bigClassOrder(){
  const dk = logical().dk;
  if(!bigCache || bigCache.dk!==dk || Date.now() - bigCache.at > 60e3) bigCache = {dk, at:Date.now(), v:memoPass("big", bigClassOrderRaw)};
  return bigCache.v.slice();
}
function bigClassOrderRaw(){
  const bigs = CLASSES.filter(c=>c.level==="big").map(c=>c.name);
  if(!bigs.length) return ["a big class (set one in Settings)"];
  const soon = suggestions(true).map(x=>x.subject).find(x=>bigs.includes(x));
  const k = logical().date.getDate() % bigs.length;
  const rotated = bigs.slice(k).concat(bigs.slice(0,k));
  return soon ? [soon, ...rotated.filter(x=>x!==soon)] : rotated;
}
function renderRecos(){
  const list = suggestions(), plan = balanceOn() ? todayPlan() : null;
  const room = plan ? Math.max(0, plan.budget - plan.used) : 1e9;
  $("suggCount").textContent = list.length || "";
  const pc = (state.projects||[]).filter(p=>p.steps.some(s=>!s.done)).length;
  $("projCount").textContent = pc ? `${pc} project${pc>1?"s":""} in progress` : "";
  $("recos").innerHTML = list.length ? list.map(r=>{
    const when = r.kind==="review" ? (r.days<0 ? "overdue" : "today")
               : r.days<0 ? "behind" : r.days===0 ? "today" : r.days===1 ? "tomorrow" : `in ${r.days} days`;
    const slot = (r.kind!=="due" || r.isTest) && (r.days<=1 || (room >= r.len && !(plan && plan.done))) ? findSlot(r.len) : null;   // a full or finished day isn't offered more
    const tag = r.kind==="step" ? `<span class="rk">Project</span>` : r.kind==="review" ? `<span class="rk rv">Review</span>` : "";
    return `<div class="reco ${r.kind}" data-key="${esc(r.key)}"><div class="grow"><div>${tag}${esc(r.text)}</div><div class="muted small">${esc(r.how)}</div>
      ${slot ? `<button class="fit" data-s="${slot.s}" data-e="${slot.e}" title="Open time in your schedule today">${ic("clock")} Fits at ${fmt(slot.s)}–${fmt(slot.e)}</button>` : ""}</div>
      <span class="when ${r.days>3?"far":""} ${r.days<0?"late":""}">${when}</span>
      <button class="clk" title="Add to today at a time">${ICON_CLOCK}</button>
      ${r.kind!=="due" && !r.cards ? `<button class="ghost ok" title="${r.kind==="review" ? "Done — schedule the next review" : "Mark this step done"}">✓</button>` : ""}
      <button class="primary add" title="Add to today's tasks">+ Add</button><button class="x" title="Not today">✕</button></div>`;
  }).join("") : `<div class="muted small">${ic("spark")} Nothing due in the next 10 days.</div>`;
  renderSrList();
}
// Suggestions → "Spaced review": every topic that's coming back, when, and how far along it is
let srOpen = false;
function renderSrList(){
  const el = $("srList"); if(!el) return;
  const {dk} = logical(), rs = (state.reviews||[]).slice().sort((a,b)=>reviewDue(a).localeCompare(reviewDue(b)));
  if(!rs.length){ el.innerHTML = ""; return; }
  const when = (k)=>{ const n = daysBetween(dk, k); return n<=0 ? "today" : n===1 ? "tomorrow" : n<7 ? shortDay(k).split(",")[0] : shortDay(k).split(",").slice(0,2).join(","); };
  el.innerHTML = `<button class="sr-head" aria-expanded="${srOpen}">${ICON_REVIEW}<b>Spaced review</b><span class="muted small">${rs.length} topic${rs.length>1?"s":""} · next ${esc(when(reviewDue(rs[0])))}</span><span class="tg-chev">${CHEV}</span></button>`
    + (srOpen ? `<ul class="sr-rows">${rs.map(r=>`<li data-id="${esc(r.id)}" style="--cc:${classColor(r.subject)}"><span class="sr-t">${esc(r.topic)}</span>
      <span class="sr-dots" title="Review ${Math.min(r.step+1, REVIEW_GAPS.length)} of ${REVIEW_GAPS.length}">${REVIEW_GAPS.map((g,i)=>`<i class="${i<r.step?"on":""}"></i>`).join("")}</span>
      <span class="sr-when ${reviewDue(r)<=dk?"due":""}">${esc(when(reviewDue(r)))}</span><button class="x" title="Stop reviewing this">✕</button></li>`).join("")}</ul>` : "");
}
$("srList") && $("srList").addEventListener("click", async e=>{
  if(e.target.closest(".sr-head")){ srOpen = !srOpen; renderSrList(); return; }
  const li = e.target.closest("li[data-id]"); if(!li || !e.target.closest(".x")) return;
  const r = (state.reviews||[]).find(x=>x.id===li.dataset.id); if(!r) return;
  const before = state.reviews.slice(), tasks = state.tasks.slice();
  state.reviews = state.reviews.filter(x=>x!==r);
  state.tasks = state.tasks.filter(t=>t.done || !String(t.recoUid||"").startsWith(`r|${r.id}|`));   // its review task today goes too
  await save("reviews"); await save("tasks"); renderAll();
  toast(`Stopped reviewing ${esc(r.topic)}`, "It won't come back.", async ()=>{ state.reviews = before; state.tasks = tasks; await save("reviews"); await save("tasks"); renderAll(); });
});
// ===== Today's tasks / Suggestions tabs =====
function showTab(tab){
  tab = String(tab||"tasks");
  if(tab!=="tasks" && ((state.layout||{}).tabsOff||[]).includes(tab)) tab = "tasks";   // that tab is switched off
  if(tab.startsWith("s:") && !subOf(tab)) tab = "tasks";                                // that subsection was deleted
  if(tab!==state.taskTab) subRenaming = null;
  state.taskTab = tab;
  document.querySelectorAll("#taskTabs .tab").forEach(b=>b.classList.toggle("on", b.dataset.tab===tab));
  $("tabTasks").classList.toggle("hidden", tab!=="tasks");
  $("tabSugg").classList.toggle("hidden", tab!=="sugg");
  $("tabRem").classList.toggle("hidden", tab!=="rem");
  $("tabSubs").classList.toggle("hidden", !tab.startsWith("s:"));
  if(tab.startsWith("s:")) renderSubPanel();
  if(tab==="rem" && !$("remDate").value) $("remDate").value = logical().dk;
  save("taskTab");
}
$("taskTabs").addEventListener("click", e=>{ const b = e.target.closest(".tab"); if(b) showTab(b.dataset.tab); });

// ===== clock pop-up: give a task a time (or add a suggestion at a time) =====
const ICON_REVIEW = `<svg viewBox="0 0 24 24" width="15" height="15" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><path d="M3 12a9 9 0 1 0 3-6.7"/><path d="M3 4v5h5"/><path d="M12 8v4l2.5 1.5"/></svg>`;
// ===== Review reminders =====
async function addReview(text, subject, opt){
  opt = opt || {};
  const topic = String(text).replace(/^(study for|study|review|active recall|practice questions|map the topics|fix your mistakes|practice test|light review|flashcards)\s*:?\s*/i, "").trim() || text;
  const {dk} = logical();
  if((state.reviews||[]).some(r=>r.topic.toLowerCase()===topic.toLowerCase())){ if(!opt.quiet) toast("Already set", `“${esc(topic)}” is already in your spaced review.`); return null; }
  const step = opt.step || 0;
  const r = {id:Math.random().toString(36).slice(2), topic, subject, start:dk, step, due:addDays(dk, REVIEW_GAPS[step])};
  if(opt.test) r.test = opt.test;
  state.reviews = [...(state.reviews||[]), r]; await save("reviews");
  if(opt.quiet){ renderAll(); return r; }
  let k = dk; const when = REVIEW_GAPS.slice(step, step+3).map(g=>{ k = addDays(k, g); return shortDay(k).split(",")[0]; }).join(", ");
  toast(`Spaced review: ${esc(topic)}`, `Quick 15-minute reviews ${when}, then further apart (2 weeks, a month). They show up in your tasks on the day.`, async ()=>{ state.reviews = state.reviews.filter(x=>x!==r); await save("reviews"); renderAll(); });
  renderAll(); return r;
}
// Finished a review. "ok" moves to the next gap, "easy" skips one, "hard" goes back a step so it comes back soon.
function stepReview(r, from, grade){
  const {dk} = logical();
  const next = grade==="hard" ? Math.max(0, from-1) : from + (grade==="easy" ? 2 : 1);
  if(next >= REVIEW_GAPS.length){ state.reviews = (state.reviews||[]).filter(x=>x.id!==r.id); return null; }
  r.step = next; r.start = dk; r.due = addDays(dk, grade==="hard" ? 1 : REVIEW_GAPS[next]);
  if(!state.reviews.includes(r)) state.reviews = [...state.reviews, r];
  return r.due;
}
async function finishReview(r, from){
  const snap = {...r}, due = stepReview(r, from, "ok"); await save("reviews");
  const regrade = async (g)=>{ const x = (state.reviews||[]).find(y=>y.id===snap.id) || {...snap}; Object.assign(x, snap); const d = stepReview(x, from, g); await save("reviews"); renderAll();
    toast(g==="hard" ? "Got it, it'll come back tomorrow" : d ? `Next review ${esc(shortDay(d))}` : "That was the last one", g==="hard" ? "Short gaps first, then they grow again." : d ? "Skipped a step since it was easy." : `“${esc(snap.topic)}” should stick now.`); };
  toast(due ? `Review done · next one ${esc(shortDay(due).split(",").slice(0,2).join(","))}` : `Last review done: ${esc(snap.topic)}`,
    `${due ? `In ${daysBetween(logical().dk, due)} days. ` : "That one should stick now. "}How did it go? <span class="sr-grade"><button class="ghost mini" data-g="hard">Forgot a lot</button>${due ? `<button class="ghost mini" data-g="easy">Too easy</button>` : ""}</span>`, null, null, 9000);
  const g = document.querySelector("#toast .sr-grade"); if(g) g.onclick = (e)=>{ const b = e.target.closest("[data-g]"); if(!b) return; $("toast").classList.remove("show"); regrade(b.dataset.g); };
}
// "Review it later": you finished a task that looks like learning something new (notes, reading, a lesson)
const LEARN_RX = /\b(notes?|read(ing)?|chapter|ch\.?\s*\d|lesson|lecture|learn|section|unit|vocab|terms|study|textbook)\b/i;
function offerReview(t){
  if(state.srOn===false || simpleMode() || t.prepFor || t.recoUid || !LEARN_RX.test(t.text)) return;
  if((state.reviews||[]).some(r=>r.topic.toLowerCase()===String(t.text).toLowerCase())) return;
  toast(`Done: ${esc(t.text)}`, "Want it to come back for quick reviews so you don't forget it?", ()=>addReview(t.text, t.subject), "Review it later", 8000);
}
// Due reviews go straight onto today's tasks (once a day; delete one and it stays off until tomorrow)
function autoReviewTasks(){
  if(state.srOn===false) return false;
  const {dk} = logical(); let n = 0;
  for(const r of suggestions().filter(x=>x.kind==="review" && x.days<=0)){
    state.tasks.push({id:Math.random().toString(36).slice(2), text:r.text, subject:r.subject, date:dk, done:false, from:null, to:null, recoUid:r.uid, est:r.len, desc:r.desc || r.how});
    n++;
  }
  return n > 0;
}
const reviewOf = (t)=>{ const [k, id] = String(t.recoUid||"").split("|"); return k==="r" ? (state.reviews||[]).find(r=>r.id===id) : null; };
// the Locked button on a review task: flashcards open that test's cards, a topic from a test opens active recall for it
function lockedForReview(t){
  const u = String(t.recoUid||"");
  if(u.startsWith("f|")){ const id = u.slice(2); return {test:id==="_" ? "" : id, tech:"flash", task:t.id}; }
  const r = reviewOf(t); return r && r.test ? {test:r.test, tech:"recall", task:t.id} : null;
}
// a project step or review got done (from Suggestions ✓ or by checking off its task)
async function finishSuggestion(uid){
  const [kind, id, idx] = String(uid).split("|");
  if(kind==="p"){
    const p = (state.projects||[]).find(x=>x.id===id); if(!p || !p.steps[+idx]) return;
    p.steps[+idx].done = true; await save("projects");
    if(p.steps.every(s=>s.done)) toast(`Project done: ${p.name}`, "Every step is finished.");
  } else if(kind==="r"){
    const r = (state.reviews||[]).find(x=>x.id===id); if(!r || r.step!==+idx) return;
    await finishReview(r, r.step);
  } else if(kind==="m") await finishMisses(id);
}
// Line icons in the same thin style as the pencil (used instead of emoji everywhere)
const IC = {
  bell:'<path d="M6 16v-5a6 6 0 0 1 12 0v5l1.5 2h-15z"/><path d="M10 20.5a2 2 0 0 0 4 0"/>',
  pin:'<path d="M9 3.5h6l-1 6 3 3H7l3-3z"/><path d="M12 12.5v8"/>',
  moon:'<path d="M20 14.5A8 8 0 1 1 9.5 4a6.5 6.5 0 0 0 10.5 10.5z"/>',
  cal:'<rect x="4" y="5" width="16" height="15" rx="3"/><path d="M4 10h16M9 3v4M15 3v4"/>',
  clock:'<circle cx="12" cy="12" r="8.5"/><path d="M12 7.5V12l3 2"/>',
  flame:'<path d="M12 21c-3.6 0-6.2-2.5-6.2-5.8 0-3.5 2.8-5.2 3.8-8.7 1 1.6 1.8 2.6 3 3.2.3-2.6 1.4-4.6 3.6-6.2-.3 3.3 2 5.3 2 9.4 0 4.6-2.6 8.1-6.2 8.1z"/>',
  spark:'<path d="M12 3.5l1.9 5.1 5.1 1.9-5.1 1.9L12 17.5l-1.9-5.1L5 10.5l5.1-1.9z"/><path d="M18.5 16.5l.7 1.8 1.8.7-1.8.7-.7 1.8-.7-1.8-1.8-.7 1.8-.7z"/>',
  play:'<path d="M8 5.5v13l10-6.5z"/>',
  pause:'<path d="M9 5.5v13M15 5.5v13"/>',
  lock:'<rect x="5" y="11" width="14" height="9.5" rx="2.5"/><path d="M8 11V8a4 4 0 0 1 8 0v3"/>',
  check:'<circle cx="12" cy="12" r="8.5"/><path d="M8.3 12.3l2.6 2.6 4.9-5.4"/>',
  cup:'<path d="M5 9h11v4.5a5 5 0 0 1-5 5h-1a5 5 0 0 1-5-5z"/><path d="M16 10h1.5a2.5 2.5 0 0 1 0 5H16M9 3.5v2.5M12 3.5v2.5"/>',
  later:'<path d="M4 12h13"/><path d="M13 7l5 5-5 5"/><path d="M20 5v14"/>',
  plus10:'<circle cx="12" cy="12" r="8.5"/><path d="M12 8v8M8 12h8"/>',
  tick:'<path d="M6.5 12.5l3.5 3.5 7.5-8"/>',
  list:'<path d="M9.5 7h10M9.5 12h10M9.5 17h10"/><path d="M4.5 6.8l1 1 1.8-2M4.5 11.8l1 1 1.8-2"/><circle cx="5.6" cy="17" r="1.1"/>',
  redo:'<path d="M19 12a7 7 0 1 1-2-4.9"/><path d="M19 4v4h-4"/><path d="M10 10l4 4M14 10l-4 4"/>',
  sun:'<circle cx="12" cy="12" r="4"/><path d="M12 3.5v2M12 18.5v2M3.5 12h2M18.5 12h2M6 6l1.4 1.4M16.6 16.6L18 18M18 6l-1.4 1.4M7.4 16.6L6 18"/>',
  x:'<path d="M7 7l10 10M17 7L7 17"/>',
  trash:'<path d="M4.5 7h15"/><path d="M9.5 7V5h5v2"/><path d="M6.5 7l1 12.5h9l1-12.5"/><path d="M10.5 11v5M13.5 11v5"/>',
};
const ic = (n)=> `<svg class="ic" viewBox="0 0 24 24" aria-hidden="true">${IC[n]}</svg>`;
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
    if(t){ t.from = from; t.to = to; t.date = dk; t.timeSet = true; delete t.noAuto; }   // a carried-over task becomes today's; your time stays put
  } else {
    const r = suggestions().find(x=>x.key===tpTarget.key);
    if(r) state.tasks.push({id:Math.random().toString(36).slice(2), text:r.text, subject:r.subject, date:dk, done:false, from, to, recoUid:r.uid});
  }
  closeTimePop(); await save("tasks"); renderAll();
};
$("tpClear").onclick = async ()=>{
  const t = tpTarget && state.tasks.find(x=>x.id===tpTarget.id);
  if(t){ t.from = null; t.to = null; t.noAuto = true; t.auto = false; }      // no time on purpose: auto-schedule leaves it alone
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
    state.tasks.push({id:Math.random().toString(36).slice(2), text:r.text, subject:r.subject, date:logical().dk, done:false, from:null, to:null, recoUid:r.uid, ...(r.kind==="review" ? {est:r.len, desc:r.desc || r.how} : r.desc ? {desc:r.desc} : {})});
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

// "Feynman technique: chem test" → main "Feynman technique", sub "chem test" (study sessions only)
function schedSplit(t){
  const txt = String(t.text||"");
  if(t.prepFor || t.prepTech){ const i = txt.indexOf(": "); if(i>0) return {main:txt.slice(0,i), sub:txt.slice(i+2)}; }
  return {main:txt, sub:""};
}
const durTxt = m=> m<60 ? `${m} min` : (m%60 ? `${Math.floor(m/60)} hr ${m%60}` : `${m/60} hr`);
function renderSchedule(){
  if(!$("editor").classList.contains("hidden")) return;
  const today = logical().dk;
  if(schedOff > SCHED_AHEAD) schedOff = 0;
  const ahead = schedOff > 0;
  const cb = ahead ? null : currentBlock(), blocks = ahead ? todaysBlocks(false, addDays(today, schedOff)) : cb.blocks;
  const mins = ahead ? -1 : cb.mins, pc = ahead ? null : pendingCheck(blocks, mins), cur = ahead ? null : (pc ? pc.b : cb.cur);
  const {date, dk} = viewDay();
  $("dayName").textContent = !ahead ? date.toLocaleDateString(undefined,{weekday:"long"}) : schedOff===1 ? "Tomorrow" : date.toLocaleDateString(undefined,{weekday:"long", month:"short", day:"numeric"});
  $("schedBack").classList.toggle("hidden", !ahead);
  $("schedule").classList.toggle("ahead", ahead);
  renderSchedDays();
  // that day's reminders: timed ones are flagged at their spot in the schedule, the rest in a bar on top
  const rems = remindersOn(dk);
  const timed = rems.filter(r=>r.time && r.repeat!=="allday").map(r=>({r, m:dayMin(hhmmToMin(r.time))})).sort((a,b)=>a.m-b.m);
  const untimed = rems.filter(r=>!r.time || r.repeat==="allday").sort((a,b)=>(b.repeat==="allday")-(a.repeat==="allday"));
  const due = ahead ? dueOnDay(dk) : [];
  $("remFlags").innerHTML = breakFlag(dk) + (due.length ? `<div class="rem-flags due-flags">${ic("cal")} ${due.map(x=>`<span class="rem-flag${x.test?" test":""}">${esc(x.title)}${x.test?`<span class="ad">test</span>`:""}</span>`).join("")}</div>` : "")
    + (untimed.length && ahead ? `<div class="rem-flags">${ic("bell")} ${untimed.map(r=>`<span class="rem-flag">${esc(r.text)}${r.repeat==="allday" ? `<span class="ad">all day</span>` : ""}</span>`).join("")}</div>` : "")
    + (untimed.length && !ahead ? `<div class="rem-flags">${ic("bell")} ${untimed.map(r=>`<button class="rem-flag ${r.repeat==="allday"?"allday":""} ${remDone(r,dk)?"done":""}" data-id="${r.id}" title="${r.repeat==="allday" ? "All day: you'll get a nudge about every hour until you check it off. Click to check it off." : "Click to check it off"}">${esc(r.text)}${r.repeat==="allday" && !remDone(r,dk) ? `<span class="ad">all day</span>` : ""}</button>`).join("")}</div>` : "");
  const sum = $("schedSum");
  if(ahead){                                                   // a day ahead: how much work is already on it
    const mine = state.tasks.filter(t=>!t.done && t.date===dk), m = mine.reduce((n,t)=>n+taskLen(t), 0), preps = mine.filter(t=>t.prepFor).length;
    sum.textContent = mine.length ? `${durTxt(m)} of work planned · ${mine.length} ${mine.length===1?"task":"tasks"}${preps ? ` (${preps} test study)` : ""}` : "No tasks planned yet";
  }
  sum.classList.toggle("hidden", !ahead);
  if(balanceOn()) timed.push({bed:true, m:bedMin()}), timed.sort((a,b)=>a.m-b.m);
  const bedLi = x=>`<li class="bed-line ${x.m<=mins?"past":""}" title="Your bedtime goal (Settings → Planner). Lock In tries to have study done ${WIND_DOWN} min before it, but will still plan something that has to get done."><span class="tm">${fmt(x.m)}</span><span class="what">${ic("moon")} Bed <span class="w2">goal: done by ${fmt(x.m - WIND_DOWN)}</span></span></li>`;
  const flagLi = x=> x.bed ? bedLi(x) : `<li class="rem-line ${remDone(x.r,dk)?"done":""} ${x.m<=mins?"past":""}"${ahead ? "" : ` data-id="${x.r.id}"`} title="Reminder: click to check it off"><span class="tm">${fmt(x.m)}</span><span class="what">${ic("bell")} ${esc(x.r.text)}</span></li>`;
  let ti = 0, html = "";
  for(const b of blocks){
    while(ti < timed.length && timed[ti].m < b.s) html += flagLi(timed[ti++]);
    const lateBlk = balanceOn() && !b.task && !(b.queue && b.queue.length) && b.s >= studyEnd() && !notStudy(b) && !["Shutdown"].includes(b.subj);   // nothing needs this late study time
    if(lateBlk) b.note = "past your bedtime goal: only if you need it";
    const cls = [b.kind, b===cur?"current":"", b.auto?"auto-brk":"", pc&&b===pc.b?"checking":"", b.e<=mins?"past":"", b.task&&b.task.done?"done":"", lateBlk?"after-bed":""].join(" ");
    const q = (b.queue||[]).map(t=>{ const sp = schedSplit(t); return `<span class="queue ${t.done?"done":""}" ${ahead ? `title="${esc(t.text)}"` : `data-k="q:${t.id}" draggable="true" title="Drag to give it its own time"`} style="--cc:${classColor(taskGroupOf(t))}"><i class="sq-dot"></i>${esc(sp.main)}${sp.sub?`<span class="sq-sub">${esc(sp.sub)}</span>`:""}</span>`; }).join("");
    const sp = b.task ? schedSplit(b.task) : {main:b.what, sub:""};
    const col = b.task ? classColor(taskGroupOf(b.task)) : (CLASSES.some(c=>c.name===b.subj) ? classColor(b.subj) : "");
    const sub = sp.sub || (b.task && b.task.subject && b.task.subject!=="Other" ? b.task.subject : "");
    const dk2 = ahead ? "" : b.task ? `t:${b.task.id}` : (b.src!=null ? `b:${b.src}:${b.off}` : "");      // dragging is for today
    const rt = !b.task && routineOf(b.subj), rl = rt ? routineLeft(rt, dk) : null;
    if(rt){                                                     // a checklist block: its things, crossed off as you go
      const all = !rl.length && rt.items.length;
      const open = rtOpen.has(rt.id);
      html += `<li class="${cls} routine${all?" all":""}${open?" open":""}" data-rt="${rt.id}" aria-expanded="${open}" title="${fmt(b.s)}–${fmt(b.e)} · click to ${open ? "hide" : "see"} the list"${dk2?", drag to move":""}" data-s="${b.s}" data-e="${b.e}"${dk2?` data-k="${dk2}" draggable="true"`:""}><span class="tm">${fmt(b.s)}<span class="dur">${durTxt(b.e-b.s)}</span></span><span class="what"><span class="w1">${ic("list")} ${esc(b.what && b.what!==b.subj ? b.what : rt.name)}${rt.items.length ? ` <span class="rt-n">${rt.items.length-rl.length}/${rt.items.length}</span>` : ""}<span class="rt-chev">${CHEV}</span>${b.more ? ` <span class="w2 nt">+${b.more} min</span>` : ""}</span><span class="w2 rt-items">${rt.items.map((x,i)=> ahead ? `<span class="${rl.includes(x)?"":"ok"}">${esc(x)}</span>`
        : `<button type="button" class="rt-chk${rl.includes(x)?"":" ok"}" data-i="${i}" aria-pressed="${!rl.includes(x)}" title="${rl.includes(x) ? "Check it off" : "Done. Click to undo"}"><i class="rt-box">${ic("tick")}</i>${esc(x)}</button>`).join("")}</span></span></li>`;
      continue;
    }
    html += `<li class="${cls}${col?" cc":""}"${col?` style="--cc:${col}"`:""} title="${fmt(b.s)}–${fmt(b.e)}${dk2?" · drag to move":""}" data-s="${b.s}" data-e="${b.e}"${dk2?` data-k="${dk2}" draggable="true"`:""}><span class="tm">${fmt(b.s)}<span class="dur">${durTxt(b.e-b.s)}</span></span><span class="what"><span class="w1">${b.auto ? ic("cup")+" " : ""}${esc(sp.main)}${b.more ? ` <span class="w2 nt">+${b.more} min</span>` : ""}</span>${sub?`<span class="w2">${esc(sub)}</span>`:b.note?`<span class="w2 nt">${esc(b.full ? b.note.replace(/due/, `due (was ${durTxt(b.full)})`) : b.note)}</span>`:""}${q}</span></li>`;
  }
  while(ti < timed.length) html += flagLi(timed[ti++]);
  $("schedule").innerHTML = html || (ahead ? `<li class="muted small">Nothing scheduled${ahead ? ` for ${schedOff===1 ? "tomorrow" : date.toLocaleDateString(undefined,{weekday:"long"})} yet` : ""}. Click the pencil to add blocks.</li>`
    : `<li class="sched-empty"><div class="se-title">Start adding!</div>
      <div class="muted small">Build your day: study blocks, practice, breaks, whatever works for you.</div>
      <button class="primary mini" id="startAdding">+ Add your first block</button></li>`);
  const sa = $("startAdding"); if(sa) sa.onclick = ()=>{ openEditor(); if(!document.querySelector("#editRows .edit-row")) $("addRow").click(); };
  const rp = $("taskPop");                                       // a checklist pop-up that's open stays attached to its block
  if(rp && rp.dataset.rt){ const li = $("schedule").querySelector(`li[data-rt="${rp.dataset.rt}"]`); if(li){ li.classList.add("tp-from"); rp._anchor = li; } }
  schedFit();
  // "Got home at" slider — only when it's on (Settings) and it's one of its days
  const {dow} = logical();
  $("homeWrap").style.display = homeActive(dow, logical().dk) ? "" : "none";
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
  const {cur, next, mins, blocks} = currentBlock();
  const pc = pendingCheck(blocks, mins);
  $("nowCard").classList.toggle("checking", !!pc);
  if(pc){ renderEasy(null, true); renderCheck(pc, mins, cur || next); return; }
  $("nowCheck").innerHTML = ""; $("nowCheck").dataset.k = "";
  if(cur){
    const left = Math.max(0, Math.ceil(cur.e-mins));
    $("nowTitle").innerHTML = (cur.kind==="task"?ic("pin")+" ":cur.kind==="routine"?ic("list")+" ":"") + esc(cur.what);
    $("nowMeta").textContent = `${fmt(cur.s)} – ${fmt(cur.e)} · ${left} min left` + (cur.queue && cur.queue.length ? ` · Do: ${cur.queue.map(t=>t.text).join(", ")}` : "");
    $("nowBar").style.width = Math.min(100,(mins-cur.s)/(cur.e-cur.s)*100)+"%";
    $("nowTip").textContent = balanceOn() && mins >= studyEnd() && !notStudy(cur) && cur.kind!=="task" && cur.subj!=="Shutdown"
      ? `You're past your ${fmt(studyEnd())} goal (bed at ${fmt(bedMin())}). If this has to get done, finish it, then call it a night.` : (cur.kind==="routine" ? routineTip(cur.subj) : tipFor(cur.subj));
  } else {
    const emptyDay = !currentBlock().blocks.length;
    const p = balanceOn() ? todayPlan() : null;
    const t = p ? (p.keep.map(x=>x.t).sort((a,b)=>(a.from??9999)-(b.from??9999))[0] || null) : openTasks()[0];
    if(p && p.late && mins < p.bed + 240){                       // past the goal: a nudge, not a stop
      $("nowTitle").textContent = t ? (mins < p.bed ? "Wrapping up" : "Past your bedtime") : (mins < p.bed ? "Wind down" : "Past your bedtime");
      $("nowMeta").textContent = t ? (p.must.length ? `Due tomorrow first: ${p.must.map(x=>x.t.text).join(", ")}` : `Next task: ${t.text}. Only if it can't wait.`) : (mins < p.bed ? `Bed at ${fmt(p.bed)}.` : "Sleep is part of the plan.");
    } else if(p && p.done && !t){
      $("nowTitle").textContent = "Done for today";
      $("nowMeta").textContent = `Everything you planned is finished. Free until bed at ${fmt(p.bed)}.`;
    } else {
      $("nowTitle").textContent = next ? "Open time" : t ? "Next up" : emptyDay ? "Your day is open" : "All clear ✓";
      $("nowMeta").textContent = t ? `Next task: ${t.text}` : next ? "" : emptyDay ? "Add blocks to your Schedule and they'll show up here as you go." : "Everything's checked off. Hit Sleeping now when you call it.";
    }
    $("nowBar").style.width = "0";
    $("nowTip").textContent = t ? tipFor(t.subject) : "";
  }
  $("nowTip").style.display = $("nowTip").textContent ? "" : "none";
  $("nextUp").textContent = next ? `Next: ${next.what} at ${fmt(next.s)}` + (next.task && easyOn() && stepOf(next.task) ? `. Start with: ${stepOf(next.task)}` : "") : "";
  renderEasy(cur);
}

function renderCheck(pc, mins, up){
  const {dk} = logical(), c = state.checks[dk] = state.checks[dk] || {}, sk = "~"+pc.k;
  if(c[sk]==null){ c[sk] = mins; save("checks"); }                  // the 2 min start when you first see it
  const left = Math.max(0, Math.ceil((c[sk] + CHECK_MIN - mins)*60));
  const names = pc.tasks.filter(t=>!t.done).map(t=>t.text);
  $("nowTitle").textContent = pc.touched ? `Done with ${pc.b.what}?` : `Did you get to ${pc.b.what}?`;
  $("nowMeta").textContent = (pc.touched ? "Time's up for this block." : "No timer ran and nothing got checked off during it.") + (names.length ? ` ${names.length===1 ? "Task" : "Tasks"}: ${names.join(", ")}` : "");
  $("nowBar").style.width = "100%";
  $("nowTip").textContent = ""; $("nowTip").style.display = "none";
  const key = pc.k + "|" + pc.touched;
  if($("nowCheck").dataset.k !== key){
    $("nowCheck").dataset.k = key;
    const go = !pc.touched && easyOn() && pc.tasks.some(t=>!t.done);             // didn't start: starting small comes before moving it
    $("nowCheck").innerHTML = go ? `<button class="primary mini" data-ck="now">${ic("play")} Just ${easyMin()} min now</button><button class="ghost mini" data-ck="done">${ic("check")} Did it</button><button class="ghost mini" data-ck="later">${ic("later")} Move it</button>` : `<button class="${pc.touched?"primary":"ghost"} mini" data-ck="done">${ic("check")} ${pc.touched ? "Done" : "Did it"}</button>`
      + `<button class="ghost mini" data-ck="more">${ic("plus10")} ${EXTRA_MIN} more min</button>`
      + `<button class="${pc.touched?"ghost":"primary"} mini" data-ck="later">${ic("later")} ${pc.touched ? "Not done, move it" : "Didn't start, move it"}</button>`;
  }
  $("nextUp").textContent = `Moving on in ${Math.floor(left/60)}:${pad(left%60)}` + (up ? ` · then ${up.what}${up.s > mins ? " at "+fmt(up.s) : ""}` : "");
}
$("nowCheck").addEventListener("click", e=>{ const b = e.target.closest("[data-ck]"); if(b) answerCheck(b.dataset.ck); });

// ===== schedule editor =====
// Dropdown = your classes + your block types + Other (anything older you saved still shows so it isn't lost)
function subjOptions(sel){
  const L = blockTypes();
  const rt = String(sel||"").startsWith("routine:");
  if(sel && !rt && !L.includes(sel)) L.splice(L.length-1, 0, sel);
  return L.map(s=>`<option ${s===sel?"selected":""}>${esc(s)}</option>`).join("")
    + (routines().length || rt ? `<optgroup label="Checklists">${routines().map(r=>`<option value="routine:${r.id}" ${sel==="routine:"+r.id?"selected":""}>${esc(r.name)}</option>`).join("")}</optgroup>` : "")
    + `<option value="__edit">✎ Edit this list…</option>`;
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
  const {dk, dow, date} = viewDay();
  const rows = $("editRows"); rows.innerHTML = "";
  baseBlocks(dk, dow).forEach(b=>rows.appendChild(editRow(b)));
  const wd = date.toLocaleDateString(undefined,{weekday:"long"});
  $("saveWeekly").textContent = `Save for every ${wd}`;
  $("editNote").textContent = (homeActive(dow, dk) ? `Times are for getting home at ${fmt(homeBase())} — the Got-home-at slider moves everything from then on. ` : "")
    + "Timed tasks (from the task box) go on top of these automatically." + (state.dayPlans[dk] ? ` (${schedOff ? "This day" : "Today"} has its own custom plan.)` : "");
  $("saveToday").textContent = schedOff ? `Save for ${schedOff===1 ? "tomorrow" : shortDay(dk)} only` : "Save for today";
  $("saveAll").textContent = "Save for all days";
  $("saveGroup").textContent = (dow===0 || dow===6) ? "Save for the weekend" : "Save for all weekdays";
  breakEditor(dk, dow);
  $("schedule").classList.add("hidden"); $("editor").classList.remove("hidden"); $("editBtn").classList.add("hidden"); $("schedDays").classList.add("hidden"); $("schedSum").classList.add("hidden");
  $("schedFold").classList.add("hidden"); $("cancelEdit").classList.remove("hidden");
}
function closeEditor(){ $("editor").classList.add("hidden"); $("schedule").classList.remove("hidden"); $("editBtn").classList.remove("hidden"); $("schedDays").classList.remove("hidden"); $("schedFold").classList.remove("hidden"); $("cancelEdit").classList.add("hidden"); renderSchedule(); renderNow(); }
function readRows(){
  return [...document.querySelectorAll("#editRows .edit-row")].map(r=>({
    s:r.querySelector(".es").value, e:r.querySelector(".ee").value,
    what:r.querySelector(".ew").value.trim() || (r.querySelector(".ej").selectedOptions[0] || {}).textContent || r.querySelector(".ej").value, subj:r.querySelector(".ej").value
  })).filter(b=>b.s && b.e).sort((a,b)=>dayMin(hhmmToMin(a.s))-dayMin(hhmmToMin(b.s)));
}
$("editBtn").onclick = openEditor;
// Short schedule: a small window that starts at what's live now; scroll inside it for earlier/later blocks
var schedScrolledAt = 0, schedAuto = false;
function schedFit(force){
  const ul = $("schedule"), on = !!state.schedCompact;
  ul.classList.toggle("compact", on);
  const fb = $("schedFold"); fb.classList.toggle("on", on); fb.setAttribute("aria-pressed", on);
  fb.title = on ? "Show the whole schedule" : "Make it shorter (shows what's live now)";
  if(!on || (!force && Date.now() - schedScrolledAt < 120e3)) { schedEdges(); return; }   // they scrolled lately: leave it
  const now = ul.querySelector("li.checking") || ul.querySelector("li.current") || ul.querySelector("li:not(.past)");
  const prev = now && now.previousElementSibling;
  // show a sliver of the block before, so it's clear you can scroll up
  const top = !now ? ul.scrollHeight : prev ? now.offsetTop - 18 : 0;
  schedAuto = true; ul.scrollTop = Math.max(0, top);
  requestAnimationFrame(()=>{ schedAuto = false; schedEdges(); });
}
function schedEdges(){
  const ul = $("schedule"), on = ul.classList.contains("compact");
  ul.classList.toggle("more-up", on && ul.scrollTop > 4);
  ul.classList.toggle("more-down", on && ul.scrollTop + ul.clientHeight < ul.scrollHeight - 4);
}
$("schedule").addEventListener("scroll", ()=>{ if(!schedAuto) schedScrolledAt = Date.now(); schedEdges(); }, {passive:true});
// ===== Look ahead: a strip of days on the Schedule card (Today, Tmrw, Sun…). Pick one to see that day's blocks with
// its tasks and test study already in them; ‹ › flip a week. Not saved: a new tab always opens on today.
var schedOff = 0;
var SCHED_AHEAD = 55;                                          // 8 weeks out
function dowOf(k){ const [y,m,d] = k.split("-").map(Number); return new Date(y,m-1,d).getDay(); }
function viewDay(){
  const L = logical(); if(!schedOff) return L;
  const dk = addDays(L.dk, schedOff), [y,m,d] = dk.split("-").map(Number), date = new Date(y,m-1,d);
  return {dk, dow:date.getDay(), date, mins:-1};
}
// calendar things due that day (tests first)
function dueOnDay(dk){
  return upcomingItems().filter(x=>x.date && (ymd(x.date)===dk || (x.endK && ymd(x.date) < dk && x.endK >= dk)))
    .map(x=>({title:x.title, test:isTestTitle(x.title)})).sort((a,b)=>b.test-a.test).slice(0, 6);
}
function renderSchedDays(){
  const el = $("schedDays"), today = logical().dk, wk = Math.floor(schedOff/7), start = wk*7;
  const items = upcomingItems(), dueN = {}, testN = {};
  for(const x of items){ if(!x.date) continue; const k = ymd(x.date); dueN[k] = (dueN[k]||0) + 1; if(isTestTitle(x.title)) testN[k] = 1; }
  const load = {}; for(const t of state.tasks) if(!t.done) load[t.date] = (load[t.date]||0) + taskLen(t);
  let h = `<button class="sd-arr" data-w="-1" ${wk ? "" : "disabled"} title="Week before" aria-label="Week before"><svg viewBox="0 0 24 24"><path d="M14.5 6l-6 6 6 6"/></svg></button>`;
  for(let i = start; i < start + 7; i++){
    const k = addDays(today, i), [y,m,d] = k.split("-").map(Number), dt = new Date(y,m-1,d);
    const name = i===0 ? "Today" : i===1 ? "Tmrw" : dt.toLocaleDateString(undefined,{weekday:"short"});
    const ld = load[k]||0, pct = Math.min(100, Math.round(ld/capFor(k)*100));
    const tip = `${dt.toLocaleDateString(undefined,{weekday:"long", month:"short", day:"numeric"})}${ld ? ` · ${durTxt(ld)} of work` : ""}${testN[k] ? " · test" : dueN[k] ? ` · ${dueN[k]} due` : ""}`;
    h += `<button class="sd-day${i===schedOff?" on":""}${testN[k]?" test":dueN[k]?" due":""}${i>SCHED_AHEAD?" off":""}" data-o="${i}" role="tab" aria-selected="${i===schedOff}" title="${esc(tip)}" ${i>SCHED_AHEAD?"disabled":""}>`
      + `<span class="sd-n">${name}</span><span class="sd-d">${d}</span><span class="sd-load"><i style="width:${pct}%"></i></span></button>`;
  }
  h += `<button class="sd-arr" data-w="1" ${start + 7 > SCHED_AHEAD ? "disabled" : ""} title="Next week" aria-label="Next week"><svg viewBox="0 0 24 24"><path d="M9.5 6l6 6-6 6"/></svg></button>`;
  if(el.dataset.h !== h){ el.innerHTML = h; el.dataset.h = h; }
}
function schedGo(o){
  o = Math.max(0, Math.min(SCHED_AHEAD, o)); if(o===schedOff) return;
  if($("taskPop") && $("taskPop").dataset.rt) closeTaskPop(true);
  schedOff = o; schedScrolledAt = 0; renderSchedule(); schedFit(true);
}
$("schedDays").addEventListener("click", e=>{
  const d = e.target.closest(".sd-day[data-o]"); if(d){ schedGo(+d.dataset.o); return; }
  const a = e.target.closest(".sd-arr[data-w]"); if(!a) return;
  const wk = Math.floor(schedOff/7) + (+a.dataset.w); schedGo(wk<=0 ? 0 : wk*7);
});
$("schedBack").onclick = ()=>schedGo(0);
$("schedFold").onclick = async ()=>{ state.schedCompact = !state.schedCompact; schedScrolledAt = 0; await save("schedCompact"); schedFit(true); };
$("cancelEdit").onclick = closeEditor;
$("addRow").onclick = ()=>{
  const rows = [...document.querySelectorAll("#editRows .edit-row")];
  const last = rows.length ? rows[rows.length-1].querySelector(".ee").value : minToHHMM(homeActive(viewDay().dow, viewDay().dk) ? homeBase() : HOME_DEFAULT);
  const end = minToHHMM(hhmmToMin(last)+30);
  $("editRows").appendChild(editRow({s:last, e:end, what:"", subj:"Other"}));
};
$("saveToday").onclick = async ()=>{ const {dk}=viewDay(); state.dayPlans[dk]=readRows(); await save("dayPlans"); closeEditor(); };
$("saveWeekly").onclick = async ()=>{ const {dk,dow}=viewDay(); if(breakWeekday(dk, dow)) return saveBreakPlan(dk); state.templates[dow]=readRows(); delete state.dayPlans[dk]; await save("templates"); await save("dayPlans"); closeEditor(); backupSchedToSync(); };
// Save for all weekdays (Mon–Fri), or the whole weekend if you're editing on a Saturday or Sunday
$("saveGroup").onclick = async ()=>{
  const {dk, dow} = viewDay(), rows = readRows();
  const days = (dow===0 || dow===6) ? [6, 0] : [1, 2, 3, 4, 5];
  for(const d of days) state.templates[d] = rows.map(b=>({...b}));
  delete state.dayPlans[dk];
  await save("templates"); await save("dayPlans"); closeEditor(); backupSchedToSync();
  toast((dow===0 || dow===6) ? "Saved for the weekend" : "Saved for all weekdays", "Days you've given their own plan keep it for today only.");
};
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
$("resetDay").onclick = async ()=>{ const {dk,dow}=viewDay(); if(breakWeekday(dk, dow)) return resetBreakPlan(dk); delete state.dayPlans[dk]; delete state.templates[dow]; await save("templates"); await save("dayPlans"); closeEditor(); };

// ===== "Got home at" slider — any time of day (4:00am → 3:55am, the same 24 hours as your day) =====
async function setArrival(v){
  v = Math.max(240, Math.min(1675, v));
  const {dk} = logical(), was = state.arrival[dk] ?? homeBase();
  if(v===homeBase()) delete state.arrival[dk]; else state.arrival[dk]=v;
  await save("arrival");
  if(v!==was && fixPrepTimes(was)){ await save("tasks"); renderAll(); return; }   // test study follows when you get home
  renderSchedule(); renderNow();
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
// ----- each class gets its own color (in the order of your classes in Settings), so tasks are easy to tell apart -----
const CLASS_COLORS = ["#60a5fa","#f59e0b","#34d399","#f472b6","#a78bfa","#22d3ee","#fb923c","#a3e635","#e879f9","#facc15"];
function classColor(name){
  if(!name || name==="Other") return "var(--muted)";
  const i = CLASSES.findIndex(c=>c.name===name);
  if(i>=0) return CLASSES[i].color || CLASS_COLORS[i % CLASS_COLORS.length];   // your own pick (Settings → Classes), else the next color in line
  let h = 0; for(const ch of name) h = (h*31 + ch.charCodeAt(0)) >>> 0;         // a test that isn't one of your classes
  return CLASS_COLORS[h % CLASS_COLORS.length];
}
// which group a task goes in: its class, or for a study session with no class, the test it's for
function taskGroupOf(t){
  if(t.subject && t.subject!=="Other") return t.subject;
  if(t.prepFor){ const e = prepTests().find(x=>x.uid===t.prepFor); if(e) return e.name; const m = String(t.text).split(": ").slice(1).join(": "); if(m) return m; }
  return "Other";
}
const CHEV = `<svg viewBox="0 0 24 24" width="14" height="14" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M6 9l6 6 6-6"/></svg>`;
// One line over Today's tasks: how much work is left and when you'd be done, what can wait, or that you're done.
function renderPlanLine(){
  const el = $("planLine"); if(!el) return;
  if(!balanceOn()){ el.innerHTML = ""; el.hidden = true; return; }
  const p = todayPlan(), n = p.wait.length, mv = n ? `<button class="sh-link pl-move">Move ${n===1 ? "it" : "them"}</button>` : "";
  let cls = "", html = "";
  if(p.done && !p.keep.length){ cls = "done"; html = `${ic("check")}<span><b>Done for today.</b> ${p.mins < p.bed ? `Free until bed at ${fmt(p.bed)}.` : "Go to sleep, it'll all be here tomorrow."}</span>`; }
  else if(!p.keep.length && !n){ el.innerHTML = ""; el.hidden = true; return; }
  else if(p.late){ cls = "late";
    const must = p.must.map(x=>x.t.text);
    html = `${ic("moon")}<span><b>Past your ${fmt(p.end)} goal</b> · bed at ${fmt(p.bed)}. ${must.length ? `Due tomorrow: ${esc(must.slice(0,2).join(", "))}${must.length>2?"…":""}. Finish what you need, then sleep.` : "Nothing here is due tomorrow, so it's a good time to stop."}${n ? ` ${n} can wait.` : ""}</span>${mv}`; }
  else if(n){ cls = "over"; html = `${ic("cal")}<span><b>More than fits today.</b> ${p.keep.length ? `Kept the ${durTxt(p.used)} that's due soonest for today${p.finish ? (p.tight ? `, which already runs to about ${fmt(p.finish)}` : `, done by about ${fmt(p.finish)}`) : ""}. ` : ""}${n} can wait for a lighter day.</span>${mv}`; }
  else if(p.tight){ cls = "over"; html = `${ic("clock")}<span><b>${durTxt(p.used)} due soon.</b> That runs to about ${fmt(p.finish)}, a bit past your ${fmt(p.end)} goal. Start with what's due tomorrow.</span>`; }
  else { html = `${ic("clock")}<span><b>About ${durTxt(p.used)} of work left.</b>${p.finish ? ` Done by about ${fmt(p.finish)}.` : ""}</span>`; }
  el.className = "plan-line " + cls; el.hidden = false; el.innerHTML = html;
}
$("planLine") && $("planLine").addEventListener("click", e=>{ if(e.target.closest(".pl-move")) moveWaiting(); });
function renderTasks(){
  const {dk} = logical();
  const plan = balanceOn() ? todayPlan() : null, waitTo = new Map((plan ? plan.wait : []).map(x=>[x.t.id, x.to]));
  const list = visibleTasks().sort((a,b)=>(a.done-b.done) || (a.from??9999)-(b.from??9999) || a.date.localeCompare(b.date));
  const byClass = state.taskGroup!=="time" && list.length > 1;
  let order = list;
  const groups = new Map();
  if(byClass){
    for(const t of list){ const g = taskGroupOf(t); if(!groups.has(g)) groups.set(g, []); groups.get(g).push(t); }
    const first = (ts)=> Math.min(...ts.map(t=> t.done ? 1e6 : (t.from ?? 9999)));
    const keys = [...groups.keys()].sort((a,b)=> (a==="Other") - (b==="Other") || first(groups.get(a)) - first(groups.get(b)));
    order = keys.flatMap(k=>groups.get(k));
    order._keys = keys;
  }
  const head = (g)=>{ const ts = groups.get(g), left = ts.filter(t=>!t.done).length, folded = !!(state.taskFold||{})[g], timed = ts.filter(t=>!t.done && t.from!=null && t.date===dk);
    const span = timed.length ? ` · ${fmt(Math.min(...timed.map(t=>t.from)))}–${fmt(Math.max(...timed.map(t=>t.to)))}` : "";
    return `<li class="tgroup ${folded?"folded":""}" data-g="${esc(g)}" style="--cc:${classColor(g)}"><button class="tg-btn" aria-expanded="${!folded}"><span class="tg-dot"></span><b>${esc(g)}</b><span class="tg-sub">${left ? `${left} left` : "all done"}${span}</span><span class="tg-chev">${CHEV}</span></button></li>`; };
  const row = (t)=>`
    <li class="${t.done?"done":""} ${byClass && (state.taskFold||{})[taskGroupOf(t)] ? "hid" : ""}" data-id="${t.id}" style="--cc:${classColor(byClass ? taskGroupOf(t) : t.subject)}">`;
  let lastG = null;
  $("taskList").innerHTML = list.length ? `<li class="tgroup-bar"><span class="muted small">${byClass ? "By class" : "By time"}</span><button class="sh-link tg-mode">${byClass ? "Show by time" : "Group by class"}</button></li>` + order.map(t=>{
    let h = ""; if(byClass){ const g = taskGroupOf(t); if(g!==lastG){ h = head(g); lastG = g; } }
    return h + row(t) + `
      <input type="checkbox" ${t.done?"checked":""}>
      <span class="tmain"><span class="t">${esc(t.text)}</span>
        <span class="tmeta">${t.from!=null && t.date===dk ? `<span class="tag time">${fmt(t.from)}–${fmt(t.to)}</span>`:""}<span class="tag subj" style="--cc:${classColor(t.subject)}">${esc(t.subject)}</span>${!t.done && t.starter ? `<button class="tag wait easy" title="This kept getting pushed, so today it's only a ${STARTER_LEN} min start: ${esc(stepOf(t))}. Click to start">short start</button>` : !t.done && (t.date<dk || (t.carriedFrom && t.carriedFrom<dk)) && !waitTo.has(t.id) ? '<span class="tag carry">carried over</span>':''}${waitTo.has(t.id) ? `<button class="tag wait" title="${dueOf(t) ? `Due ${esc(shortDay(dueOf(t)))}, and today is full` : "No due date, and today is full"}. Click to move it to ${esc(shortDay(waitTo.get(t.id)))}">can wait · ${esc(shortDay(waitTo.get(t.id)).split(",")[0])}</button>` : ""}</span>
        ${t.desc ? `<span class="tdesc-row"><span class="tdesc">${esc(taskDesc(t))}</span><button class="tmore" title="See the whole description">More</button></span>` : ""}</span>
      ${(t.prepFor || lockedForReview(t)) && !t.done ? `<button class="clk lkd" title="${String(t.recoUid||"").startsWith("f|") ? "Review the cards in Locked" : "Do it in Locked"}">${LOCKED_ICON}</button>` : ""}
      ${!t.done && missFor(t) ? `<button class="clk ms-open" title="Redo them in Locked">${ic("redo")}</button>` : ""}
      ${t.done ? "" : `${/^[rfm]\|/.test(t.recoUid||"") ? "" : `<button class="clk rev" title="Studied this? Spaced review brings it back tomorrow, then 2, 4, 7, 14 and 30 days apart">${ICON_REVIEW}</button>`}<button class="clk" title="${t.from!=null && t.date===dk ? "Change the time" : "Set a time"}">${ICON_CLOCK}</button>`}
      <button class="x" title="Delete">✕</button>
    </li>`; }).join("") : hint(`No tasks yet. Be specific ("Math 4.3 #1–20", not "math"). Add a time to put it on your schedule.`);
  const open = list.filter(t=>!t.done).length;
  $("taskCount").textContent = open ? `${open} left` : (list.length ? "✓" : "");
  renderPlanLine(); renderCalToday(); renderRecos();
}
$("taskList").addEventListener("click", async (e)=>{
  if(e.target.closest(".tg-mode")){ state.taskGroup = state.taskGroup==="time" ? "class" : "time"; await save("taskGroup"); renderTasks(); return; }
  const gh = e.target.closest(".tgroup[data-g]");
  if(gh){ const g = gh.dataset.g; state.taskFold = {...(state.taskFold||{})}; if(state.taskFold[g]) delete state.taskFold[g]; else state.taskFold[g] = true; await save("taskFold"); renderTasks(); return; }
  const li = e.target.closest("li[data-id]"); if(!li) return;
  const t = state.tasks.find(x=>x.id===li.dataset.id); if(!t) return;
  if(e.target.matches("input[type=checkbox]")){
    t.done = e.target.checked; t.doneOn = t.done?logical().dk:null; t.doneAt = t.done ? logical().mins : null;
    if(t.done) noteTime(t); else dropTime(t);
    if(t.done && t.recoUid) await finishSuggestion(t.recoUid);
    else if(t.done) offerReview(t);
    await syncTaskDone(t);                                         // ✓ it in Google Calendar too
  }
  else if(e.target.closest(".ms-open")){ openLocked({miss:"review", cls:missFor(t), all:t.prepTech==="mistakes" ? 1 : ""}); return; }
  else if(e.target.closest(".tmore, .tdesc")){ openDescPop(e.target.closest(".tdesc-row"), t); return; }
  else if(e.target.closest(".tag.easy")){ easyStart(t); return; }
  else if(e.target.closest(".tag.wait")){ moveWaiting([t.id]); return; }
  else if(e.target.closest(".rev")){ await addReview(t.text, t.subject); return; }
  else if(e.target.closest(".lkd")){ openLocked(t.prepFor ? {test:t.prepFor, tech:t.prepTech, task:t.id} : lockedForReview(t)); return; }
  else if(e.target.matches(".x")){ state.tasks = state.tasks.filter(x=>x!==t);
    if(/^[rfm]\|/.test(t.recoUid||"") && !t.done){ state.recoHidden[t.recoUid+"|"+logical().dk] = true; await save("recoHidden"); } }   // a deleted review stays off until tomorrow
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
// "More" on a task: its whole description in a small pop-up, where you can also edit it
// a task that came from a Canvas assignment (a Suggestion or study session for it): that assignment
function canvasFor(t){ const u = t && (t.recoUid || t.prepFor); if(!u || !/^k\|/.test(u)) return null; return (state.canvasItems||[]).find(x=>"k|"+x.id===u) || null; }
function canvasExtra(cv){
  if(!cv) return "";
  return (cv.notes ? `<div class="tp-desc tp-canvas"><b>From Canvas</b><br>${esc(cv.notes.trim()).replace(/\n/g,"<br>")}</div>` : "")
    + (/^https:\/\//.test(cv.url||"") ? `<a class="tp-link" href="${esc(cv.url)}" target="_blank" rel="noopener">Open in Canvas ↗</a>` : "");
}
function openDescPop(anchor, t){
  closeTaskPop(true);
  const pop = document.createElement("div"); pop.className = "task-pop desc-pop"; pop.id = "taskPop"; pop.setAttribute("role","dialog");
  const dk = logical().dk;
  pop.innerHTML = `
    <div class="tp-tags">${t.subject && t.subject!=="Other" ? `<span class="tp-tag">${esc(t.subject)}</span>` : ""}${t.from!=null && t.date===dk ? `<span class="tp-tag soft">${fmt(t.from)}–${fmt(t.to)}</span>` : ""}</div>
    <div class="tp-title">${esc(t.text)}</div>
    <div class="tp-desc">${esc(taskDesc(t)).replace(/\n/g,"<br>")}</div>${(hx=>hx ? `<details class="tp-ex"><summary>Show me an example</summary>${howExample(hx)}</details>` : "")(taskHow(t))}${canvasExtra(canvasFor(t))}
    <div class="tp-actions"><button class="ghost mini tp-editbtn">Edit</button>${t.prepFor && !t.done ? `<button class="ghost mini tp-locked">${LOCKED_ICON} Locked</button>` : ""}<button class="primary mini tp-close">Close</button></div>`;
  document.body.appendChild(pop);
  anchor.classList.add("tp-from"); pop._anchor = anchor;
  placeTaskPop(pop); requestAnimationFrame(()=>pop.classList.add("open"));
  pop.querySelector(".tp-close").onclick = ()=>closeTaskPop();
  const ex = pop.querySelector(".tp-ex"); if(ex) ex.addEventListener("toggle", ()=>{ placeTaskPop(pop);
    const box = ex.querySelector(".hx"); if(!ex.open || !box) return;
    const over = pop.offsetTop + pop.offsetHeight - (innerHeight - 12); if(over <= 0) return;
    box.style.maxHeight = Math.max(90, box.offsetHeight - over) + "px";
    const still = pop.offsetTop + pop.offsetHeight - (innerHeight - 12); if(still > 0) pop.style.top = Math.max(12, pop.offsetTop - still) + "px"; });       // the example makes it taller, so keep it on screen
  const lk = pop.querySelector(".tp-locked"); if(lk) lk.onclick = ()=>{ closeTaskPop(true); openLocked({test:t.prepFor, tech:t.prepTech, task:t.id}); };
  pop.querySelector(".tp-editbtn").onclick = (ev)=>{
    const d = pop.querySelector(".tp-desc"), ta = document.createElement("textarea"); ta.className = "tp-edit"; ta.rows = 4; ta.value = taskDesc(t);
    d.replaceWith(ta); ta.focus(); ev.target.remove();
    pop.querySelector(".tp-close").textContent = "Save";
    pop.querySelector(".tp-close").onclick = async ()=>{ t.desc = ta.value.trim(); await save("tasks"); closeTaskPop(); renderTasks(); };
    placeTaskPop(pop);
  };
}
// Edit a task's description right in the list (Enter or click away saves, Esc cancels, empty removes it)
function editTaskDesc(el, t){
  const inp = document.createElement("input"); inp.className = "tdesc-edit"; inp.value = taskDesc(t);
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
  const v = $("taskTime").value, ve = $("taskEnd").value;
  if(taskTimeTouched && v){
    const [h,mm] = v.split(":").map(Number), from = dayMin(h*60+mm);
    let to;
    if(ve){ const [eh,em] = ve.split(":").map(Number); to = dayMin(eh*60+em); if(to <= from) to += 1440; }
    else to = from + (p.from!=null ? p.to - p.from : 60);           // keep a typed length, else 1 hour
    return {from, to};
  }
  if(taskTimeTouched && !v) return {from:null, to:null};          // cleared on purpose: next free block
  return {from:p.from, to:p.to};
}
function taskPreview(){
  const raw = $("taskInput").value;
  if(!taskTimeTouched){ const q = raw.trim() ? parseTask(raw) : {from:null}; $("taskTime").value = q.from!=null ? hm(q.from) : ""; $("taskEnd").value = q.from!=null ? hm(q.to) : ""; }
  openTaskMore(true);
  if(!raw.trim()){ $("taskHint").textContent = ""; return; }
  const p = {...parseTask(raw)}; Object.assign(p, taskTimes(p));
  const subj = $("taskSubject").value==="Auto" ? detectSubject(p.text) : $("taskSubject").value;
  const auto = p.from==null && autoSchedOn() && !taskTimeTouched ? autoPreview(p.text, subj) : null;
  $("taskHint").innerHTML = (p.from!=null ? `${ic("pin")} ${fmt(p.from)}–${fmt(p.to)} on today's schedule`
      : auto && auto.wait ? `→ today's full, so it can wait till ${esc(shortDay(auto.wait).split(",")[0])}`
      : auto && auto.s!=null ? `→ about ${fmt(auto.s)}–${fmt(auto.e)} on today's schedule` : "→ goes into your next free block")
    + (subj!=="Other" ? ` · ${esc(subj)}` : "") + (auto && auto.s!=null ? guessHint(p.text, subj) : "");
}
$("taskInput").addEventListener("input", taskPreview);
$("taskSubject").addEventListener("change", taskPreview);
$("taskTime").addEventListener("input", ()=>{ taskTimeTouched = true; taskPreview(); });
$("taskEnd").addEventListener("input", ()=>{ taskTimeTouched = true; if(!$("taskTime").value){ $("taskTime").value = $("taskEnd").value; } taskPreview(); });
// the class / time / description row only shows while you're adding a task
function openTaskMore(force){
  const f = $("taskForm"), on = force || !!$("taskInput").value.trim() || f.contains(document.activeElement);
  f.classList.toggle("adding", on);
}
$("taskForm").addEventListener("focusin", ()=>openTaskMore(true));
$("taskForm").addEventListener("focusout", ()=>setTimeout(()=>{ if(!document.querySelector(".gp.open")) openTaskMore(false); }, 120));
$("taskForm").addEventListener("submit", async (e)=>{
  e.preventDefault();
  const raw = $("taskInput").value.trim(); if(!raw) return;
  const p = parseTask(raw), tm = taskTimes(p), desc = $("taskDesc").value.trim();
  const subject = $("taskSubject").value==="Auto" ? detectSubject(p.text) : $("taskSubject").value;
  const t = {id:Math.random().toString(36).slice(2), text:p.text, subject, date:logical().dk, done:false, from:tm.from, to:tm.to, ...(desc ? {desc} : {})};
  if(tm.from!=null) t.timeSet = true;                                 // a time you typed stays put
  else if(taskTimeTouched) t.noAuto = true;                           // you cleared the time on purpose: no time
  state.tasks.push(t);
  $("taskInput").value = ""; $("taskDesc").value = ""; $("taskTime").value = ""; $("taskEnd").value = ""; taskTimeTouched = false; $("taskHint").textContent = "";
  if(t.from==null && autoSchedOn() && !t.noAuto){                     // no time: it gets the next open spot today
    t.est = guessLen(t);
    const plan = balanceOn() ? todayPlan() : null;
    if(autoPlace(t, plan)) toast(`On today's schedule at ${fmt(t.from)}`, `${esc(t.text)} · ${fmt(t.from)}–${fmt(t.to)}. Drag it in Schedule to move it.`);
    else if(plan && plan.waitIds.has(t.id)){ const w = plan.wait.find(x=>x.t.id===t.id); toast("Today's already full", `${esc(t.text)} can wait till ${esc(shortDay(w.to))}, so it didn't take a spot today.`); }
    else toast("No open spot left today", `${esc(t.text)} is still in Today's tasks.`);
  }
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
    if(it.local.taskId && gtMode()) queueMove({kind:"task", id:it.local.taskId, list:it.local.list, date:dk});
    else if(it.local.eventId) queueMove({kind:"event", id:it.local.eventId, date:dk});
  } else {
    state.calMoves[key] = dk; await save("calMoves");
    if(len && state.calEnds[key]){ state.calEnds[key] = addDays(dk, len); await save("calEnds"); }
    if(it.src==="cal" && it.calUid) queueMove({kind:"event", id:it.calUid, date:dk});
    if(it.src==="gt" && it.gt) queueMove({kind:"task", id:it.gt.id, list:it.gt.list, date:dk});
    if(it.src==="canvas" && it.canvas.task && gtMode()) queueMove({kind:"task", id:it.canvas.task.id, list:it.canvas.task.list, date:dk});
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
    try{ r = await gtasksCall(q.kind==="edit" ? {action:"editTask", id:q.id, list:q.list, title:q.title}
                            : q.kind==="task" ? {action:"moveTask", id:q.id, list:q.list, date:q.date}
                            : q.kind==="span" ? {action:"spanEvent", id:q.id, cal:todoCalendarId()||null, start:q.start, end:q.end}
                                              : {action:"moveEvent", id:q.id, cal:todoCalendarId()||null, date:q.date}); }
    catch(e){ return; }                                             // offline: try again next sync
    if(r && (r.ok || /not found/i.test(r.error||"") || Array.isArray(r.tasks))){
      state.moveQueue = (state.moveQueue||[]).filter(x=>x!==q && !(x.id===q.id && x.kind===q.kind && x.date===q.date && x.end===q.end && x.title===q.title));
      await save("moveQueue");
      if(q.kind==="task" && r.ok){ state.gtMovedAt = {...(state.gtMovedAt||{}), [q.id]: Date.now()}; await save("gtMovedAt"); }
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
  if(!dragKey && !prepDrag) return; const c = e.target.closest(".cal-cell[data-d]"); if(!c) return;
  e.preventDefault(); e.dataTransfer.dropEffect = "move";
  document.querySelectorAll(".drop-over").forEach(x=>{ if(x!==c) x.classList.remove("drop-over"); }); c.classList.add("drop-over");
});
$("calGrid").addEventListener("dragleave", e=>{ const c = e.target.closest(".cal-cell"); if(c && !c.contains(e.relatedTarget)) c.classList.remove("drop-over"); });
$("calGrid").addEventListener("drop", e=>{
  const c = e.target.closest(".cal-cell[data-d]");
  if(c && prepDrag){ e.preventDefault(); const id = prepDrag; prepDrag = null; moveStudy(id, c.dataset.d); return; }
  if(!c || !dragKey) return;
  e.preventDefault(); const k = dragKey; dragKey = null;
  // grabbed a later day of a multi-day item? shift the whole thing by the same amount
  const it = upcomingItems(true).find(x=>x.key===k);
  const target = (it && it.date && dragFrom) ? addDays(ymd(it.date), daysBetween(dragFrom, c.dataset.d)) : c.dataset.d;
  moveItem(k, target);
});
// a study session from a test plan (the day pills in Test prep) → any day in the calendar before the test
let prepDrag = null;
document.addEventListener("dragstart", e=>{
  const pd = e.target.closest && e.target.closest(".pd[data-tid], .wk-task[data-tid][draggable=\"true\"]"); if(!pd) return;
  prepDrag = pd.dataset.tid; pd.classList.add("dragging");
  e.dataTransfer.effectAllowed = "move"; e.dataTransfer.setData("text/plain", pd.title);
  $("calGrid").classList.add("drag-on");
});
document.addEventListener("dragend", e=>{
  if(!prepDrag && !(e.target.closest && e.target.closest(".pd, .wk-task"))) return;
  prepDrag = null; document.querySelectorAll(".pd.dragging,.wk-task.dragging,.drop-over").forEach(x=>x.classList.remove("dragging","drop-over"));
  $("calGrid").classList.remove("drag-on");
});
async function moveStudy(id, dk, quiet){
  const t = state.tasks.find(x=>x.id===id); if(!t || t.date===dk) return;
  const test = prepTests().find(x=>x.uid===t.prepFor);
  if(dk < logical().dk) return toast("That day's already gone", "Pick today or a day after.");
  if(test && dk >= test.dk) return toast("That's not before the test", `Pick a day before ${dayLabel(test.dk)}.`);
  const from = t.date, was = {from:t.from, to:t.to}, len = t.from!=null ? t.to-t.from : 30;
  t.date = dk; t.from = t.to = null;                       // find it a spot on the new day: your set time if it has one, else a free spot
  let slot = null;
  if(t.fixedTime){ let s = dayMin(hhmmToMin(t.fixedTime)), hit;
    while((hit = state.tasks.find(x=>x!==t && x.date===dk && x.from!=null && s < x.to && s+len > x.from))) s = hit.to;
    slot = {s, e:s+len}; }
  else slot = (t.timeSet ? null : homeSlot(dk, len, t)) || findSlotOn(dk, len, taskClass(t));
  t.from = slot ? slot.s : null; t.to = slot ? slot.e : null;
  await save("tasks"); renderAll();
  if(!quiet) toast("Moved", `${esc(t.text)} → ${dayLabel(dk)}${t.from!=null ? " · "+fmt(t.from) : ""}`,
    async ()=>{ t.date = from; t.from = was.from; t.to = was.to; await save("tasks"); renderAll(); });
}
function renderUpcoming(anim){
  if(state.calMode && state.calMode!=="month"){ renderCalOther(anim); return; }
  const today = logical().date, todayK = ymd(today);
  $("calGrid").className = "cal-grid"; calModeBtns();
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
    const tks = dayTasks(k, byDay), room = Math.max(0, 2 - its.length);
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
      return `<span class="cal-chip ${isTestTitle(it.title)?"test":""} ${cls}" draggable="true" data-key="${esc(it.key)}" data-day="${k}" title="${esc(it.title)} (drag to move${last ? ", drag the right edge to make it longer" : ""})">${label}${last ? delBtn("", it.title) + `<i class="cal-rs" aria-hidden="true"></i>` : ""}</span>`;
    }).join("")
      + tks.slice(0, room).map(t=>`<span class="wk-task mo-task" data-tid="${esc(t.id)}" ${t.prepFor ? `draggable="true"` : ""} title="${esc(t.text)}${t.from!=null ? " · "+fmt(t.from) : ""}">${esc(t.text)}${delBtn("", t.text)}</span>`).join("")
      + (its.length + tks.length > 2 ? `<span class="cal-more">+${its.length + tks.length - Math.min(2, its.length) - Math.min(room, tks.length)} more</span>` : "");
    const study = tks.some(t=>t.prepFor);
    html += `<button class="${cls}${study?" study":""}" data-d="${k}"><span class="n">${dnum}</span>${chips}</button>`;
  }
  const g = $("calGrid"); g.innerHTML = html;
  if(anim){ g.classList.remove("anim-next","anim-prev"); void g.offsetWidth; g.classList.add(anim); }
  renderCalDay(byDay); renderPrep(); calStatusLine();
}
function calStatusLine(){
  const bits = [], pill = $("upPill"); if(pill) pill.textContent = gtMode() ? "Google Tasks" : "To-do";
  if(!state.todoUrl && !state.tasksUrl){ $("calStatus").innerHTML = showHints ? `<a href="#" id="connectLink">Connect Google</a> to fill this in.` : ""; const cl = $("connectLink"); if(cl) cl.onclick = (e)=>{ e.preventDefault(); openSettings("tasksUrl"); }; return; }
  if(gtMode()) bits.push(state.gtasksError ? "Google Tasks sync issue: "+state.gtasksError : state.gtasksAt ? `Google Tasks synced ${new Date(state.gtasksAt).toLocaleTimeString([], {hour:"numeric",minute:"2-digit"})}` : "Syncing…");
  else if(state.todoUrl) bits.push(state.todoError ? "To-do calendar sync issue: "+state.todoError : state.todoAt ? `Synced ${new Date(state.todoAt).toLocaleTimeString([], {hour:"numeric",minute:"2-digit"})}` : "Syncing…");
  if(state.tasksUrl && state.gtasksError && !gtMode()) bits.push("Google Tasks: using the last list it got");
  $("calStatus").textContent = bits.join(" · ");
}
// ===== Day / Week / Year views (like Google Calendar). Month is renderUpcoming above. =====
// Every day box is a .cal-cell[data-d], so clicking a day, the day peek, and dragging things onto a day all work the same.
let calFocus = null, calYearView = null;
const DOW3 = ["SUN","MON","TUE","WED","THU","FRI","SAT"];
const kDate = (k)=>{ const [y,m,d] = k.split("-").map(Number); return new Date(y,m-1,d); };
const weekStart = (k)=> addDays(k, -((kDate(k).getDay()+6) % 7));          // Monday
function calModeBtns(){ const m = state.calMode || "month"; document.querySelectorAll("#calModes button").forEach(b=>{ const on = b.dataset.mode===m; b.classList.toggle("on", on); b.setAttribute("aria-selected", on); });
  const t = {day:"day", week:"week", month:"month", year:"year"}[m]; $("calPrev").title = "Previous " + t; $("calNext").title = "Next " + t;
  $("calGrid").title = m==="month" ? "Scroll here to change months" : ""; }
async function setCalMode(m, k){
  state.calMode = m; save("calMode");
  if(k){ calFocus = calSel = k; if(m==="month"){ const d = kDate(k); calView = {y:d.getFullYear(), m:d.getMonth()}; calUserMoved = true; } }
  if(!calFocus) calFocus = calSel || logical().dk;
  renderUpcoming();
}
document.getElementById("calModes").addEventListener("click", e=>{ const b = e.target.closest("button[data-mode]"); if(!b) return;
  const k = state.calMode==="month" && calSel ? calSel : (calFocus || calSel); setCalMode(b.dataset.mode, k); });
// your tasks on a day (the little lighter chips): study sessions, timed tasks, and plain tasks with just a date.
// Finished ones are left off so the calendar stays clean. A plain task with the same name as a calendar thing that day isn't drawn twice.
function dayTasks(k, byDay){
  const names = new Set(((byDay || calItemsByDay())[k] || []).map(it=>norm(it.title)));
  return state.tasks.filter(t=>t.date===k && !t.done && (t.prepFor || t.from!=null || !names.has(norm(t.text)))).sort((a,b)=>(a.from??9e9)-(b.from??9e9));
}
const itTime = (it)=> it.date && !it.allDay ? it.date.toLocaleTimeString([], {hour:"numeric", minute:"2-digit"}).replace(/\s?([AP])M/i, (x,a)=>a.toLowerCase()) : "";
function renderCalOther(anim){
  const mode = state.calMode, todayK = logical().dk, g = $("calGrid"), byDay = calItemsByDay();
  calModeBtns();
  if(!calFocus) calFocus = calSel || todayK;
  let html = "";
  if(mode==="week"){
    const s = weekStart(calFocus), e = addDays(s, 6), a = kDate(s), b = kDate(e);
    $("calMonth").textContent = a.getMonth()===b.getMonth() ? `${MONTHS[a.getMonth()].slice(0,3)} ${a.getDate()} – ${b.getDate()}` : `${MONTHS[a.getMonth()].slice(0,3)} ${a.getDate()} – ${MONTHS[b.getMonth()].slice(0,3)} ${b.getDate()}`;
    $("calYear").textContent = b.getFullYear();
    for(let i=0;i<7;i++){
      const k = addDays(s, i), d = kDate(k), its = byDay[k] || [], tks = dayTasks(k, byDay);
      html += `<button class="cal-cell wk-col ${k===todayK?"today":""} ${k<todayK?"past":""} ${k===calSel?"sel":""}" data-d="${k}">
        <span class="wk-h"><span class="wk-dow">${DOW3[d.getDay()]}</span><span class="n wk-n" data-goday="${k}" title="Open this day">${d.getDate()}</span></span>
        ${its.map(it=>`<span class="cal-chip ${isTestTitle(it.title)?"test":""}" draggable="true" data-key="${esc(it.key)}" data-day="${k}" title="${esc(it.title)} (drag to move)">${itTime(it) ? `<i>${itTime(it)}</i>` : ""}${esc(it.title)}${delBtn("", it.title)}</span>`).join("")}
        ${tks.map(t=>`<span class="wk-task ${t.done?"done":""}" data-tid="${esc(t.id)}" ${t.prepFor && !t.done ? `draggable="true"` : ""} title="${esc(t.text)}${t.from!=null ? " · "+fmt(t.from) : ""}">${t.from!=null ? `<i>${fmt(t.from)}</i>` : ""}${esc(t.text)}${delBtn("", t.text)}</span>`).join("")}
      </button>`;
    }
    g.className = "cal-grid cal-week";
  } else if(mode==="day"){
    const k = calFocus, d = kDate(k), its = byDay[k] || [], tks = dayTasks(k, byDay);
    $("calMonth").textContent = d.toLocaleDateString(undefined, {weekday:"short", month:"short", day:"numeric"}); $("calYear").textContent = d.getFullYear();
    const allDay = its.filter(it=>!itTime(it)), timed = its.filter(it=>itTime(it));
    const H0 = 6, H1 = 24, PX = 40;                                       // 6 am to midnight, 40px an hour
    const top = (min)=> Math.max(0, (min/60 - H0) * PX);
    let hours = ""; for(let h=H0; h<H1; h++) hours += `<div class="dv-hr" style="top:${(h-H0)*PX}px"><span>${h%12||12} ${h<12?"am":"pm"}</span></div>`;
    const ev = [
      ...timed.map(it=>{ const m = it.date.getHours()*60 + it.date.getMinutes(); return {s:m, e:m+45, html:`<span class="cal-chip dv-ev ${isTestTitle(it.title)?"test":""}" draggable="true" data-key="${esc(it.key)}" data-day="${k}" style="top:${top(m)}px;height:${Math.max(22, .75*PX)}px" title="${esc(it.title)}"><i>${itTime(it)}</i> ${esc(it.title)}${delBtn("", it.title)}</span>`}; }),
      ...tks.filter(t=>t.from!=null).map(t=>({s:t.from%1440, e:(t.from%1440)+(t.to-t.from), html:`<span class="wk-task dv-ev ${t.done?"done":""}" data-tid="${esc(t.id)}" ${t.prepFor && !t.done ? `draggable="true"` : ""} style="top:${top(t.from%1440)}px;height:${Math.max(22, (t.to-t.from)/60*PX)}px" title="${esc(t.text)}"><i>${fmt(t.from)}–${fmt(t.to)}</i> ${esc(t.text)}${delBtn("", t.text)}</span>`}))];
    const now = new Date(), nowM = now.getHours()*60 + now.getMinutes();
    html = `<button class="cal-cell dv ${k===todayK?"today":""}" data-d="${k}">
      ${allDay.length || tks.some(t=>t.from==null) ? `<span class="dv-all">${allDay.map(it=>`<span class="cal-chip ${isTestTitle(it.title)?"test":""}" draggable="true" data-key="${esc(it.key)}" data-day="${k}" title="${esc(it.title)}">${esc(it.title)}${delBtn("", it.title)}</span>`).join("")}${tks.filter(t=>t.from==null).map(t=>`<span class="wk-task ${t.done?"done":""}" data-tid="${esc(t.id)}" ${t.prepFor && !t.done ? `draggable="true"` : ""}>${esc(t.text)}${delBtn("", t.text)}</span>`).join("")}</span>` : ""}
      <span class="dv-scroll"><span class="dv-body" style="height:${(H1-H0)*PX}px">${hours}${ev.map(x=>x.html).join("")}${k===todayK && nowM/60>=H0 ? `<span class="dv-now" style="top:${top(nowM)}px"></span>` : ""}</span></span>
      ${!its.length && !tks.length ? `<span class="dv-empty">Nothing on this day yet. Click to add something.</span>` : ""}
    </button>`;
    g.className = "cal-grid cal-dayv";
  } else {                                                                     // year: 12 little months
    const y = calYearView || kDate(calFocus).getFullYear(); calYearView = y;
    $("calMonth").textContent = y; $("calYear").textContent = "";
    for(let m=0;m<12;m++){
      const first = new Date(y, m, 1), days = new Date(y, m+1, 0).getDate(), lead = (first.getDay()+6) % 7;
      let cells = ["M","T","W","T","F","S","S"].map(x=>`<span class="yr-dow">${x}</span>`).join("") + "<span></span>".repeat(lead);
      for(let d=1; d<=days; d++){ const k = `${y}-${pad(m+1)}-${pad(d)}`, n = (byDay[k]||[]).length + dayTasks(k, byDay).length, test = (byDay[k]||[]).some(it=>isTestTitle(it.title)), st = state.tasks.some(t=>t.date===k && t.prepFor && !t.done);
        cells += `<span class="yr-d ${k===todayK?"today":""} ${n?"has":""} ${test?"test":""} ${st?"study":""}" data-yd="${k}" title="${n ? `${n} thing${n>1?"s":""}` : ""}">${d}</span>`; }
      html += `<div class="yr-m"><span class="yr-name" data-ym="${y}-${m}" title="Open ${MONTHS[m]}">${MONTHS[m]}</span><div class="yr-grid">${cells}</div></div>`;
    }
    g.className = "cal-grid cal-year";
  }
  g.innerHTML = html;
  if(anim){ g.classList.remove("anim-next","anim-prev"); void g.offsetWidth; g.classList.add(anim); }
  if(mode==="day"){ const sc = g.querySelector(".dv-scroll"); if(sc){ const first = Math.min(...[...sc.querySelectorAll(".dv-ev")].map(x=>parseFloat(x.style.top)), (Math.max(new Date().getHours(), 7)-6)*40); sc.scrollTop = Math.max(0, (isFinite(first) ? first : 0) - 40); } }
  renderCalDay(byDay); renderPrep(); calStatusLine();
}
// year view: a day opens that day, a month name opens that month. Week view: the date number opens that day.
$("calGrid").addEventListener("click", e=>{
  const yd = e.target.closest(".yr-d[data-yd]"); if(yd){ e.stopImmediatePropagation(); setCalMode("day", yd.dataset.yd); return; }
  const ym = e.target.closest(".yr-name[data-ym]"); if(ym){ e.stopImmediatePropagation(); const [y,m] = ym.dataset.ym.split("-").map(Number); setCalMode("month", `${y}-${pad(m+1)}-01`); return; }
  const gd = e.target.closest("[data-goday]"); if(gd){ e.stopImmediatePropagation(); setCalMode("day", gd.dataset.goday); return; }
}, true);
function renderCalDay(byDay){
  const box = $("calDay");
  const undated = upcomingItems(true).filter(x=>!x.date);
  let html = "";
  if(calSel){
    const [yy,mm,dd] = calSel.split("-").map(Number), d = new Date(yy,mm-1,dd);
    byDay = byDay || calItemsByDay();
    const its = byDay[calSel] || [], tks = dayTasks(calSel, byDay);
    const label = calSel===ymd(logical().date) ? "Today" : d.toLocaleDateString(undefined,{weekday:"long",month:"short",day:"numeric"});
    html += `<h3>${label}<button class="ghost addhere" data-d="${calSel}">+ Add on this day</button></h3><ul class="upcoming">`
      + (its.length ? its.map(it=>`<li data-key="${esc(it.key)}" draggable="true" title="Drag onto a day to move it"><span>${esc(it.title)}${it.endK ? ` <span class="muted small">· ${shortDay(ymd(it.date))} – ${shortDay(it.endK)}</span>` : ""}${it.pending ? ` <span class="tag ${state.tasksUrl?"carry":""}" title="${state.tasksUrl?"Will be added to Google Calendar the next time Lock In can reach Google":"Only in Lock In — set up Google sync in Settings to send it to Google Calendar"}">${state.tasksUrl?"⟳ not synced yet":"only here"}</span>`:""}${it.date && !it.allDay ? ` <span class="muted">· ${it.date.toLocaleTimeString([], {hour:"numeric",minute:"2-digit"})}</span>`:""}${it.list && it.list!=="My Tasks" ? ` <span class="list">· ${esc(it.list)}</span>`:""}</span>${delBtn("", it.title)}<button class="chk" title="Done — hide it">✓</button></li>`).join("")
                    : "")
      + tks.map(t=>`<li class="cd-task" data-tid="${esc(t.id)}"><span>${esc(t.text)} <span class="muted">· ${t.from!=null ? fmt(t.from) : t.prepFor ? "Study" : "Task"}</span></span>${delBtn("", t.text)}</li>`).join("")
      + (its.length || tks.length ? "" : `<li class="muted small">Nothing due.</li>`) + `</ul>`;
  }
  if(undated.length) html += `<h3 style="margin-top:12px">No date</h3><ul class="upcoming">` + undated.slice(0,8).map(it=>`<li data-key="${esc(it.key)}"><span>${esc(it.title)}</span><button class="chk" title="Done — hide it">✓</button></li>`).join("") + `</ul>`;
  box.innerHTML = html;
}
function calShift(delta){
  const mode = state.calMode || "month";
  if(mode==="day" || mode==="week"){ calFocus = addDays(calFocus || logical().dk, delta * (mode==="week" ? 7 : 1)); calSel = calFocus; renderUpcoming(delta>0 ? "anim-next" : "anim-prev"); return; }
  if(mode==="year"){ calYearView = (calYearView || logical().date.getFullYear()) + delta; renderUpcoming(delta>0 ? "anim-next" : "anim-prev"); return; }
  const d = new Date(calView.y, calView.m + delta, 1);
  calView = {y:d.getFullYear(), m:d.getMonth()}; calUserMoved = true; calSel = null;
  const t = logical().date; if(calView.y===t.getFullYear() && calView.m===t.getMonth()) calUserMoved = false;
  renderUpcoming(delta>0 ? "anim-next" : "anim-prev");
}
$("calPrev").onclick = ()=>calShift(-1);
$("calNext").onclick = ()=>calShift(1);
$("calTodayBtn").onclick = ()=>{ if(state.calMode && state.calMode!=="month"){ calFocus = calSel = logical().dk; calYearView = null; renderUpcoming(); return; } const back = calView && (calView.y*12+calView.m) > (logical().date.getFullYear()*12+logical().date.getMonth()); calUserMoved = false; calSel = null; renderUpcoming(back ? "anim-prev" : "anim-next"); };
// scroll over the calendar to move between months (like Google Calendar)
let calWheelAt = 0, calWheelAcc = 0;
$("calGrid").addEventListener("wheel", e=>{
  if(state.calMode==="day" || e.target.closest(".wk-col")) return;     // the day's timeline and week columns scroll normally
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
  const k = c.dataset.d;
  if(calSel !== k){ calSel = k; renderUpcoming(); }
  if(!chip){ if(!(peekClosed.d===k && Date.now()-peekClosed.at < 350)) openDayPeek(k); return; }
  if(chip){ const again = document.querySelector(`#calGrid .cal-chip[data-key="${CSS.escape(chip.dataset.key)}"]`); openTaskPop(chip.dataset.key, again || chip); }
});
$("calDay").addEventListener("click", async e=>{
  if(e.target.matches(".addhere")){ openMakePop(e.target, e.target.dataset.d); return; }
  if(!e.target.matches(".chk")){ const li = e.target.closest("li[data-key]"); if(li) openTaskPop(li.dataset.key, li.firstElementChild || li); return; }
  const li = e.target.closest("li[data-key]"); const it = upcomingItems(true).find(x=>x.key===li.dataset.key); if(!it) return;
  li.style.transition = "opacity .3s"; li.style.opacity = .3;
  await markItemDone(it, true);
  setTimeout(renderAll, 250);
});

// ===== Test prep + Projects (bottom of Coming up) =====
// Tests: a study plan you can shape: which days, which technique each day, how long, what time, and what's on it.
// Projects: long things (a science fair project due in March) broken into steps with their own dates, all editable.
const TECH = {
  // ev: how strong the research is (Dunlosky et al. 2013 review of learning techniques, plus the Learning Scientists' six strategies)
  learn:{t:"Learn it first", ev:"base", len:45, what:"Actually learning the stuff before you start quizzing yourself: going through the lessons, textbook, class notes or videos for anything you haven't really learned yet.", why:"Quizzing yourself makes memories stronger, but it can only strengthen something that's already there. In the classic testing-effect studies, students read the material first and then practiced recalling it (Roediger & Karpicke, 2006). So if there's stuff you missed or only skimmed, learn it first, then switch to the study techniques.", how:"Pick one topic you don't know yet. Read or watch it once carefully. Then close it and blurt: write everything you remember on a blank page, check it against the source, and fill in what you missed in a different color. Mark anything still confusing to ask about."},
  map:{t:"Brain dump + topic map", ev:"good", len:25, what:"A first session where you write down everything you already know about the test, then compare it to the study guide.", why:"It shows you right away what you know and what you don't, so the rest of your study time goes to the gaps instead of stuff you've already got.", how:"From memory, write every topic on the test and what you know about each. Then check the study guide for what you missed. That's your to-do list."},
  recall:{t:"Active recall", ev:"strong", len:45, what:"Pulling information out of your memory on purpose, instead of reading it again. It's also called retrieval practice.", why:"Every time you dig something up from memory, that memory gets stronger and easier to find next time (the “testing effect”). Rereading feels easier, but it doesn't do this.", how:"Close your notes. Answer questions on each topic from memory, then check and fix. Struggling to remember is what makes it stick."},
  blurt:{t:"Blurting", ev:"strong", len:30, what:"A fast form of active recall: one topic, a blank page, and everything you can remember, with no notes.", why:"It's active recall plus an instant gap check. The stuff you add in a different color afterward is exactly what you need to study.", how:"Pick one topic. Write everything you remember on a blank page, then check your notes in a different color and fill the gaps."},
  feynman:{t:"Feynman technique", ev:"good", len:30, what:"A method named after physicist Richard Feynman: if you can't explain something simply, you don't really understand it yet.", why:"Explaining forces you to connect ideas instead of just memorizing words. It also breaks the “I've seen this, so I know it” feeling, because you find out fast where you get stuck.", how:"Explain a topic in simple words, like teaching a 6th grader. Where you get stuck or use jargon is your gap: reread just that, then explain it again."},
  flash:{t:"Spaced flashcards (Leitner)", ev:"strong", len:25, what:"Flashcards sorted into boxes. Cards you know get reviewed less and less often; cards you miss come back every day.", why:"It mixes the two strongest techniques: testing yourself and spacing it out over days. Your time goes to the cards you actually struggle with.", how:"Cards you get right move to a box you review less often; ones you miss go back to box 1 and come up every day."},
  practice:{t:"Practice questions", ev:"strong", len:40, what:"Doing problems or questions without notes, the way you would on the test.", why:"It's active recall for skills. You practice using what you know, not just recognizing it, and you find mistakes before the test does.", how:"Do questions with no notes open, then check every answer. Write down why you missed any."},
  interleave:{t:"Interleaving", ev:"good", len:40, what:"Mixing different kinds of problems together instead of doing all of one type in a row.", why:"On a real test the problems are mixed, so you have to figure out which method to use. Interleaving practices exactly that. It feels harder, but you remember it better.", how:"Mix problem types from different sections instead of doing one type in a row. You learn to spot which method each problem needs."},
  elab:{t:"Ask why and how", ev:"good", len:30, what:"Asking yourself why each fact is true and how it connects to other things you know. The research name is “elaborative interrogation.”", why:"New facts stick better when they're linked to things already in your memory. Asking why builds those links.", how:"Elaborative interrogation: for each fact, ask “why is this true?” and “how does it connect to what I know?”, and answer in your own words."},
  selfexp:{t:"Self-explanation", ev:"good", len:30, what:"Explaining to yourself what's happening in each step of a worked example or solution.", why:"You learn the reason behind each step, not just the steps. That helps you solve new problems that don't look exactly like the example.", how:"Go through a worked example and explain each step to yourself: what was done and why. Then try a similar problem with no help."},
  dual:{t:"Dual coding", ev:"some", len:30, what:"Learning the same idea in two ways, words and a picture (a diagram, timeline or flowchart).", why:"Your brain stores words and images a little differently, so you get two ways to remember it. Drawing it also makes you figure out how the parts connect.", how:"Turn your notes into a diagram, timeline or flowchart, then explain the picture in words. Words + visuals give you two ways to remember."},
  examples:{t:"Concrete examples", ev:"some", len:25, what:"Tying each abstract idea to specific, real examples.", why:"Abstract ideas are hard to hold onto, while examples are easy to picture. Comparing a couple of examples helps you see the actual idea underneath.", how:"For each idea, find or make up 2 real examples, and say how each one shows the idea."},
  cornell:{t:"Cornell cue quiz", ev:"strong", len:30, what:"Turning your class notes into a quiz: a question in the margin for each chunk, with the answer hidden.", why:"Notes you only reread don't stick well. This turns notes you already have into active recall, with almost no extra work.", how:"Write a question for each chunk of notes in the margin. Cover the notes and answer the questions out loud."},
  mistakes:{t:"Fix your mistakes", ev:"good", len:30, what:"Going back to everything you got wrong and redoing it correctly.", why:"Mistakes show exactly where your understanding breaks. Fixing them, especially ones you felt sure about, is one of the fastest ways to raise your score.", how:"Redo everything you got wrong on homework, quizzes and practice. Add each mistake to a mistake list or flashcards."},
  test:{t:"Practice test", ev:"strong", len:45, what:"A full, timed, closed-notes run that copies the real test as closely as you can.", why:"It's active recall under real test pressure. It also shows where you run out of time or lose focus, and it makes the real thing feel familiar.", how:"Timed, closed-notes, like the real thing. Then go through every mistake. The best single way to prepare."},
  review:{t:"Light review", ev:"low", len:20, what:"A short, easy look over your mistake list and flashcards, usually the night before.", why:"On its own, rereading mostly makes things feel familiar without building much memory. As a quick refresh after real studying it's fine, and sleep matters more at that point.", how:"Skim your mistake list and flashcards. Rereading alone doesn't build much memory, so keep it short and sleep well."},
  worked:{t:"Worked examples", ev:"good", len:40, what:"Studying a fully solved problem step by step before you try one on your own.", why:"When a problem type is new, trying it cold mostly overloads your working memory. Studying solved examples first is one of the most repeated findings in math learning (the “worked-example effect,” Sweller). It works best paired with a similar problem you do alone right after.", how:"Pick 2–3 solved examples for each problem type. Cover the steps, guess the next one, then check. Right after, do a similar problem with no help."},
  outline:{t:"Timed outlines", ev:"good", len:30, what:"Planning answers to several likely essay prompts fast: a thesis and the main points with evidence, without writing the whole thing.", why:"Planning before writing is one of the biggest boosts in writing research (Graham & Perin, 2007). Quick outlines practice the hardest part of a timed essay, deciding what to argue, several times in one sitting.", how:"Find or guess 3–4 prompts. Give each one 7–8 minutes: thesis, 2–3 body points, and the evidence for each. No notes."},
  essay:{t:"Timed practice essay", ev:"strong", len:45, what:"Writing one full essay to a real prompt, timed and closed-notes, like on test day.", why:"It's practice testing for writing: you pull evidence from memory and organize it under time pressure. It also shows whether your timing works (lots of people run out of time before the conclusion).", how:"Set a timer for the real time limit. Plan for the first few minutes, then write. Don't stop to look things up: mark the gap and keep going."},
  rubric:{t:"Grade it with the rubric", ev:"good", len:30, what:"Scoring your own essay with the teacher's rubric or next to a strong sample essay, then rewriting the weakest part.", why:"Students who check their work against a rubric write better and plan better (Panadero et al., 2023 review). You see exactly what earns points instead of guessing.", how:"Score your essay line by line on the rubric. Compare it to a sample answer if you have one. Rewrite your weakest paragraph."},
  evidence:{t:"Evidence bank", ev:"good", len:30, what:"Collecting the quotes, examples, dates and facts you could use in any essay, grouped by theme, then quizzing yourself on them.", why:"In a timed essay you can only use evidence you can remember. Grouping it by theme links each fact to the argument it supports, and quizzing yourself makes it stick.", how:"Make a list by theme: 2–3 quotes or examples each, plus why each one matters. Then cover it and say each one from memory."},
  produce:{t:"Speak and write it", ev:"good", len:20, what:"Using the language yourself: saying and writing sentences from memory, not just recognizing words.", why:"Recognizing a word and producing it are different skills, and tests ask for both. Going from English into the language and making your own sentences builds the harder one (Swain's “output” idea).", how:"Look at English words or prompts and say or write them in the language. Make 5 sentences with this unit's grammar, out loud. Then check."},
  custom:{t:"Your own", ev:"", len:30, how:""},
};
// How to do a technique in THIS class (apply.js, shared with Locked): steps + an example for chem, history, math…
// It loads once the page is idle, so this can be null for the first moment. e: {title, topics?, kind?}
function howIn(tech, e){
  if(typeof Apply==="undefined" || !tech || tech==="custom") return null;
  const cls = detectSubject(e.title||""), tp = String(e.topics||"").trim();
  return Apply.get({tech, cls:cls==="Other" ? "" : cls, name:`${e.title||""} ${tp}`, topic:tp.length <= 60 && !/^(units?|ch(apters?|\.)?|periods?|modules?)?\s*[\d\s,&–-]+$/i.test(tp) ? tp : "", kind:e.kind || kindFor({uid:e.uid, title:e.title||""}).kind});
}
const howText = (x)=> x.steps.map((s,i)=>`${i+1}. ${s}`).join("\n");
const howExample = (x)=> !x || !x.ex ? "" : `<div class="hx"><div class="hx-h">What it looks like${x.ex.from && x.ex.from!==x.subjT ? ` (from ${esc(x.ex.from)})` : ""}: <span>${esc(x.ex.on)}</span></div>${x.ex.lines.map(([k,v])=>`<div class="hx-l"><b>${esc(k)}</b><span>${esc(v)}</span></div>`).join("")}</div>`;
// a study session's task: its class-specific how (older sessions only have the one-size-fits-all text)
function taskHow(t){
  if(!t || !t.prepFor || !t.prepTech) return null;
  const plan = prepPlan(t.prepFor)||{};
  return howIn(t.prepTech, {uid:t.prepFor, title:String(t.text||"").replace(/^[^:]*:\s*/,""), topics:plan.topics, kind:plan.kind});
}
function taskDesc(t){
  const d = t.desc||"", T = t.prepFor && TECH[t.prepTech]; if(!T || !T.how || !d.includes(T.how)) return d;
  const x = taskHow(t); return x ? d.replace(T.how, ()=>howText(x)) : d;
}
const TECH_ORDER = ["learn","recall","practice","test","flash","blurt","cornell","feynman","interleave","elab","selfexp","worked","dual","examples","evidence","outline","essay","rubric","produce","map","mistakes","review","custom"];
// the kinds of techniques, so you can tell them apart: what each one is for
const PEN_ICON = `<svg viewBox="0 0 24 24" width="15" height="15" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M4 20h4L19 9l-4-4L4 16z"/><path d="M13.5 6.5l4 4"/></svg>`;
const WAND_ICON = `<svg viewBox="0 0 24 24" width="18" height="18" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M4 20L15 9"/><path d="M14 4v3M19 9h-3M17.5 5.5l-2 2"/><path d="M19 14v2M18 15h2M9 4v2M8 5h2"/></svg>`;
const ASK_ICON = `<svg viewBox="0 0 24 24" width="18" height="18" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M5 5h14a2 2 0 0 1 2 2v8a2 2 0 0 1-2 2h-7l-4 3v-3H5a2 2 0 0 1-2-2V7a2 2 0 0 1 2-2z"/><path d="M9.8 9.2a2.2 2.2 0 1 1 3 2c-.5.3-.8.6-.8 1.2"/><path d="M12 14.6h.01"/></svg>`;
// "Build it with me": 3 questions → how many sessions, how long in total, and how much of it is learning new stuff
const ASK_QS = [
  {k:"size", t:"How big is the test?", opts:[["quiz","Quiz","short, one topic"],["unit","Unit test","a chapter or unit"],["big","Midterm or final","lots of units"]]},
  {k:"comfort", t:"How well do you know the stuff right now?", opts:[["new","Barely","most of it is new"],["some","Some of it","I know parts"],["solid","Pretty well","just need practice"],["well","Really well","a quick review is enough"]]},
  {k:"time", t:"How much time do you think you need?", sub:"In total, spread over the days before the test", opts:[["auto","You pick",""],["60","About 1 hr",""],["120","About 2 hr",""],["210","3 to 4 hr",""],["330","5+ hr",""]]},
];
const ASK_BASE = {quiz:60, unit:150, big:300}, ASK_MULT = {new:1.5, some:1.15, solid:.85, well:.55};
const askTotal = (a)=> Math.max(30, Math.round((ASK_BASE[a.size]||150) * (ASK_MULT[a.comfort]||1) / 15) * 15);
const BOOK_ICON = `<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M4 5.5A1.5 1.5 0 0 1 5.5 4H11v15H5.5A1.5 1.5 0 0 0 4 20.5z"/><path d="M20 5.5A1.5 1.5 0 0 0 18.5 4H13v15h5.5a1.5 1.5 0 0 1 1.5 1.5z"/></svg>`;
const TECH_GROUPS = [
  ["learn", "Learn it", "New stuff you haven't learned yet", ["learn"]],
  ["remember", "Remember it", "Pull it out of your memory", ["map","recall","blurt","flash","cornell"]],
  ["understand", "Understand it", "Get how and why it works", ["feynman","elab","selfexp","dual","examples"]],
  ["practice", "Practice it", "Do problems and tests", ["worked","practice","interleave","mistakes","test"]],
  ["write", "Write and speak it", "Essays and languages", ["evidence","outline","essay","rubric","produce"]],
  ["other", "Other", "", ["review","custom"]],
];
const TECH_SUB = {"learn": "Read or watch it, then blurt what you got", "map": "Write what you already know, find the gaps", "recall": "Answer from memory, then check", "blurt": "Write everything you remember on a blank page", "flash": "Cards, more often for the ones you miss", "cornell": "Cover your notes, quiz off the cue column", "feynman": "Explain it simply like you’re teaching it", "elab": "Keep asking why and how it works", "selfexp": "Explain each step to yourself as you go", "dual": "Turn it into a diagram or drawing", "examples": "Find real examples of each idea", "worked": "Study a solved one, then do a similar one", "practice": "Problems with no notes open", "interleave": "Mix different problem types together", "mistakes": "Redo everything you got wrong", "test": "Timed, like the real thing", "evidence": "Collect quotes and facts for essays", "outline": "Plan lots of prompts fast", "essay": "Write a full one under time", "rubric": "Grade your essay like the teacher would", "produce": "Say it and write it out loud", "review": "Skim notes, the night before", "custom": "Type your own thing in the note"};
// the path from learning it to actually knowing it
const STAGES = [["learn","Learn it"], ["practice","Practice it"], ["understand","Get better"], ["write","Test yourself"]];
const STAGE = (k, kind)=> phaseOf(k, kind || "general");
const techGroup = (k)=> TECH_GROUPS.find(g=>g[3].includes(k)) || TECH_GROUPS[TECH_GROUPS.length-1];
const techOptions = (sel)=> TECH_GROUPS.map(([,name,,keys])=>`<optgroup label="${esc(name)}">${keys.map(k=>`<option value="${k}" data-sub="${esc(TECH_SUB[k]||"")}" ${k===sel?"selected":""}>${esc(TECH[k].t)}</option>`).join("")}</optgroup>`).join("");
// ----- types of classes (Biglan 1973 fields + Anderson & Krathwohl 2001 knowledge types): each one gets its own order of techniques, session lengths, and how early it starts -----
// first = day 1, end = the last days (counted back from the test), mid = repeats in between
const PREP_KINDS_BASE = {
  math:{t:"Quantitative", s:"Quantitative", ex:"math, physics, stats, coding", days:6, first:"map", mid:["worked","practice","interleave"], end:["interleave","mistakes","test"], one:"practice", fill:"practice", lens:{map:20, practice:45, interleave:45, test:60},
    why:"Quantitative classes are about procedures: using steps and formulas to solve problems. These tests reward doing problems, not reading. Each problem type starts with worked examples, then practice, then mixed problem types (interleaving). In one classroom study, 7th graders who practiced mixed problems scored 72% on a surprise test a month later, vs 38% for practicing one type at a time (Rohrer et al., 2015). Sessions are longer, because problems take time."},
  science:{t:"Conceptual", s:"Conceptual", ex:"biology, chemistry, earth science", days:6, first:"map", mid:["feynman","dual","recall","selfexp"], end:["practice","mistakes","test"], one:"practice", fill:"recall", lens:{},
    why:"Conceptual classes are about how ideas connect: processes, systems and cause and effect. These tests mix understanding a process with using it. Explaining it in your own words and drawing it as a diagram builds the understanding; active recall and practice problems build the using. It ends with mixed questions and a practice test, the strongest technique in the research (Dunlosky et al., 2013)."},
  memory:{t:"Factual", s:"Factual", ex:"history, government, psych, terms", days:8, first:"map", mid:["flash","elab","flash","blurt","flash","dual"], end:["test","flash"], one:"flash", fill:"elab", lens:{map:25, flash:20, elab:20, blurt:20, dual:25, test:30},
    why:"Factual classes ask you to know lots of specific facts: names, dates, terms, definitions. For lots of facts, short sessions spread over more days beat long ones. Spacing is one of the strongest findings in memory research (Cepeda et al., 2006). So this plan starts earlier, with 20-minute flashcard sessions most days, plus “why” questions and timelines so facts connect to each other instead of floating around."},
  writing:{t:"Qualitative", s:"Qualitative", ex:"English, essays, DBQs, analysis", days:6, first:"evidence", mid:["outline","essay","rubric"], end:["essay","rubric","outline"], one:"outline", fill:"evidence", lens:{},
    why:"Qualitative classes are about interpreting and arguing: reading closely, making a claim and backing it up. An essay test is a skill test, so you practice writing instead of rereading. Build an evidence bank, outline lots of prompts fast (planning is one of the biggest boosts in writing research, Graham & Perin, 2007), write full timed essays, and grade them with the rubric (Panadero et al., 2023). The last day is quick outlines, not a tiring full essay."},
  language:{t:"Linguistic", s:"Linguistic", ex:"Spanish, French, Chinese", days:8, first:"map", mid:["flash","produce","practice"], end:["test","flash"], one:"flash", fill:"produce", lens:{map:20, flash:20, produce:20, practice:25, test:30},
    why:"Linguistic classes are skills you build, like an instrument: vocab, grammar, speaking and listening. Vocab sticks best with short reviews spread over many days (Bahrick et al., 1993), so this plan starts earlier with 20-minute sessions. It also has you produce the language, saying and writing it, because recognizing a word isn't the same as using it."},
  general:{t:"Mixed", s:"", ex:"a bit of everything", days:5, first:"map", mid:["recall","feynman","interleave","flash","blurt","elab"], end:["practice","mistakes","test"], one:"practice", fill:"recall", lens:{},
    why:"Mixed classes don't fit one type, so this is a balanced plan: map what you know, then active recall and spaced practice, ending with a practice test. Testing yourself and spreading study over days were the two strongest techniques in a big review of study research (Dunlosky et al., 2013)."},
};
const KIND_ORDER = ["math","science","memory","writing","language","general"];
// A class can be more than one type (like a science class that's half problems, or history with essays).
// A blend is saved as "math+science": its techniques take turns from each type, it starts as early as the earliest one,
// and lookups like PREP_KINDS["math+science"] / PHASES["math+science"] build it the first time it's asked for.
const kindParts = (k)=> String(k||"").split("+").filter(x=>PREP_KINDS_BASE[x]);
const kindKey = (parts)=>{ const p = KIND_ORDER.filter(k=>parts.includes(k)); return p.length ? p.join("+") : "general"; };
function weave(lists){                                   // take turns from each list, no repeats: [a,b] + [c,d] → a c b d
  const out = [], n = Math.max(...lists.map(l=>l.length));
  for(let i=0;i<n;i++) for(const l of lists) if(i < l.length && !out.includes(l[i])) out.push(l[i]);
  return out;
}
const firstSentence = (t)=> (String(t).match(/^[^.]*\./)||[t])[0];
const blendMemo = {};
function blendKind(key){
  const ks = kindParts(key).map(k=>PREP_KINDS_BASE[k]); if(ks.length < 2) return PREP_KINDS_BASE[ks.length ? kindParts(key)[0] : "general"];
  const lens = {}; for(const K of ks) for(const [t,n] of Object.entries(K.lens||{})) lens[t] = Math.max(lens[t]||0, n);
  const end = weave(ks.map(K=>K.end)).slice(0, Math.max(...ks.map(K=>K.end.length)));
  return {t:ks.map(K=>K.t).join(" + "), s:ks.map(K=>K.t).join(" + "), ex:ks.map(K=>K.ex.split(",")[0]).join(", "), days:Math.max(...ks.map(K=>K.days)),
    first:ks[0].first, mid:weave(ks.map(K=>K.mid)), end, one:ks[0].one, fill:ks[0].fill, lens,
    why:`This class mixes ${ks.length} types, so the plan blends them: the techniques take turns from each one, and it starts as early as the earliest type would. `
      + ks.map(K=>firstSentence(K.why)).join(" ")};
}
const PREP_KINDS = new Proxy(PREP_KINDS_BASE, {get(o, k){
  if(typeof k!=="string" || !k.includes("+")) return o[k];
  return blendMemo["k:"+k] || (blendMemo["k:"+k] = kindParts(k).length ? blendKind(k) : undefined); }});
// guess the kind from the test's name first, then from its class (name + keywords from Settings)
const KIND_RX = [
  ["writing", /essay|\bdbq\b|\bleq\b|timed writ|\bpaper\b/i],
  ["language", /spanish|french|german|chinese|mandarin|japanese|korean|latin\b|italian|arabic|hindi|portuguese|russian|\basl\b|language/i],
  ["memory", /vocab|terms\b|definitions/i],
  ["math", /math|calc|algebra|geometr|trig|\bstats?\b|statistic|physics|accounting|computer|coding|program|software|engineer|\bcs\b/i],
  ["science", /bio|chem|science|anatomy|physiol|earth|environment|astro|geolog|ecolog/i],
  ["memory", /hist|\bgov|civics|psych|sociol|geograph|econ|marketing|business|health|religion/i],
  ["writing", /english|\blit\b|literature|seminar|rhetoric|composition|poetry|novel|reading|writing/i],
];
const guessKind = (txt)=>{ for(const [k,rx] of KIND_RX) if(rx.test(txt||"")) return k; return ""; };
function kindFor(e){
  const plan = prepPlan(e.uid); if(plan && PREP_KINDS[plan.kind]) return {kind:plan.kind, from:"plan"};
  const subj = detectSubject(e.title), mine = (state.prepKinds||{})[subj];
  if(subj!=="Other" && PREP_KINDS[mine]) return {kind:mine, from:"class"};
  let k = guessKind(e.title || e.name); if(k) return {kind:k, from:"name"};
  const c = CLASSES.find(c=>c.name===subj);
  k = c && guessKind(c.name+" "+(c.keys||"")); if(k) return {kind:k, from:"name"};
  return {kind:"general", from:"default"};
}
const lenFor = (tech, kind)=>{ const m = ((PREP_KINDS[kind]||PREP_KINDS.general).lens||{})[tech] || (TECH[tech]||TECH.custom).len; return balanceOn() ? Math.min(MAX_SESSION, m) : m; };   // focused sessions, not marathons
const EV_LABEL = {base:"Do this first", strong:"Strong evidence", good:"Good evidence", some:"Some evidence", low:"Weak alone"};
const LENS = [15,20,25,30,40,45,60,75,90,120];
const prepPlan = (uid)=> (state.prepPlans||{})[uid] || null;
function prepTests(){
  const today = logical().date;
  return schoolEvents().filter(e=>isTestTitle(e.title)).map(e=>{
    const day = new Date(e.start); day.setHours(0,0,0,0);
    return {...e, days:Math.round((day - today)/864e5), dk:ymd(day), name:cleanTitle(e.title)};
  }).filter(e=>e.days>=0 && !goneTest(e.uid, e.title, e.dk) && ((e.days>=1 && e.days<=45 && !state.prepOff[e.uid]) || state.tasks.some(t=>t.prepFor===e.uid)));
}
// an open spot on any day: inside a Homework / Flex / Free block first, then a gap between blocks
function findSlotOn(dk, len, subj){
  if(dk===logical().dk) return findSlot(len, subj);
  return findSlotOnUntil(dk, len, subj, studyEnd(), !balanceOn()) || (balanceOn() ? findSlotOnUntil(dk, len, subj, lateEnd(), true) : null);
}
function findSlotOnUntil(dk, len, subj, end, useFree){
  const [y,m,d] = dk.split("-").map(Number), dow = new Date(y,m-1,d).getDay();
  const blocks = baseBlocks(dk, dow).map(b=>{ const s = dayMin(hhmmToMin(b.s)); let e = dayMin(hhmmToMin(b.e)); if(e<=s) e+=1440; return {s, e, subj:b.subj}; }).sort((a,b)=>a.s-b.s);
  const taken = state.tasks.filter(t=>t.date===dk && t.from!=null).map(t=>({s:t.from, e:t.to}));
  const lo = homeFloor(dk) ?? 0;                                       // nothing before you get home
  const free = (s)=> s >= lo && s+len <= end && !taken.some(t=>s < t.e && s+len > t.s);
  for(const pref of [subj && (x=>x===subj), isWorkBlk, useFree && (x=>KIND(x)==="free")].filter(Boolean)) for(const b of blocks){     // free time only when nothing else fits
    if(!pref(b.subj)) continue;
    for(let s=Math.max(b.s, lo); s+len<=b.e; s+=15) if(free(s)) return {s, e:s+len};
  }
  let cur = Math.max(blocks.length ? blocks[0].s : 16*60, lo);
  for(const b of blocks){ if(b.s - cur >= len && free(cur)) return {s:cur, e:cur+len}; cur = Math.max(cur, b.e); }
  if(end - cur >= len && free(cur)) return {s:cur, e:cur+len};
  return null;
}
// the days a plan uses: from the start day up to the day before the test
function planDays(startK, testK, pattern){
  const out = []; let k = startK < logical().dk ? logical().dk : startK, i = 0;
  while(k < testK && out.length < 40){
    const [y,m,d] = k.split("-").map(Number), dow = new Date(y,m-1,d).getDay();
    const ok = pattern==="weekdays" ? dow>=1 && dow<=5 : pattern==="weekends" ? (dow===0 || dow===6) : pattern==="other" ? i%2===0 : true;
    if(ok) out.push(k);
    k = addDays(k, 1); i++;
  }
  if(pattern==="other" && out.length && out[out.length-1]!==addDays(testK,-1) && addDays(testK,-1) >= (startK < logical().dk ? logical().dk : startK)) out.push(addDays(testK,-1));  // always study the day before
  return out;
}
// which technique goes on which day, for this kind of test: its first step, then its middle mix, then its last steps
function planSeq(n, kind){
  const K = PREP_KINDS[kind] || PREP_KINDS.general;
  if(n===1) return [K.one];
  const seq = Array.from({length:n}, (_,i)=>{ const fromEnd = n - 1 - i;
    return fromEnd < K.end.length ? K.end[K.end.length - 1 - fromEnd] : i===0 ? K.first : K.mid[(i-1) % K.mid.length]; });
  for(let i=1; i<n-K.end.length; i++)                     // no technique twice in a row (e.g. two full essays back to back)
    if(seq[i]===seq[i-1] || seq[i]===seq[i+1]) seq[i] = [K.fill, ...K.mid].find(t=>t!==seq[i-1] && t!==seq[i+1]) || seq[i];
  return seq;
}
const techFor = (i, n, kind)=> planSeq(n, kind)[i];
// "Learn it first": the first day or two are for learning new stuff, then the real studying starts.
// Auto = 2 days on a plan of 6+ days, 1 day on 3–5 days, none when there's only a day or two.
function learnDays(learn, n){ const L = learn==="auto" || learn==null ? (n>=6 ? 2 : n>=3 ? 1 : 0) : +learn || 0; return Math.max(0, Math.min(L, n-1)); }
// n sessions, L of them for learning: learn it → make it stick → practice it, then the kind's last steps (like the practice test)
// The 4 parts of a plan, made for each type of class: learn it → practice it → get better at it → test yourself.
// practice = first ways to use it, better = techniques that fix weak spots and make it stick, final = the last session.
const PHASES_BASE = {
  math:{practice:["worked","practice"], better:["mistakes","interleave","practice"], final:"test"},
  science:{practice:["recall","practice"], better:["feynman","dual","mistakes","interleave"], final:"test"},
  memory:{practice:["flash","blurt"], better:["elab","flash","dual","mistakes"], final:"test"},
  writing:{practice:["evidence","outline"], better:["essay","rubric"], final:"outline"},
  language:{practice:["flash","produce"], better:["practice","mistakes","produce"], final:"test"},
  general:{practice:["recall","practice"], better:["feynman","mistakes","interleave","flash"], final:"test"},
};
const PHASES = new Proxy(PHASES_BASE, {get(o, k){
  if(typeof k!=="string" || !k.includes("+")) return o[k];
  if(blendMemo["p:"+k]) return blendMemo["p:"+k];
  const ps = kindParts(k).map(x=>o[x]); if(!ps.length) return undefined;
  const fin = ps.some(P=>P.final==="test") ? "test" : ps[0].final;
  return (blendMemo["p:"+k] = {practice:weave(ps.map(P=>P.practice)), better:weave(ps.map(P=>P.better)).filter(t=>t!==fin), final:fin}); }});
const PHASE_NAMES = [["learn","Learn it","Go through anything you haven't learned yet"], ["practice","Practice it","Start using it: questions, cards, problems"],
  ["understand","Get better","Fix weak spots and make it stick"], ["write","Test yourself","Like the real thing"]];
// which part a technique belongs to, for this type of class
function phaseOf(tech, kind){
  const P = PHASES[kind] || PHASES.general;
  if(tech==="learn") return 0; if(tech===P.final || tech==="test") return 3;
  if(P.practice.includes(tech)) return 1; if(P.better.includes(tech)) return 2;
  return ["remember","practice","write"].includes(techGroup(tech)[0]) ? 1 : 2;
}
// n sessions, L of them for learning. The rest is split between practice and get better, with one test at the end.
function pathSeq(n, L, kind){
  const P = PHASES[kind] || PHASES.general, K = PREP_KINDS[kind] || PREP_KINDS.general;
  if(n<=0) return []; if(n===1) return [L ? "learn" : K.one];
  const fin = n - L >= 2 ? 1 : 0, rest = n - L - fin, nP = Math.ceil(rest/2), nB = rest - nP;
  const take = (list, k)=> Array.from({length:k}, (_,i)=> list[i % list.length]);
  return [...Array(L).fill("learn"), ...take(P.practice, nP), ...take(P.better, nB), ...(fin ? [P.final] : [])];
}
// the part (0 learn, 1 practice, 2 get better, 3 test) for each spot pathSeq fills
function pathPhases(n, L){
  if(n<=0) return []; if(n===1) return [L ? 0 : 1];
  const fin = n - L >= 2 ? 1 : 0, rest = n - L - fin, nP = Math.ceil(rest/2);
  return [...Array(L).fill(0), ...Array(nP).fill(1), ...Array(rest-nP).fill(2), ...(fin ? [3] : [])];
}
function defaultRows(e, opts){
  const days = planDays(opts.start, e.dk, opts.pattern), L = learnDays(opts.learn, days.length), seq = pathSeq(days.length, L, opts.kind), phs = pathPhases(days.length, L);
  return days.map((k,i)=>{ const tech = seq[i]; return {phase:phs[i], date:k, tech, len: opts.len==="auto" ? lenFor(tech, opts.kind) : +opts.len, time: opts.time || "", note:""}; });
}
// starts a day earlier when your days have been overloaded lately, so the same work is spread thinner
const kindStart = (e, kind)=>{ const d = addDays(e.dk, -Math.min((PREP_KINDS[kind]||PREP_KINDS.general).days + (balanceOn() && (state.balanceAdj||1) < 1 ? 1 : 0), Math.max(1, e.days))); return d < logical().dk ? logical().dk : d; };
function rowsFromTasks(uid){
  return state.tasks.filter(t=>t.prepFor===uid).sort((a,b)=>a.date<b.date?-1:1).map(t=>({date:t.date, tech:(t.prepTech==="teach" ? "feynman" : t.prepTech) || "custom", len:t.from!=null ? t.to-t.from : 30,
    time:t.fixedTime || (t.timeSet && t.from!=null ? minToHHMM(t.from % 1440) : ""), note:t.prepNote || (t.prepTech ? "" : t.text), done:t.done, taskId:t.id, pinned:!!t.prepPinned, phase:t.prepPhase}));
}
async function savePlan(e, rows, meta){
  const keep = state.tasks.filter(t=>t.prepFor===e.uid && t.done);
  state.tasks = state.tasks.filter(t=>t.prepFor!==e.uid || t.done);
  const made = [];
  for(const r of rows.filter(r=>!r.done).sort((a,b)=>a.date<b.date?-1:1)){
    const tech = TECH[r.tech] || TECH.custom, len = +r.len || tech.len;
    let slot = null;
    if(r.time){                                      // your time, moved later if something's already there
      let s = dayMin(hhmmToMin(r.time)), hit;
      while((hit = state.tasks.find(t=>t.date===r.date && t.from!=null && s < t.to && s+len > t.from))) s = hit.to;
      slot = {s, e:s+len};
    } else slot = homeSlot(r.date, len) || findSlotOn(r.date, len, taskClass({subject:detectSubject(e.title)}));
    const title = r.tech==="custom" ? (r.note || "Study") : tech.t;
    const t = {id:Math.random().toString(36).slice(2), text:`${title}: ${e.name}`, desc:[r.tech!=="custom" && r.note, r.tech==="custom" ? "" : (hx=>hx ? howText(hx) : tech.how)(howIn(r.tech, {uid:e.uid, title:e.title, topics:meta.topics, kind:meta.kind})), meta.topics && "On it: "+meta.topics].filter(Boolean).join("\n"),
      subject:detectSubject(e.title), date:r.date, done:false, from:slot ? slot.s : null, to:slot ? slot.e : null,
      recoUid:e.uid, prepFor:e.uid, prepTech:r.tech, prepNote:r.note||"", fixedTime:r.time||"", prepPinned:!!r.pinned, prepPhase:r.phase};
    state.tasks.push(t); made.push(t);
  }
  state.prepPlans = {...(state.prepPlans||{}), [e.uid]: meta};
  const subj = detectSubject(e.title);                       // next test for this class starts with the same kind
  if(subj!=="Other" && meta.kind){ state.prepKinds = {...(state.prepKinds||{}), [subj]: meta.kind}; await save("prepKinds"); }
  await save("tasks"); await save("prepPlans"); renderAll();
  toast(made.length ? `Study plan saved · ${made.length + keep.length} sessions` : "Study plan saved",
    `For ${esc(e.name)}. Each session shows up in your schedule on its day.`);
}
async function unplanPrep(uid){
  const old = state.tasks.filter(t=>t.prepFor===uid && !t.done), oldPlan = prepPlan(uid);
  state.tasks = state.tasks.filter(t=>!(t.prepFor===uid && !t.done));
  if(state.prepPlans) delete state.prepPlans[uid];
  await save("tasks"); await save("prepPlans"); renderAll();
  toast("Study plan removed", "", async ()=>{ state.tasks.push(...old); if(oldPlan) state.prepPlans[uid] = oldPlan; await save("tasks"); await save("prepPlans"); renderAll(); });
}

// Delete a test ("del": gone everywhere in Lock In, and its open study sessions go too) or clear it once
// you've finished studying ("done": off the Tests list, Suggestions and the calendar). Undo puts it all back.
async function removeTest(e, how){
  const uid = e.uid, dk = e.dk || ymd(new Date(e.start)), today = logical().dk;
  const before = {gone:state.testsGone||{}, tasks:state.tasks.slice(), off:state.prepOff[uid], reviews:(state.reviews||[]).slice()};
  const calIt = how==="done" ? upcomingItems(true).find(x=>x.key===uid) : null;               // (look it up before it's marked gone)
  const keep = {}; for(const [id,v] of Object.entries(before.gone)) if(!v.at || v.at >= addDays(today, -60)) keep[id] = v;   // forget very old ones
  state.testsGone = {...keep, [uid]: {t:how, k:testNameKey(e.title || e.name, dk), at:dk}};
  const skipped = state.tasks.filter(t=>!t.done && (t.prepFor===uid || t.recoUid===uid)).length;
  state.tasks = state.tasks.filter(t=>t.done || !(t.prepFor===uid || t.recoUid===uid));     // its study sessions + countdown steps you didn't get to
  if(how==="del"){
    const it = upcomingItems(true).find(x=>x.key===uid);                                      // (that call already skips it; look in dueItems)
    const loc = !it && uid.startsWith("l|") && (state.dueItems||[]).find(x=>"l|"+x.id===uid);
    if(loc && !loc.synced){ loc.done = true; await save("dueItems"); }                       // never sent to Google, so don't send it now
  }
  // spaced review: a finished test comes back for quick reviews in 1 week, 2 weeks and a month so it's still there for the final
  let kept = null;
  if(how==="done" && state.srOn!==false) kept = await addReview(e.name || e.title, detectSubject(e.title || e.name), {test:uid, step:3, quiet:true});
  if(how==="del") state.reviews = (state.reviews||[]).filter(r=>r.test!==uid);
  await save("reviews"); await save("testsGone"); await save("tasks"); renderAll();
  const calBack = calIt ? await calRemove(calIt) : null;                                     // done: off Google Calendar too
  const name = esc(e.name || e.title);
  toast(how==="done" ? `Test done: ${name}` : `Deleted ${name}`,
    how==="done" ? `Nice. It's off your Tests list and your calendar (Google Calendar too)${skipped ? `, and the ${skipped} study session${skipped>1?"s":""} you didn't use are cleared` : ""}.${kept ? ` Quick reviews in 1 week, 2 weeks and a month keep it fresh for the final.` : ""}${missOn() && !simpleMode() ? ` <button class="ghost mini ms-log">Log what I missed</button>` : ""}` : "It won't come back in Tests, Suggestions or your calendar here.",
    async ()=>{ state.testsGone = before.gone; state.tasks = before.tasks; state.reviews = before.reviews; await save("testsGone"); await save("tasks"); await save("reviews"); await calRestore(calBack); renderAll(); }, null, how==="done" ? 10000 : 0);
  const ml = document.querySelector("#toast .ms-log"); if(ml) ml.onclick = ()=>{ $("toast").classList.remove("show"); const c = detectSubject(e.title || e.name); openLocked({miss:"log", from:e.name || e.title, cls:c==="Other" ? "" : c}); };
}
// Tests whose day already went by (last 7 days) that you never marked done. The Tests tab asks about them:
// "Test done" (even if you never used the study sessions) or pick a new date if it got moved.
function pastTests(){
  const today = logical().dk;
  return upcomingItems(true).filter(x=>x.date && isTestTitle(x.title)).map(x=>{ const dk = ymd(x.date);
    return {uid:x.key, title:x.title, start:x.date, allDay:x.allDay, dk, days:daysBetween(today, dk), name:cleanTitle(x.title)}; })
    .filter(e=>e.days<0 && e.days>=-7 && !state.prepOff[e.uid] && !goneTest(e.uid, e.title, e.dk));
}
const findTest = (uid)=> prepTests().find(x=>x.uid===uid) || pastTests().find(x=>x.uid===uid);
// Move a test to another day (it got pushed back, or the date was wrong). Moves it on the calendar (and in Google
// Calendar when it came from there), and any study session that would now be on or after the test day slides to the
// days right before it. Undo puts everything back.
async function moveTest(e, dk){
  const today = logical().dk;
  if(!dk || dk===e.dk) return;
  if(dk < today) return toast("That day's already gone", "Pick today or a day after.");
  const snap = JSON.parse(JSON.stringify(state.tasks)), from = e.dk;
  await moveItem(e.uid, dk, true);
  const late = state.tasks.filter(t=>t.prepFor===e.uid && !t.done && t.date >= dk).sort((a,b)=>a.date<b.date?-1:1);
  const days = []; for(let k = addDays(dk, -1); k >= today && days.length < late.length; k = addDays(k, -1)) days.unshift(k);
  let moved = 0;
  if(late.length && !days.length) state.tasks = state.tasks.filter(t=>!late.includes(t));            // test is today: no days left to study on
  else late.forEach((t, i)=>{
    const k = days[i % days.length], len = t.from!=null ? t.to-t.from : 30;
    t.date = k; t.from = t.to = null;
    const slot = (t.timeSet ? null : homeSlot(k, len, t)) || findSlotOn(k, len, taskClass(t));
    t.from = slot ? slot.s : null; t.to = slot ? slot.e : null; moved++;
  });
  await save("tasks"); renderAll();
  toast("Test moved", `${esc(e.name || e.title)} → ${dayLabel(dk)}${moved ? ` · ${moved} study session${moved>1?"s":""} moved before it` : late.length ? " · its study sessions were cleared" : ""}`,
    async ()=>{ state.tasks = snap; await save("tasks"); await moveItem(e.uid, from, true); });
}
// Study sessions for a test that isn't there any more (deleted or checked off in Google Calendar, or deleted here)
// would keep showing up in your tasks and schedule. This clears the ones that aren't done yet.
function cleanOrphanPrep(){
  const open = state.tasks.filter(t=>!t.done && (t.prepFor || (t.recoUid && /^[cl]\|/.test(t.recoUid)))); if(!open.length) return false;
  const have = new Set(upcomingItems(true).map(x=>x.key));
  const calUids = new Set((state.todoCache||[]).map(e=>e.uid));
  const gone = (uid)=>{
    if(!uid || have.has(uid)) return false;
    if((state.testsGone||{})[uid] && state.testsGone[uid].t==="del") return true;
    if(uid.startsWith("l|")) return true;                                           // your own test: deleted or checked off
    if(uid.startsWith("c|")){
      if(!state.todoUrl || !state.todoCache) return false;                          // calendar not loaded: don't guess
      const calUid = uid.split("|")[1];
      return !calUids.has(calUid) || !!state.todoDone[uid] || (state.todoCache||[]).some(e=>e.uid===calUid && /^\s*✓/.test(e.title));
    }
    return false;
  };
  const drop = new Set(open.filter(t=>gone(t.prepFor || t.recoUid)).map(t=>t.id)); if(!drop.size) return false;
  state.tasks = state.tasks.filter(t=>!drop.has(t.id));
  return true;
}

// ----- one glass sheet for editing a test plan or a project -----
function openSheet(html, cls){
  closeSheet(true);
  const ov = document.createElement("div"); ov.className = "sheet-ov"; ov.id = "sheetOv";
  ov.innerHTML = `<form class="sheet ${cls||""}" autocomplete="off">${html}</form>`;
  document.body.appendChild(ov);
  requestAnimationFrame(()=>ov.classList.add("open"));
  ov.addEventListener("mousedown", ev=>{ if(ev.target===ov) closeSheet(); });
  return ov.querySelector(".sheet");
}
function closeSheet(now){
  const ov = $("sheetOv"); if(!ov) return; ov.id = "";
  if(now) return ov.remove();
  ov.classList.remove("open"); setTimeout(()=>ov.remove(), 200);
}
document.addEventListener("keydown", ev=>{ if(ev.key==="Escape" && $("sheetOv") && !document.querySelector(".gp.open") && !document.activeElement?.matches?.(".pl-name")){ ev.stopPropagation(); closeSheet(); } }, true);
const optList = (pairs, sel)=> pairs.map(([v,l])=>`<option value="${esc(v)}" ${String(v)===String(sel)?"selected":""}>${esc(l)}</option>`).join("");
const dayLabel = (k)=>{ const [y,m,d] = k.split("-").map(Number); return new Date(y,m-1,d).toLocaleDateString(undefined,{weekday:"short", month:"short", day:"numeric"}); };

// ----- test plan editor -----
function openPlanEditor(uid, fresh){
  let e = prepTests().find(x=>x.uid===uid) || (fresh && {...fresh}); if(!e) return;
  const plan = prepPlan(uid), kf = kindFor(e);
  let meta = {topics:"", start: kindStart(e, kf.kind), pattern:"daily", len:"auto", time:"", learn:"auto", ...(plan||{}), kind:kf.kind};
  const kindFrom = {plan:"", class:"Same as your last plan for this class", name:"Guessed from the name. Tap to change", default:"Pick one to shape the plan"}[kf.from];
  let rows = state.tasks.some(t=>t.prepFor===uid) ? rowsFromTasks(uid) : defaultRows(e, meta);
  const sh = openSheet(`
    <div class="sh-head"><div class="sh-grow"><div class="sh-kick">Study plan</div><div class="sh-title pl-name-w"><input class="pl-name" value="${esc(e.name)}" aria-label="Test name" title="Click to rename" spellcheck="false" maxlength="120"><button type="button" class="pl-name-ed" title="Rename this test" aria-label="Rename this test">${PEN_ICON}</button></div>
      <div class="sh-sub pl-when"><label class="pl-date date-btn" title="Change the test date">${ic("cal")}<span class="pl-dl">${dayLabel(e.dk)}</span><svg class="pl-dch" viewBox="0 0 24 24"><path d="M6 9l6 6 6-6"/></svg><input type="date" class="pl-testdate" value="${e.dk}" min="${logical().dk}" aria-label="Test date"></label><span class="pl-rel">· ${e.days===0 ? "today" : e.days===1 ? "tomorrow" : `in ${e.days} days`}</span></div></div><button type="button" class="sh-x" title="Close">✕</button></div>
    <label class="sh-field"><span>What's on it <i>(optional)</i></span><input class="pl-topics" placeholder="e.g. ch. 5–6, stoichiometry, limiting reactants" value="${esc(meta.topics)}"></label>
    <div class="sh-field pl-kindf"><span>Type of class <i class="pl-kmulti">pick one, or a few if it's a mix</i> ${kindFrom ? `<i class="pl-kfrom">${kindFrom}</i>` : ""}</span>
      <div class="pl-kinds" role="group">${KIND_ORDER.map(k=>`<button type="button" role="checkbox" class="pl-k" data-k="${k}"><b>${PREP_KINDS[k].t}</b><small>${PREP_KINDS[k].ex}</small></button>`).join("")}</div>
      <details class="pl-why"><summary><span>Why this plan</span><svg viewBox="0 0 24 24"><path d="M6 9l6 6 6-6"/></svg></summary><p></p><small>These types follow how researchers group subjects: quantitative vs qualitative fields (Biglan, 1973) and factual vs conceptual vs procedural knowledge (Anderson & Krathwohl, 2001).</small></details></div>
    <div class="sh-quick">
      <label class="sh-field"><span>Start</span><input type="date" class="pl-start" value="${meta.start}" max="${addDays(e.dk,-1)}"></label>
      <label class="sh-field"><span>Which days</span><select class="pl-pattern">${optList([["daily","Every day"],["other","Every other"],["weekdays","Weekdays"],["weekends","Weekends"]], meta.pattern)}</select></label>
      <label class="sh-field" title="Days at the start for learning new stuff, before the real studying"><span>Learn first</span><select class="pl-learn">${optList([["auto","Auto"],["0","Skip"],["1","1 day"],["2","2 days"],["3","3 days"]], meta.learn)}</select></label>
      <label class="sh-field" title="Auto picks a length for each technique"><span>Length</span><select class="pl-len">${optList([["auto","Auto"], ...LENS.map(n=>[n, fmtLen(n)])], meta.len)}</select></label>
      <label class="sh-field"><span>Time</span><input type="time" class="pl-time" value="${meta.time}" title="Leave blank to fit it into a free spot"></label>
      <button type="button" class="ghost mini pl-build" title="Remake the sessions below from these settings">Remake sessions</button>
    </div>
    <div class="sh-rows-h"><span>Sessions <button type="button" class="sh-link pl-guide">What do these techniques mean?</button></span><span class="muted small pl-count"></span></div>
    <div class="pl-autos"><button type="button" class="pl-auto" title="Keeps how many sessions you have, spreads them out before the test, and picks each technique for this type of class">${WAND_ICON}<span><b>Make my study schedule</b><small>Learn it → practice it → get better → test yourself, for this type of class</small></span></button>
      <button type="button" class="pl-auto pl-askbtn" title="Answer 3 quick questions and get a plan made for you">${ASK_ICON}<span><b>Build it with me</b><small>3 quick questions about the test, then a plan that fits</small></span></button></div>
    <div class="pl-ask" hidden>
      ${ASK_QS.map(q=>`<div class="pl-q" data-q="${q.k}"><div class="pl-qh"><b>${q.t}</b>${q.sub ? `<small>${q.sub}</small>` : ""}</div><div class="pl-qcs">${q.opts.map(([v,l,sm])=>`<button type="button" class="pl-qc" data-v="${v}"><b>${l}</b>${sm ? `<small>${sm}</small>` : ""}</button>`).join("")}</div></div>`).join("")}
      <div class="pl-askfoot"><span class="muted small pl-asknote"></span><span style="flex:1"></span><button type="button" class="ghost mini pl-askx">Cancel</button><button type="button" class="primary mini pl-askgo">Make my plan</button></div>
    </div>
    <div class="pl-guidebox" hidden>${TECH_GROUPS.map(([gk,gn,gs,keys])=>`<div class="tg-g"><span class="ttag tt-${gk}">${esc(gn)}</span>${gs ? `<small>${esc(gs)}</small>` : ""}</div>` + keys.filter(k=>k!=="custom").map(k=>`<div class="tg"><div class="tg-h"><b>${TECH[k].t}</b><span class="ev ev-${TECH[k].ev}">${EV_LABEL[TECH[k].ev]}</span></div>
        <div class="tg-s"><span>What it is</span>${TECH[k].what}</div><div class="tg-s" data-how="${k}"><span>How to do it</span>${TECH[k].how}</div><div class="tg-s"><span>Why it helps</span>${TECH[k].why}</div></div>`).join("")).join("")}
      <div class="tg-src">Ratings follow a big review of study research (Dunlosky et al., 2013). Practice testing and spreading study out over days worked best. Rereading and highlighting worked least. The essay and language techniques come from writing research (Graham & Perin, 2007; Panadero et al., 2023) and language research (Bahrick et al., 1993; Swain).</div></div>
    <div class="pl-path" aria-live="polite"></div>
    <div class="pl-rows"></div>
    <button type="button" class="sh-add pl-add">+ Add a session</button>
    <div class="sh-foot">${state.tasks.some(t=>t.prepFor===uid) ? `<button type="button" class="ghost mini sh-danger pl-remove">Remove plan</button>` : ""}${prepTests().some(x=>x.uid===uid) ? `<button type="button" class="ghost mini sh-danger pl-deltest">Delete test</button>` : ""}<span style="flex:1"></span>
      <button type="button" class="ghost mini sh-cancel">Cancel</button><button class="primary mini">Save plan</button></div>`, "plan-sheet");
  // how to do each one in this class: the first step, and the rest + an example when you open it
  const hx = (k)=> howIn(k, {uid, title:e.title, topics:meta.topics, kind:meta.kind});
  const rowHow = (k)=>{ const x = hx(k); if(!x) return `<span>${esc(TECH[k].how)}</span>`;
    return `<details class="pl-hx"><summary><span>${esc(x.steps[0])}</span> <u>Show me how</u></summary><ol start="2">${x.steps.slice(1).map(s=>`<li>${esc(s)}</li>`).join("")}</ol>${x.better && TECH[x.better.tech] ? `<p class="hx-better">${esc(TECH[x.better.tech].t)} might fit better. ${esc(x.better.why)}</p>` : ""}${howExample(x)}</details>`; };
  const drawGuide = ()=>{ sh.querySelectorAll(".pl-guidebox [data-how]").forEach(el=>{ const x = hx(el.dataset.how); if(!x) return;
    el.innerHTML = `<span>${x.subj==="general" ? "How to do it" : `How to do it in ${esc(x.subjT)}`}</span><ol>${x.steps.map(s=>`<li>${esc(s)}</li>`).join("")}</ol>${howExample(x)}`; }); };
  const drawKind = ()=>{
    const parts = kindParts(meta.kind);
    sh.querySelectorAll(".pl-k").forEach(b=>{ const on = parts.includes(b.dataset.k); b.classList.toggle("on", on); b.setAttribute("aria-checked", on); });
    sh.querySelector(".pl-why p").textContent = PREP_KINDS[meta.kind].why; if(!sh.querySelector(".pl-guidebox").hidden) drawGuide();
  };
  drawKind();
  const draw = ()=>{
    rows.sort((a,b)=>a.date<b.date?-1:1);
    const hasLearn = rows.some(r=>r.tech==="learn");
    const ph = rows.map(r=> r.pinned || r.phase==null ? phaseOf(r.tech, meta.kind) : r.phase), used = [...new Set(ph)].sort(), many = used.length > 1 && !ph.some((p,i)=>i && p < ph[i-1]);
    const part = (r,i)=> !many || (i && ph[i]===ph[i-1]) ? "" : `<div class="pl-part"><b>Part ${used.indexOf(ph[i])+1} · ${PHASE_NAMES[ph[i]][1]}</b><span>${PHASE_NAMES[ph[i]][2]}</span></div>`;
    sh.querySelector(".pl-rows").innerHTML = rows.length ? rows.map((r,i)=>part(r,i) + (r.done
      ? `<div class="pl-row done"><span class="pl-day">${dayLabel(r.date)}</span><span class="pl-done">✓ ${esc((TECH[r.tech]||TECH.custom).t)}</span></div>`
      : `<div class="pl-row" data-i="${i}">
          <span class="pl-grip" draggable="true" tabindex="0" role="button" title="Drag to move, or use the arrow keys" aria-label="Move this session">${GRIP}</span>
          <input type="date" class="pl-d" value="${r.date}" max="${addDays(e.dk,-1)}">
          <select class="pl-t">${techOptions(r.tech)}</select>
          <select class="pl-l">${optList(LENS.map(n=>[n, fmtLen(n)]), LENS.includes(+r.len) ? +r.len : 30)}</select>
          <input type="time" class="pl-tm" value="${r.time}" title="Blank = a free spot that day">
          <button type="button" class="pl-x" title="Remove">✕</button>
          <input class="pl-n" placeholder="${r.tech==="custom" ? "What will you do? e.g. redo quiz 3" : "Note (optional), e.g. ch. 5 #1–20"}" value="${esc(r.note)}">
          <button type="button" class="pl-need ${r.tech==="learn"?"on":""}" aria-pressed="${r.tech==="learn"}" title="${r.tech==="learn" ? "Switch back to a study technique" : "Haven't learned this yet? Make it a Learn it first session"}">${BOOK_ICON}${r.tech==="learn" ? "Learning it" : "Need to learn"}</button>
          ${r.tech!=="custom" && TECH[r.tech] ? `<div class="pl-how"><span class="ttag tt-${techGroup(r.tech)[0]}" title="${esc(techGroup(r.tech)[2])}">${esc(techGroup(r.tech)[1])}</span><span class="ev ev-${TECH[r.tech].ev}">${EV_LABEL[TECH[r.tech].ev]}</span>${rowHow(r.tech)}</div>` : ""}
        </div>`)).join("") : `<div class="muted small pl-empty">No sessions. Add one, or remake them from the settings above.</div>`;
    const steps = []; for(const r of rows){ if(r.tech==="custom" || r.tech==="review") continue; const st = r.pinned || r.phase==null ? STAGE(r.tech, meta.kind) : r.phase, last = steps[steps.length-1]; if(last && last.st===st) last.n++; else steps.push({st, n:1}); }
    sh.querySelector(".pl-path").innerHTML = steps.length > 1 ? `<span class="pl-path-h">Your path</span>${steps.map(x=>`<span class="ttag tt-${STAGES[x.st][0]}">${STAGES[x.st][1]}${x.n>1 ? ` ×${x.n}` : ""}</span>`).join(`<i aria-hidden="true">›</i>`)}<small>Adding or removing a session rebalances this. Ones you picked yourself stay put.</small>` : "";
    const n = rows.length, mins = rows.reduce((a,r)=>a+(+r.len||0),0);
    // total study time you can change: pick a total (or tap − / +) and every open session shrinks or grows to fit
    const open = rows.filter(r=>!r.done), fixed = mins - open.reduce((a,r)=>a+(+r.len||0),0);
    const lo = fixed + open.length*LENS[0], hi = Math.min(fixed + open.length*LENS[LENS.length-1], 20*60);
    const opts = []; for(let m = Math.ceil(lo/30)*30; m <= hi; m += 30) opts.push(m); if(!opts.includes(mins)) opts.push(mins); opts.sort((a,b)=>a-b);
    sh.querySelector(".pl-count").innerHTML = n ? `${n} session${n>1?"s":""} · ${open.length ? `<span class="pl-total" title="Change the total and every session changes to match">
        <button type="button" class="pl-tot-btn" data-d="-1" aria-label="Less total time" ${mins<=lo?"disabled":""}>−</button><select class="pl-total-sel" aria-label="Total study time">${opts.map(m=>`<option value="${m}" ${m===mins?"selected":""}>${fmtLen(m)} total</option>`).join("")}</select><button type="button" class="pl-tot-btn" data-d="1" aria-label="More total time" ${mins>=hi?"disabled":""}>+</button></span>` : `${fmtLen(mins)} total`}` : "";
  };
  const flashPath = ()=>{ const p = sh.querySelector(".pl-path"); p.classList.remove("flash"); void p.offsetWidth; p.classList.add("flash"); };
  draw();
  // move a session: drag its grip (or arrow keys on it). The days stay put, and what you study on them moves,
  // so dragging "Practice test" above "Flashcards" swaps which day gets which.
  const reorder = (order, grabbed)=>{                            // order: the open sessions' indexes, in their new order
    const open = rows.map((r,i)=>i).filter(i=>!rows[i].done);
    const slots = open.map(i=>({date:rows[i].date, time:rows[i].time}));
    const moved = order.map(i=>({...rows[i], pinned: rows[i].pinned || i===grabbed}));  // you put it there on purpose, so rebalancing leaves it
    moved.forEach((r,j)=>{ r.date = slots[j].date; r.time = slots[j].time; });
    open.forEach((i,j)=>{ rows[i] = moved[j]; });
    draw();
  };
  // Add or remove a session and the whole plan rebalances, so it always goes from learning it to actually knowing it:
  // learn days first, then the steps for this type of class, ending with a practice test. Sessions you picked
  // yourself (changed the technique, tapped Need to learn, or dragged) stay as they are.
  const calibrate = ()=>{
    const open = rows.filter(r=>!r.done).sort((a,b)=>a.date<b.date?-1:1), n = open.length; if(!n) return;
    const free = open.filter(r=>!r.pinned), m = free.length; if(!m) return;
    const L = Math.min(m, Math.max(0, learnDays(meta.learn, n) - open.filter(r=>r.pinned && r.tech==="learn").length));
    const seq = pathSeq(m, L, meta.kind), phs = pathPhases(m, L);
    free.forEach((r,j)=>{ r.phase = phs[j]; if(r.tech===seq[j]) return; r.tech = seq[j]; if(meta.len==="auto") r.len = lenFor(r.tech, meta.kind); });
  };
  // "Make my study schedule": every open session, spread out between the start and the test, then each one gets
  // its technique in order (learn → practice → get better → test). It resets the ones you picked yourself too.
  const autoPlan = ()=>{
    const open = rows.filter(r=>!r.done).sort((a,b)=>a.date<b.date?-1:1), n = open.length; if(!n) return;
    const from = meta.start > logical().dk ? meta.start : logical().dk;
    let days = planDays(from, e.dk, meta.pattern); if(!days.length) days = planDays(from, e.dk, "daily"); if(!days.length) days = [logical().dk];
    open.forEach((r,j)=>{ r.pinned = false; r.date = days[Math.min(days.length-1, Math.floor(j * days.length / n))]; });
    calibrate();
  };
  // a new session's day: the first study day with nothing on it yet; once every day has one, the day with the fewest
  const nextDay = ()=>{
    const from = meta.start > logical().dk ? meta.start : logical().dk, last = addDays(e.dk, -1);
    if(from > last) return last < logical().dk ? logical().dk : last;
    let days = planDays(from, e.dk, meta.pattern); if(!days.length) days = planDays(from, e.dk, "daily");
    const count = (k)=> rows.filter(r=>!r.done && r.date===k).length;
    return days.find(k=>!count(k)) || days.reduce((a,k)=> count(k) < count(a) ? k : a, days[0]);
  };
  let plDrag = null;
  sh.addEventListener("dragstart", ev=>{
    const g = ev.target.closest && ev.target.closest(".pl-grip"); if(!g) return;
    plDrag = g.closest(".pl-row"); plDrag.classList.add("dragging");
    ev.dataTransfer.effectAllowed = "move"; ev.dataTransfer.setData("text/plain", "session");
    const r = plDrag.getBoundingClientRect(); ev.dataTransfer.setDragImage(plDrag, ev.clientX - r.left, ev.clientY - r.top);
  });
  sh.addEventListener("dragover", ev=>{
    if(!plDrag) return; const box = sh.querySelector(".pl-rows"); if(!box.contains(ev.target)) return;
    ev.preventDefault(); ev.dataTransfer.dropEffect = "move";
    const items = [...box.querySelectorAll(".pl-row[data-i]:not(.dragging)")];
    const after = items.find(x=>{ const r = x.getBoundingClientRect(); return ev.clientY < r.top + r.height/2; });
    if(after){ if(plDrag.nextElementSibling!==after) box.insertBefore(plDrag, after); }
    else { const last = items[items.length-1]; if(last && last.nextElementSibling!==plDrag) last.after(plDrag); }
  });
  sh.addEventListener("drop", ev=>{ if(plDrag) ev.preventDefault(); });
  sh.addEventListener("dragend", ()=>{
    if(!plDrag) return; const grabbed = +plDrag.dataset.i; plDrag.classList.remove("dragging"); plDrag = null;
    const order = [...sh.querySelectorAll(".pl-rows .pl-row[data-i]")].map(x=>+x.dataset.i);
    if(order.some((v,j)=>v!==order.slice().sort((a,b)=>a-b)[j])) reorder(order, grabbed); else draw();
  });
  sh.addEventListener("keydown", ev=>{
    const g = ev.target.closest && ev.target.closest(".pl-grip"); if(!g || !/^Arrow(Up|Down)$/.test(ev.key)) return;
    ev.preventDefault();
    const order = rows.map((r,i)=>i).filter(i=>!rows[i].done), me = +g.closest(".pl-row").dataset.i, at = order.indexOf(me), to = at + (ev.key==="ArrowUp" ? -1 : 1);
    if(to<0 || to>=order.length) return;
    [order[at], order[to]] = [order[to], order[at]]; reorder(order, me);
    const ng = sh.querySelectorAll(".pl-rows .pl-row[data-i] .pl-grip")[to]; if(ng) ng.focus();
  });
  const readMeta = ()=>({topics:sh.querySelector(".pl-topics").value.trim(), start:sh.querySelector(".pl-start").value || meta.start,
    pattern:sh.querySelector(".pl-pattern").value, learn:sh.querySelector(".pl-learn").value, len:sh.querySelector(".pl-len").value, time:sh.querySelector(".pl-time").value, kind:meta.kind, ask:meta.ask});
  // ----- Build it with me: answers → a plan -----
  let ans = {size:"unit", comfort:"some", time:"auto", ...((meta.ask)||{})};
  const drawAsk = ()=>{
    sh.querySelectorAll(".pl-q").forEach(q=>q.querySelectorAll(".pl-qc").forEach(b=>b.classList.toggle("on", ans[q.dataset.q]===b.dataset.v)));
    const pick = sh.querySelector('.pl-q[data-q="time"] .pl-qc[data-v="auto"] b'); pick.textContent = `You pick (${fmtLen(askTotal(ans))})`;
    const T = ans.time==="auto" ? askTotal(ans) : +ans.time, days = Math.max(1, daysBetween(logical().dk, e.dk));
    sh.querySelector(".pl-asknote").textContent = `About ${fmtLen(T)} over ${Math.min(days, Math.max(1, Math.round(T/40)))} day${Math.min(days, Math.max(1, Math.round(T/40)))>1?"s":""}`;
  };
  const buildFromAnswers = ()=>{
    meta = readMeta(); meta.ask = {...ans}; meta.pattern = "daily";
    const today = logical().dk, T = ans.time==="auto" ? askTotal(ans) : +ans.time;
    const room = Math.max(1, daysBetween(today, e.dk));                          // days you can study on, before the test
    const n = Math.max(1, Math.min(room * 2, Math.round(T / 40)));               // ~40 min sessions, at most 2 a day
    const nd = Math.min(room, n);
    meta.start = addDays(e.dk, -nd) < today ? today : addDays(e.dk, -nd);
    const L = {new: Math.ceil(n * .35), some: Math.round(n * .2), solid: n >= 5 ? 1 : 0, well: 0}[ans.comfort] || 0;
    meta.learn = String(Math.min(3, L));
    sh.querySelector(".pl-start").value = meta.start; sh.querySelector(".pl-pattern").value = "daily"; sh.querySelector(".pl-learn").value = meta.learn;
    let days = planDays(meta.start, e.dk, "daily"); if(!days.length) days = [today];
    const fresh = Array.from({length:n}, (_,j)=>({date:days[Math.min(days.length-1, Math.floor(j * days.length / n))], tech:"recall", len:40, time:meta.time || "", note:""}));
    rows = rows.filter(r=>r.done).concat(fresh);
    calibrate(); scaleTo(T); flashPath();
    sh.querySelector(".pl-ask").hidden = true; sh.querySelector(".pl-askbtn").classList.remove("on");
    toast("Your plan's ready", `${n} session${n>1?"s":""}, about ${fmtLen(T)} in total${L ? `, starting with ${Math.min(3,L)} day${Math.min(3,L)>1?"s":""} of learning it` : ""}. Change anything below.`);
  };
  // make every open session longer or shorter, keeping their sizes in proportion, so the total lands as close to `target` as it can
  const scaleTo = (target)=>{
    const open = rows.filter(r=>!r.done), done = rows.filter(r=>r.done).reduce((a,r)=>a+(+r.len||0),0);
    const now = open.reduce((a,r)=>a+(+r.len||0),0), want = target - done; if(!open.length || now<=0) return;
    const near = (v)=> LENS.reduce((a,b)=> Math.abs(b-v) < Math.abs(a-v) ? b : a);
    open.forEach(r=>{ r.len = near((+r.len||30) * want / now); });
    for(let guard=0; guard<200; guard++){                            // then nudge one session a step at a time to get closer
      const sum = open.reduce((a,r)=>a+r.len,0), diff = want - sum; if(!diff) break;
      const up = diff > 0, pick = open.filter(r=> up ? r.len < LENS[LENS.length-1] : r.len > LENS[0]).sort((a,b)=> up ? a.len-b.len : b.len-a.len)[0]; if(!pick) break;
      const i = LENS.indexOf(pick.len), nl = LENS[i + (up ? 1 : -1)];
      if(Math.abs(want - (sum - pick.len + nl)) >= Math.abs(diff)) break;
      pick.len = nl;
    }
    if(meta.len!=="auto"){ meta.len = "auto"; const l = sh.querySelector(".pl-len"); if(l) l.value = "auto"; }   // lengths are mixed now
    draw();
  };
  sh.addEventListener("change", ev=>{
    if(ev.target.matches(".pl-total-sel")){ scaleTo(+ev.target.value); return; }
    const row = ev.target.closest(".pl-row[data-i]");
    if(row){ const r = rows[+row.dataset.i];
      if(ev.target.matches(".pl-d")) r.date = ev.target.value || r.date;
      if(ev.target.matches(".pl-t")){ r.tech = ev.target.value; r.pinned = true; if(meta.len==="auto") r.len = lenFor(r.tech, meta.kind); draw(); return; }
      if(ev.target.matches(".pl-l")) r.len = +ev.target.value;
      if(ev.target.matches(".pl-tm")) r.time = ev.target.value;
      if(ev.target.matches(".pl-d")) draw();
      return; }
    const before = meta; meta = readMeta();
    // changing the length or time updates every session; changing days asks you to remake
    if(ev.target.matches(".pl-len")) rows.forEach(r=>{ if(!r.done) r.len = meta.len==="auto" ? lenFor(r.tech, meta.kind) : +meta.len; });
    if(ev.target.matches(".pl-time")) rows.forEach(r=>{ if(!r.done) r.time = meta.time; });
    if(ev.target.matches(".pl-start, .pl-pattern")) sh.querySelector(".pl-build").classList.add("nudge");
    if(ev.target.matches(".pl-learn")){ rows = rows.filter(r=>r.done).concat(defaultRows(e, meta).filter(r=>!rows.some(d=>d.done && d.date===r.date))); sh.querySelector(".pl-build").classList.remove("nudge"); }
    draw();
  });
  sh.addEventListener("input", ev=>{ const row = ev.target.closest(".pl-row[data-i]"); if(row && ev.target.matches(".pl-n")) rows[+row.dataset.i].note = ev.target.value; });
  sh.addEventListener("click", async ev=>{
    if(ev.target.closest(".sh-x, .sh-cancel")) return closeSheet();
    const kb = ev.target.closest(".pl-k");
    if(kb){                                            // a new kind of test: new start day, new sessions (finished ones stay)
      // tap to add or remove a type. Mixed is its own thing (picking it clears the rest, picking another clears it). Up to 3.
      meta = readMeta(); const k = kb.dataset.k, cur = kindParts(meta.kind).filter(x=>x!=="general");
      let next = k==="general" ? ["general"] : cur.includes(k) ? cur.filter(x=>x!==k) : [...cur, k];
      if(next.length > 3) next = next.slice(-3);
      meta.kind = kindKey(next); meta.start = kindStart(e, meta.kind); sh.querySelector(".pl-start").value = meta.start;
      const kf = sh.querySelector(".pl-kfrom"); if(kf) kf.remove();
      rows = rows.filter(r=>r.done).concat(defaultRows(e, meta).filter(r=>!rows.some(d=>d.done && d.date===r.date)));
      sh.querySelector(".pl-build").classList.remove("nudge"); drawKind(); draw(); return; }
    if(ev.target.closest(".pl-guide")){ const g = sh.querySelector(".pl-guidebox"); g.hidden = !g.hidden; if(!g.hidden) drawGuide(); ev.target.textContent = g.hidden ? "What do these techniques mean?" : "Hide the guide"; return; }
    if(ev.target.closest(".pl-build")){ meta = readMeta(); rows = rows.filter(r=>r.done).concat(defaultRows(e, meta).filter(r=>!rows.some(d=>d.done && d.date===r.date))); ev.target.classList.remove("nudge"); draw(); }
    if(ev.target.closest(".pl-add")){ meta = readMeta(); const d = nextDay(), t0 = PREP_KINDS[meta.kind].mid[0];
      const nr = {date:d, tech:t0, len: meta.len==="auto" ? lenFor(t0, meta.kind) : +meta.len, time:meta.time, note:""};
      rows.push(nr); calibrate(); draw(); flashPath();
      const el = sh.querySelector(`.pl-row[data-i="${rows.indexOf(nr)}"]`); if(el){ el.scrollIntoView({block:"nearest"}); el.classList.add("fresh"); } }
    const tb = ev.target.closest(".pl-tot-btn");
    if(tb){ const sel = sh.querySelector(".pl-total-sel"), o = [...sel.options].map(x=>+x.value), cur = o.indexOf(+sel.value), nx = o[cur + +tb.dataset.d];
      if(nx!=null) scaleTo(nx); return; }
    if(ev.target.closest(".pl-askbtn")){ const box = sh.querySelector(".pl-ask"); box.hidden = !box.hidden; ev.target.closest(".pl-askbtn").classList.toggle("on", !box.hidden); drawAsk();
      if(!box.hidden) box.scrollIntoView({block:"nearest", behavior:"smooth"}); return; }
    const qc = ev.target.closest(".pl-qc"); if(qc){ ans[qc.closest(".pl-q").dataset.q] = qc.dataset.v; drawAsk(); return; }
    if(ev.target.closest(".pl-askx")){ sh.querySelector(".pl-ask").hidden = true; sh.querySelector(".pl-askbtn").classList.remove("on"); return; }
    if(ev.target.closest(".pl-askgo")){ buildFromAnswers(); return; }
    if(ev.target.closest(".pl-auto")){ meta = readMeta(); autoPlan(); draw(); flashPath();
      toast("Study schedule made", `${rows.filter(r=>!r.done).length} sessions for a ${esc(PREP_KINDS[meta.kind].t.toLowerCase())} class: learn it, practice it, get better, then test yourself.`); return; }
    if(ev.target.closest(".pl-need")){ const r = rows[+ev.target.closest(".pl-row").dataset.i];
      if(r.tech==="learn"){ r.pinned = false; r.tech = r.was && r.was!=="learn" ? r.was : PREP_KINDS[meta.kind].mid[0]; } else { r.was = r.tech; r.tech = "learn"; r.pinned = true; }
      if(meta.len==="auto") r.len = lenFor(r.tech, meta.kind); draw(); return; }
    if(ev.target.closest(".pl-x")){ rows.splice(+ev.target.closest(".pl-row").dataset.i, 1); calibrate(); draw(); flashPath(); }
    if(ev.target.closest(".pl-remove")){ closeSheet(); unplanPrep(e.uid); }
    if(ev.target.closest(".pl-deltest")){ closeSheet(); removeTest(e, "del"); }
  });
  // change the test date right here: the test moves on your calendar, and sessions that would land on or after it slide back
  sh.querySelector(".pl-testdate").addEventListener("change", async ev=>{
    const dk = ev.target.value, today = logical().dk;
    if(!dk || dk===e.dk) return;
    if(dk < today){ ev.target.value = e.dk; return toast("That day's already gone", "Pick today or a day after."); }
    await moveTest(e, dk);
    e.dk = dk; e.days = daysBetween(today, dk);
    sh.querySelector(".pl-dl").textContent = dayLabel(dk);
    sh.querySelector(".pl-rel").textContent = "· " + (e.days===0 ? "today" : e.days===1 ? "tomorrow" : `in ${e.days} days`);
    const st = sh.querySelector(".pl-start"); st.max = addDays(dk, -1); if(st.value >= dk) st.value = kindStart(e, meta.kind);
    const late = rows.filter(r=>!r.done && r.date >= dk), days = [];
    for(let k = addDays(dk, -1); k >= today && days.length < late.length; k = addDays(k, -1)) days.unshift(k);
    if(late.length && !days.length) rows = rows.filter(r=>!late.includes(r)); else late.forEach((r, i)=>{ r.date = days[i % days.length]; });
    draw();
  });
  // rename the test: type in the title, Enter or click away saves it, Esc puts it back
  const nameIn = sh.querySelector(".pl-name");
  const fitName = ()=>{ const cs = getComputedStyle(nameIn), cx = (fitName.c ||= document.createElement("canvas").getContext("2d")); cx.font = cs.font;
    nameIn.style.width = Math.min(Math.ceil(cx.measureText(nameIn.value || " ").width) + 16, nameIn.parentNode.parentNode.clientWidth - 34) + "px"; };
  requestAnimationFrame(fitName); nameIn.addEventListener("input", fitName);
  sh.querySelector(".pl-name-ed").addEventListener("click", ()=>{ nameIn.focus(); nameIn.select(); });
  const commitName = async ()=>{
    await renameTest(e, nameIn.value);
    nameIn.value = e.name; fitName();
  };
  nameIn.addEventListener("keydown", ev=>{
    if(ev.key==="Enter"){ ev.preventDefault(); nameIn.blur(); }
    else if(ev.key==="Escape"){ ev.preventDefault(); ev.stopPropagation(); nameIn.value = e.name; fitName(); nameIn.blur(); }
  });
  nameIn.addEventListener("blur", commitName);
  sh.addEventListener("submit", async ev=>{ ev.preventDefault(); if(document.activeElement===nameIn) await renameTest(e, nameIn.value); meta = readMeta(); closeSheet(); await savePlan(e, rows, meta); });
}
// Rename a test everywhere in Lock In (calendar, Tests, Suggestions, its study sessions, Locked).
// The new name is kept on top of the calendar's copy, so a sync doesn't undo it. Google Calendar itself keeps the old name.
async function renameTest(e, raw){
  let name = String(raw||"").replace(/\s+/g," ").trim();
  if(!name || name===e.name) return false;
  if(!isTestTitle(name)) name += " test";                   // so it stays a test (Tests list, study plan, countdown)
  const old = e.name, oldNames = {...(state.calTitles||{})}, oldText = new Map();
  state.calTitles = {...oldNames, [e.uid]: name};
  const swap = (txt, a, b)=> txt.endsWith(": "+a) ? txt.slice(0, -a.length) + b : txt===a ? b : txt;
  for(const t of state.tasks) if(t.prepFor===e.uid || t.recoUid===e.uid){ const nt = swap(t.text, old, name); if(nt!==t.text){ oldText.set(t.id, t.text); t.text = nt; } }
  e.name = name; e.title = name;
  await save("calTitles"); if(oldText.size) await save("tasks"); renderAll();
  toast("Test renamed", `Now “${esc(name)}” everywhere in Lock In.`, async ()=>{
    state.calTitles = oldNames; for(const t of state.tasks) if(oldText.has(t.id)) t.text = oldText.get(t.id);
    e.name = old; e.title = old; const inp = document.querySelector("#sheetOv .pl-name"); if(inp){ inp.value = old; inp.dispatchEvent(new Event("input")); }
    await save("calTitles"); await save("tasks"); renderAll();
  });
  return true;
}
// "+ Add a test": a test that isn't on your calendar yet, then straight into its plan
function openNewTest(){
  const sh = openSheet(`
    <div class="sh-head"><div><div class="sh-kick">New test</div><div class="sh-title">What's the test?</div></div><button type="button" class="sh-x" title="Close">✕</button></div>
    <label class="sh-field"><span>Name</span><input class="nt-name" placeholder="e.g. Chem unit 5 test" required></label>
    <label class="sh-field"><span>Date</span><input type="date" class="nt-date" required min="${addDays(logical().dk,1)}" value="${addDays(logical().dk,7)}"></label>
    <div class="sh-foot"><span style="flex:1"></span><button type="button" class="ghost mini sh-cancel">Cancel</button><button class="primary mini">Next: plan it</button></div>`, "small-sheet");
  setTimeout(()=>sh.querySelector(".nt-name").focus(), 50);
  sh.addEventListener("click", ev=>{ if(ev.target.closest(".sh-x, .sh-cancel")) closeSheet(); });
  sh.addEventListener("submit", async ev=>{
    ev.preventDefault();
    let name = sh.querySelector(".nt-name").value.trim(), date = sh.querySelector(".nt-date").value; if(!name || !date) return;
    if(!isTestTitle(name)) name += " test";
    closeSheet(true);
    await addDueItem(name, date, null, "");
    const it = (state.dueItems||[]).slice(-1)[0], uid = "l|"+it.id;
    openPlanEditor(uid);
  });
}

// ----- projects: long-term things with steps -----
const PROJ_TYPES = [["competition","Competition"],["build","Build / engineering"],["essay","Essay or paper"],["presentation","Presentation"],["other","Other"]];
const projTypes = ()=> [...PROJ_TYPES.slice(0,-1), ...(state.projKinds||[]).map(k=>["k:"+k.id, k.name]), ["other","Your own…"]];
const kindName = (p)=> p.kindName || (projTypes().find(x=>x[0]===p.type)||[,""])[1];
function openProjectEditor(id){
  const p0 = (state.projects||[]).find(x=>x.id===id);
  let p = p0 ? JSON.parse(JSON.stringify(p0)) : {id:Math.random().toString(36).slice(2), name:"", type:"competition", due:addDays(logical().dk, 30), steps:[], weekly:0, weeklyLen:45};
  if(!p0) p.steps = planSteps(p.type, p.due);
  const sh = openSheet(`
    <div class="sh-head"><div><div class="sh-kick">${p0 ? "Project" : "New project"}</div><div class="sh-title">${p0 ? esc(p.name) : "Break it into steps"}</div>
      <div class="sh-sub">Each step gets its own deadline, and shows up in Suggestions when it's time.</div></div><button type="button" class="sh-x" title="Close">✕</button></div>
    <div class="sh-quick pj-top">
      <label class="sh-field grow2"><span>Name</span><input class="pj-name" placeholder="e.g. Science fair project" value="${esc(p.name)}" required></label>
      <label class="sh-field"><span>Due</span><input type="date" class="pj-due" value="${p.due}" min="${p0 ? (p.due < logical().dk ? p.due : logical().dk) : addDays(logical().dk,1)}"></label>
      <label class="sh-field"><span>Kind</span><select class="pj-type">${optList(projTypes(), p.type)}</select></label>
    </div>
    <div class="pj-own" ${p.type==="other" ? "" : "hidden"}>
      <label class="sh-field"><span>Name your kind</span><input class="pj-kind" placeholder="e.g. Science fair, Eagle project, Portfolio" value="${esc(p.kindName||"")}"></label>
      <label class="pj-savekind"><input type="checkbox" class="pj-keep" checked> Save these steps as a template for next time</label>
    </div>
    <div class="sh-quick">
      <label class="sh-field"><span>Work sessions</span><select class="pj-weekly">${optList([[0,"Only the steps"],[1,"Once a week"],[2,"Twice a week"],[3,"3 times a week"]], p.weekly||0)}</select></label>
      <label class="sh-field"><span>Each one</span><select class="pj-wlen">${optList(LENS.map(n=>[n, fmtLen(n)]), p.weeklyLen||45)}</select></label>
      <button type="button" class="ghost mini pj-build" title="Swap the steps below for the template for this kind of project">Use template steps</button>
    </div>
    <div class="sh-rows-h"><span>Steps</span><span class="muted small pj-count"></span></div>
    <div class="pj-rows"></div>
    <button type="button" class="sh-add pj-add">+ Add a step</button>
    <div class="sh-foot">${p0 ? `<button type="button" class="ghost mini sh-danger pj-del">Delete project</button>` : ""}<span style="flex:1"></span>
      <button type="button" class="ghost mini sh-cancel">Cancel</button><button class="primary mini">${p0 ? "Save" : "Add project"}</button></div>`, "plan-sheet");
  if(p.club){                                    // a club comes from its folder: no kind/template/delete here, and the date lives in the files
    sh.querySelector(".sh-kick").textContent = "Club";
    sh.querySelector(".sh-sub").textContent = `Made from your ${p.name} folder. Ticks, dates and work sessions you set here stay. To add or rename steps, change the files.`;
    sh.querySelector(".pj-type").closest(".sh-field").style.display = "none"; sh.querySelector(".pj-own").hidden = true; sh.querySelector(".pj-keep").checked = false;
    sh.querySelector(".pj-build").style.display = "none"; const del = sh.querySelector(".pj-del"); if(del) del.style.display = "none";
    if(p.dueGuess) sh.querySelector(".pj-due").closest(".sh-field").style.display = "none";
  }
  const openSteps = new Set();
  const draw = ()=>{
    const openRefs = [...openSteps].map(i=>p.steps[i]); p.steps.sort((a,b)=>a.date<b.date?-1:a.date>b.date?1:0);
    openSteps.clear(); openRefs.forEach(st=>{ const i = p.steps.indexOf(st); if(i>=0) openSteps.add(i); });
    sh.querySelector(".pj-rows").innerHTML = p.steps.map((st,i)=>{
      const subs = st.subs||[], sd = subs.filter(x=>x.done).length, open = openSteps.has(i);
      return `<div class="pj-step ${open?"open":""}" data-i="${i}"><div class="pj-row ${st.done?"done":""}" data-i="${i}">
        <input type="checkbox" class="pj-c" ${st.done?"checked":""} title="Done">
        <input class="pj-t" value="${esc(st.t)}" placeholder="What's this step?">
        <button type="button" class="pj-more ${subs.length||st.notes?"has":""}" title="Details: a checklist and notes for this step">${subs.length ? `${sd}/${subs.length}` : st.notes ? "Notes" : "Details"}<svg viewBox="0 0 24 24"><path d="M6 9l6 6 6-6"/></svg></button>
        <input type="date" class="pj-d" value="${st.date}">
        <button type="button" class="pl-x" title="Remove">✕</button></div>
        <div class="pj-sub"><div>
          ${subs.map((x,j)=>`<div class="pj-si ${x.done?"done":""}" data-j="${j}"><input type="checkbox" class="pj-sc" ${x.done?"checked":""}><input class="pj-st" value="${esc(x.t)}" placeholder="A smaller piece, e.g. find 3 sources"><button type="button" class="pl-x pj-sx" title="Remove">✕</button></div>`).join("")}
          <button type="button" class="pj-sadd">+ Add a detail</button>
          <textarea class="pj-notes" rows="2" placeholder="Notes for this step: links, requirements, who to ask…">${esc(st.notes||"")}</textarea>
        </div></div></div>`;
    }).join("") || `<div class="muted small pl-empty">No steps yet.</div>`;
    const d = p.steps.filter(s=>s.done).length;
    sh.querySelector(".pj-count").textContent = p.steps.length ? `${d}/${p.steps.length} done` : "";
  };
  draw();
  if(!p0) setTimeout(()=>sh.querySelector(".pj-name").focus(), 50);
  sh.addEventListener("input", ev=>{
    const step = ev.target.closest(".pj-step"); if(!step) return; const st = p.steps[+step.dataset.i];
    if(ev.target.matches(".pj-t")) st.t = ev.target.value;
    if(ev.target.matches(".pj-st")) st.subs[+ev.target.closest(".pj-si").dataset.j].t = ev.target.value;
    if(ev.target.matches(".pj-notes")) st.notes = ev.target.value;
  });
  sh.addEventListener("change", ev=>{
    const step = ev.target.closest(".pj-step");
    if(step){ const st = p.steps[+step.dataset.i];
      if(ev.target.matches(".pj-sc")){ st.subs[+ev.target.closest(".pj-si").dataset.j].done = ev.target.checked;
        if(st.subs.length && st.subs.every(x=>x.done)) st.done = true; draw(); return; }      // every detail done → step done
      if(ev.target.matches(".pj-c")) st.done = ev.target.checked; if(ev.target.matches(".pj-d")) st.date = ev.target.value || st.date;
      if(ev.target.matches(".pj-c, .pj-d")) draw(); return; }
    if(ev.target.matches(".pj-type")) sh.querySelector(".pj-own").hidden = ev.target.value!=="other";
    if(ev.target.matches(".pj-due, .pj-type") && !p0 && !p.steps.some(s=>s.done || s.edited)){   // a new project follows its template until you edit a step
      p.due = sh.querySelector(".pj-due").value || p.due; p.type = sh.querySelector(".pj-type").value; p.steps = planSteps(p.type, p.due); draw(); }
  });
  sh.addEventListener("keydown", ev=>{
    if(ev.key!=="Enter" || !ev.target.matches(".pj-st")) return; ev.preventDefault();
    const i = +ev.target.closest(".pj-step").dataset.i; ev.target.blur(); sh.querySelector(`.pj-step[data-i="${i}"] .pj-sadd`).click();
  });
  sh.addEventListener("focusin", ev=>{ const step = ev.target.closest(".pj-step"); if(step) p.steps[+step.dataset.i].edited = true; });
  sh.addEventListener("click", async ev=>{
    if(ev.target.closest(".sh-x, .sh-cancel")) return closeSheet();
    if(ev.target.closest(".pj-build")){ p.due = sh.querySelector(".pj-due").value || p.due; p.type = sh.querySelector(".pj-type").value; p.steps = planSteps(p.type, p.due); draw(); }
    if(ev.target.closest(".pj-add")){ const last = p.steps.slice(-1)[0]; p.steps.push({t:"", date: last ? last.date : logical().dk, done:false, edited:true}); draw();
      const r = sh.querySelector(".pj-rows").lastElementChild; r.querySelector(".pj-t").focus(); }
    const step = ev.target.closest(".pj-step");
    if(step){ const i = +step.dataset.i, st = p.steps[i];
      if(ev.target.closest(".pj-more")){ openSteps.has(i) ? openSteps.delete(i) : openSteps.add(i); draw();
        if(openSteps.has(i) && !(st.subs||[]).length) sh.querySelector(`.pj-step[data-i="${i}"] .pj-sadd`).focus(); return; }
      if(ev.target.closest(".pj-sadd")){ st.subs = [...(st.subs||[]), {t:"", done:false}]; st.edited = true; draw();
        const items = sh.querySelectorAll(`.pj-step[data-i="${i}"] .pj-st`); items[items.length-1].focus(); return; }
      if(ev.target.closest(".pj-sx")){ st.subs.splice(+ev.target.closest(".pj-si").dataset.j, 1); draw(); return; }
      if(ev.target.closest(".pl-x")){ p.steps.splice(i, 1); openSteps.clear(); draw(); return; }
    }
    if(ev.target.closest(".pj-del")){ closeSheet(); const old = state.projects.find(x=>x.id===p.id);
      state.projects = state.projects.filter(x=>x.id!==p.id); clearProjSessions(p.id); await save("projects"); renderAll();
      toast(`Deleted “${old.name}”`, "", async ()=>{ state.projects = [...state.projects, old]; await save("projects"); renderAll(); }); }
  });
  sh.addEventListener("submit", async ev=>{
    ev.preventDefault();
    p.name = sh.querySelector(".pj-name").value.trim(); if(!p.name) return;
    p.due = sh.querySelector(".pj-due").value || p.due; p.type = sh.querySelector(".pj-type").value;
    p.weekly = +sh.querySelector(".pj-weekly").value; p.weeklyLen = +sh.querySelector(".pj-wlen").value;
    p.subject = detectSubject(p.name);
    p.steps = p.steps.filter(s=>s.t.trim()).map(({edited, ...s})=>{
      const subs = (s.subs||[]).filter(x=>x.t.trim()).map(x=>({...x, t:x.t.trim()}));
      const out = {...s, t:s.t.trim(), subs}; if(!subs.length) delete out.subs; if(!(out.notes||"").trim()) delete out.notes; return out; });
    if(p.type==="other"){
      const kn = sh.querySelector(".pj-kind").value.trim(); p.kindName = kn || "";
      if(kn && sh.querySelector(".pj-keep").checked && p.steps.length){         // your own kind, with these steps as its template
        const span = Math.max(1, daysFrom(logical().date, p.due) - 1);
        const kind = {id:Math.random().toString(36).slice(2), name:kn,
          steps:p.steps.map(st=>[st.t, Math.min(1, Math.max(0, daysFrom(logical().date, st.date)/span)), (st.subs||[]).map(x=>x.t)])};
        state.projKinds = [...(state.projKinds||[]).filter(k=>k.name.toLowerCase()!==kn.toLowerCase()), kind]; await save("projKinds");
        p.type = "k:"+kind.id; delete p.kindName;
      }
    } else delete p.kindName;
    state.projects = p0 ? state.projects.map(x=>x.id===p.id ? p : x) : [...(state.projects||[]), p];
    planProjSessions(p);
    await save("projects"); await save("tasks"); closeSheet(); renderAll();
    toast(p0 ? "Project saved" : `Added “${p.name}”`, `Due ${dayLabel(p.due)} · ${p.steps.length} steps${p.weekly ? ` · ${p.weekly}× a week, ${fmtLen(p.weeklyLen)}` : ""}`);
  });
}
// Project done: every step ticked, off the Projects list, and its work sessions you didn't get to are cleared.
async function projectDone(p){
  const snapP = JSON.parse(JSON.stringify(p)), snapT = JSON.parse(JSON.stringify(state.tasks)), today = logical().dk;
  p.doneAt = today; p.steps.forEach(s=>{ s.done = true; (s.subs||[]).forEach(x=>{ x.done = true; }); });
  state.tasks = state.tasks.filter(t=>t.done || !(t.projFor===p.id || String(t.recoUid||"").startsWith("p|"+p.id+"|")));
  await save("projects"); await save("tasks"); renderAll();
  const calIt = p.due && upcomingItems(true).find(x=>x.date && ymd(x.date)===p.due && norm(x.title)===norm(p.name));
  if(calIt && calIt.src!=="local"){ state.todoDone[calIt.key] = true; await save("todoDone"); }
  if(calIt && calIt.src==="local"){ calIt.local.done = true; await save("dueItems"); }
  const calBack = calIt ? await calRemove(calIt) : null;                                     // on your To-do calendar too? off it goes
  toast(`Project done: ${esc(p.name)}`, "Nice. It's off your Projects list.", async ()=>{
    state.projects = state.projects.map(x=>x.id===p.id ? snapP : x); state.tasks = snapT;
    if(calIt){ if(calIt.src==="local"){ calIt.local.done = false; await save("dueItems"); } else { delete state.todoDone[calIt.key]; await save("todoDone"); } }
    await save("projects"); await save("tasks"); await calRestore(calBack); renderAll(); });
}
// New due date: steps that were after it move to the new date, and work sessions get re-planned.
async function moveProject(p, dk){
  const today = logical().dk;
  if(!dk || dk===p.due) return;
  if(dk < today) return toast("That day's already gone", "Pick today or a day after.");
  const snapP = JSON.parse(JSON.stringify(p)), snapT = JSON.parse(JSON.stringify(state.tasks));
  p.due = dk; let n = 0;
  for(const st of p.steps) if(!st.done && st.date > dk){ st.date = dk; n++; }
  if(p.weekly) planProjSessions(p);
  await save("projects"); await save("tasks"); renderAll();
  toast("Due date changed", `${esc(p.name)} → ${dayLabel(dk)}${n ? ` · ${n} step${n>1?"s":""} moved up to it` : ""}`, async ()=>{
    state.projects = state.projects.map(x=>x.id===p.id ? snapP : x); state.tasks = snapT; await save("projects"); await save("tasks"); renderAll(); });
}
// work sessions: a few each week for the next 2 weeks (it keeps topping them up as the weeks go by)
function clearProjSessions(pid){ state.tasks = state.tasks.filter(t=>!(t.projFor===pid && !t.done && t.date >= logical().dk)); }
function planProjSessions(p){
  clearProjSessions(p.id);
  if(!p.weekly) return;
  const today = logical().dk, gap = Math.round(7 / p.weekly);
  for(let k = addDays(today, 1), n = 0; k < p.due && k <= addDays(today, 14); k = addDays(k, gap), n++){
    const next = p.steps.find(s=>!s.done && s.date >= k) || p.steps.find(s=>!s.done);
    const slot = findSlotOn(k, p.weeklyLen);
    state.tasks.push({id:Math.random().toString(36).slice(2), text:`${p.name}: ${next ? next.t : "work session"}`, desc:next ? `Step due ${shortDay(next.date)}` : "",
      subject:p.subject||"Other", date:k, done:false, from:slot?slot.s:null, to:slot?slot.e:null, projFor:p.id});
  }
}
function topUpProjSessions(){                                   // once a day, keep two weeks of work sessions ahead
  let changed = false;
  for(const p of state.projects||[]){
    if(!p.weekly || p.doneAt || p.due <= logical().dk) continue;
    const ahead = state.tasks.filter(t=>t.projFor===p.id && t.date > addDays(logical().dk, 7)).length;
    if(!ahead){ planProjSessions(p); changed = true; }
  }
  if(changed) save("tasks");
}

const clubStepOpen = new Set();
const clubView = (id)=>{ const v = (state.clubOpen||{})[id]; return v===true ? 2 : v===false ? 1 : v==null ? 1 : +v; };   // 0 name only, 1 a few, 2 all                 // which club steps have their checklist open (Clubs tab)
function renderPrep(){
  const box = $("prepBox"); if(!box) return;
  const po = LockInLayout.shown(state.layout).partsOff, showT = !po.includes("cal.tests");   // Settings → Layout → Coming up
  const projs = (state.projects||[]).filter(p=>!p.club && !p.doneAt && (p.steps.some(s=>!s.done) || p.due >= logical().dk));
  const showP = !po.includes("cal.proj") && (projs.length > 0 || !simpleMode());      // Default mode: only while you have a project going, so its deadline never goes missing
  const clubs = (state.projects||[]).filter(p=>p.club), showC = !po.includes("cal.clubs") && clubs.length > 0;
  try{ syncLockedTests(prepTests()); }catch(e){}                  // so Locked knows your tests and plans
  if(!showT && !showP && !showC){ box.innerHTML = ""; return; }
  const on = {tests:showT, proj:showP, clubs:showC}, tab = on[state.prepTab] ? state.prepTab : ["tests","proj","clubs"].find(k=>on[k]);
  const tests = prepTests(), past = pastTests();
  // a calendar icon that opens the date picker (the see-through input sits on top of it), and the ✓ done button
  const dateBtn = (cls, val, title)=> `<label class="icon-btn date-btn ${cls}" title="${title}">${ic("cal")}<input type="date" value="${val}" min="${logical().dk}" aria-label="${title}"></label>`;
  const doneBtn = (cls, title)=> `<button type="button" class="icon-btn ${cls}" title="${title}" aria-label="${title}">${ic("check")}</button>`;
  const askRow = (yes, cls, val)=> `<div class="prep-ask"><button type="button" class="prep-fin ${cls}-fin">${ic("check")}<span>${yes}</span></button><label class="prep-fin alt date-btn ${cls}-dt">${ic("cal")}<span>New date</span><input type="date" value="${val}" min="${logical().dk}" aria-label="Pick a new date"></label></div>`;
  const dueLine = (p)=>{ const days = daysFrom(logical().date, p.due);
    if(p.dueGuess) return p.dueSlot ? `No ${esc(p.dueSlot.toLowerCase())} date yet${p.dueFile ? ` · add it in ${esc(p.dueFile)}` : ""}` : "No due date yet";
    return `${p.club ? esc(p.dueLabel||"Event") : "Due"} ${dayLabel(p.due)} · ${days<0 ? "past" : days===0 ? "today" : days===1 ? "tomorrow" : `in ${days} days`}`; };
  let body = "";
  if(tab==="tests"){
    body = past.map(e=>`<div class="prep-row past" data-uid="${esc(e.uid)}"><span class="prep-dot"></span><div class="grow"><b>${esc(e.name)}</b>
        <div class="muted small">Was ${dayLabel(e.dk)} · did you take it, or did it get moved?</div>${askRow("Test done", "prep", e.dk)}</div>
        <button class="x prep-x" title="Delete this test" aria-label="Delete this test">✕</button></div>`).join("");
    body += tests.map(e=>{
      const plan = state.tasks.filter(t=>t.prepFor===e.uid).sort((a,b)=>a.date<b.date?-1:1);
      const lk = (state.lockedLog||{})[e.uid], lockedBtn = `<button class="icon-btn prep-locked" title="Study for it in Locked" aria-label="Study in Locked">${LOCKED_ICON}</button>`;
      const notes = lockedNotesFor(e);
      const when = `${dayLabel(e.dk)} · ${e.days===0 ? "today" : e.days===1 ? "tomorrow" : `in ${e.days} days`}${lk && lk.n ? ` · ${lk.n} in Locked${lk.score!=null ? ` (${lk.score}%)` : ""}` : ""}${notes ? ` · <button type="button" class="prep-notes" title="Open what you need to know in Locked">${esc(notes)}</button>` : ""}`;
      if(!plan.length) return `<div class="prep-row" data-uid="${esc(e.uid)}"><span class="prep-dot"></span><div class="grow"><b>${esc(e.name)}</b><div class="muted small">${when}</div></div>
        <button class="primary mini prep-go">Plan study</button>${dateBtn("prep-dt", e.dk, "Change the test date")}${doneBtn("prep-done", "Test done: clear it off")}${lockedBtn}<button class="x prep-x" title="Delete this test" aria-label="Delete this test">✕</button></div>`;
      const done = plan.filter(t=>t.done).length, pm = prepPlan(e.uid)||{}, topics = pm.topics, ks = (PREP_KINDS[pm.kind]||{}).s;
      return `<div class="prep-row planned" data-uid="${esc(e.uid)}"><span class="prep-dot"></span><div class="grow"><b>${esc(e.name)}</b><div class="muted small">${when}${ks ? ` · ${ks}` : ""} · ${done}/${plan.length} done${topics ? ` · ${esc(topics)}` : ""}</div>
        ${done===plan.length || e.days===0 ? `<button type="button" class="prep-fin" title="${done===plan.length ? "Every study session is done" : "Took it already"}? Click to clear this test off the list">${ic("check")}<span>Test done</span></button>` : `<div class="prep-days">${plan.map(t=>`<span class="pd ${t.done?"done":""} ${t.date===logical().dk?"now":""}" ${t.done ? "" : `draggable="true" data-tid="${esc(t.id)}"`} title="${esc(t.text)}${t.from!=null ? " · "+fmt(t.from) : ""}${t.done ? "" : " (drag onto a day in the calendar to move it)"}">${dayLabel(t.date).split(",")[0]}</span>`).join("")}</div>`}</div>
        ${dateBtn("prep-dt", e.dk, "Change the test date")}${done===plan.length || e.days===0 ? "" : doneBtn("prep-done", "Test done: clear it off, even if you didn't use every session")}${lockedBtn}<button class="icon-btn prep-edit" title="Edit plan" aria-label="Edit plan"><svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round"><path d="M4 20h4L19 9l-4-4L4 16z"/><path d="M13.5 6.5l4 4"/></svg></button></div>`;
    }).join("");
    if(!body) body = `<div class="muted small prep-empty">No tests coming up. Tests on your calendar show up here, or add one.</div>`;
    body += `<div class="prep-foot"><button class="sh-add prep-new">+ Add a test</button><button class="sh-add prep-open-locked">${LOCKED_ICON} Open Locked</button></div>`;
  } else if(tab==="clubs"){
    const clubDay = (k)=>{ const [y,m,d] = k.split("-").map(Number), dt = new Date(y,m-1,d), n = daysFrom(logical().date, k);
      return n===0 ? "today" : n===1 ? "tomorrow" : n>1 && n<7 ? dt.toLocaleDateString(undefined,{weekday:"short"}) : dt.toLocaleDateString(undefined,{month:"short", day:"numeric"}); };
    // each club folder (Robotics, Debate…): progress, the date it's working toward, and its steps. Closed it shows the next 3;
    // open it (the arrow, or click the club's name) to see every step, and open a step to tick its checklist.
    const chev = `<svg viewBox="0 0 24 24"><path d="M6 9l6 6 6-6"/></svg>`;
    body = clubs.map(p=>{
      const isDone = (s)=> s.done || ((s.subs||[]).length > 0 && s.subs.every(x=>x.done));
      const done = p.steps.filter(isDone).length, n = p.steps.length || 1, v = clubView(p.id), open = v===2;
      const list = p.steps.map((s,i)=>({s,i})).filter(x=>open || !isDone(x.s)).slice(0, open ? 999 : 3);
      const stepRow = ({s,i})=>{ const sd = isDone(s), late = !sd && s.date < logical().dk, subs = s.subs||[], so = clubStepOpen.has(p.id+"|"+i);
        return `<div class="club-st ${sd?"done":""} ${late?"late":""} ${so?"open":""}" data-i="${i}"><input type="checkbox" class="club-c" data-i="${i}" ${sd?"checked":""} aria-label="Done">
          <span class="club-t ${subs.length || s.notes ? "has" : ""}" data-i="${i}">${esc(s.t)}${subs.length ? ` <em>${subs.filter(x=>x.done).length}/${subs.length}</em>` : ""}</span>
          ${subs.length || s.notes ? `<button class="club-x" data-i="${i}" title="${so ? "Hide" : "Show"} the details" aria-label="Details">${chev}</button>` : ""}<i>${late ? "was due " : ""}${clubDay(s.date)}</i></div>
          ${so ? `<div class="club-subs">${subs.map((x,j)=>`<label class="club-sub ${x.done?"done":""}"><input type="checkbox" class="club-sc" data-i="${i}" data-j="${j}" ${x.done?"checked":""}><span>${esc(x.t)}</span></label>`).join("")}${s.notes ? `<div class="club-note">${esc(s.notes)}</div>` : ""}</div>` : ""}`; };
      const left = p.steps.length - done;
      if(v===0) return `<div class="prep-row proj club shut" data-pid="${p.id}"><span class="prep-dot"></span><div class="grow"><button class="club-h" title="Show the next steps"><b>${esc(p.name)}</b>${chev}</button></div></div>`;
      return `<div class="prep-row proj club ${open?"open":""}" data-pid="${p.id}"><span class="prep-dot"></span><div class="grow"><button class="club-h" title="${open ? "Close it" : "Show every step"}"><b>${esc(p.name)}</b>${chev}</button>
        <div class="muted small">${dueLine(p)} · ${done}/${p.steps.length}${p.weekly ? ` · ${p.weekly}× a week` : ""}</div>
        <div class="pj-bar"><i style="width:${Math.round(done/n*100)}%"></i></div>
        ${list.length ? `<div class="club-steps">${list.map(stepRow).join("")}</div>` : `<div class="small pj-next">All steps done ✓</div>`}
        ${open ? `<button class="club-more" data-v="1">Show less</button>` : left > 3 || done ? `<button class="club-more" data-v="2">Show all ${p.steps.length} steps${done ? ` (${done} done)` : ""}</button>` : ""}</div>
        <button class="icon-btn pj-edit" title="Edit dates and work sessions" aria-label="Edit"><svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round"><path d="M4 20h4L19 9l-4-4L4 16z"/><path d="M13.5 6.5l4 4"/></svg></button></div>`;
    }).join("");
    body += `<div class="muted small club-foot">From your study folder. Change the files and this updates.</div>`;
  } else {
    body = projs.map(p=>{
      const done = p.steps.filter(s=>s.done).length, n = p.steps.length || 1, next = p.steps.find(s=>!s.done);
      const days = daysFrom(logical().date, p.due), late = next && next.date < logical().dk, over = days < 0;
      return `<div class="prep-row proj ${over?"past":""}" data-pid="${p.id}"><span class="prep-dot"></span><div class="grow"><b>${esc(p.name)}</b>
        <div class="muted small">${kindName(p) && p.type!=="other" || p.kindName ? esc(kindName(p))+" · " : ""}${dueLine(p)}${p.weekly ? ` · ${p.weekly}× a week` : ""}</div>
        <div class="pj-bar"><i style="width:${Math.round(done/n*100)}%"></i></div>
        <div class="small pj-next ${late?"late":""}">${next ? `Next: ${esc(next.t)}${(next.subs||[]).length ? ` (${next.subs.filter(x=>x.done).length}/${next.subs.length})` : ""} · ${late ? "was due " : "by "}${dayLabel(next.date).split(",").slice(0,2).join(",")}` : "All steps done ✓"}</div>
        ${over ? `<div class="muted small pj-over">The due date went by. Finished it, or did it get pushed back?</div>${askRow("Project done", "pj", p.due < logical().dk ? logical().dk : p.due)}` : ""}</div>
        ${over ? "" : dateBtn("pj-dt", p.due, "Change the due date") + doneBtn("pj-done", "Project done: clear it off")}<button class="icon-btn pj-edit" title="Edit project" aria-label="Edit project"><svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round"><path d="M4 20h4L19 9l-4-4L4 16z"/><path d="M13.5 6.5l4 4"/></svg></button></div>`;
    }).join("") || `<div class="muted small prep-empty">No big projects yet? Find some!</div>`;
    body += `<button class="sh-add pj-new">+ New project</button>`;
  }
  box.innerHTML = `<div class="prep"><div class="prep-tabs" role="tablist">
      ${showT ? `<button class="prep-tab ${tab==="tests"?"on":""}" data-pt="tests">Tests${tests.length+past.length ? ` <span>${tests.length+past.length}</span>` : ""}</button>` : ""}
      ${showP ? `<button class="prep-tab ${tab==="proj"?"on":""}" data-pt="proj">Projects${projs.length ? ` <span>${projs.length}</span>` : ""}</button>` : ""}
      ${showC ? `<button class="prep-tab ${tab==="clubs"?"on":""}" data-pt="clubs">Clubs <span>${clubs.length}</span></button>` : ""}</div>${body}</div>`;
}
$("calCard").addEventListener("click", async e=>{
  const pt = e.target.closest(".prep-tab"); if(pt){ state.prepTab = pt.dataset.pt; save("prepTab"); renderPrep(); return; }
  if(e.target.closest(".prep-new")) return openNewTest();
  if(e.target.closest(".prep-open-locked")) return openLocked({});
  if(e.target.closest(".prep-locked") || e.target.closest(".prep-notes")) return openLocked({test:e.target.closest(".prep-row").dataset.uid});
  if(e.target.closest(".pj-new")) return openProjectEditor();
  const row = e.target.closest(".prep-row"); if(!row) return;
  if(row.classList.contains("club")){                       // the Clubs tab: open/close, tick steps and their checklists
    const p = state.projects.find(x=>x.id===row.dataset.pid); if(!p) return;
    const redraw = ()=>{ renderPrep(); if(typeof renderFileNotes==="function") renderFileNotes(); };
    const ch = e.target.closest(".club-h, .club-more");      // name → a few steps → every step → just the name again
    if(ch){ const v = ch.dataset.v ? +ch.dataset.v : (clubView(p.id) + 1) % 3; state.clubOpen = {...(state.clubOpen||{}), [p.id]: v}; save("clubOpen"); renderPrep(); return; }
    const cx = e.target.closest(".club-x, .club-t.has");
    if(cx){ const k = p.id+"|"+cx.dataset.i; clubStepOpen.has(k) ? clubStepOpen.delete(k) : clubStepOpen.add(k); renderPrep(); return; }
    const sc = e.target.closest(".club-sc");
    if(sc){ const st = p.steps[+sc.dataset.i], x = st && st.subs[+sc.dataset.j]; if(!x) return;
      x.done = sc.checked; st.done = st.subs.every(y=>y.done); await save("projects"); redraw(); return; }
    const cc = e.target.closest(".club-c");
    if(cc){ const st = p.steps[+cc.dataset.i]; if(!st) return;
      const prev = {done:st.done, subs:(st.subs||[]).map(x=>x.done)};
      st.done = cc.checked; (st.subs||[]).forEach(x=>{ x.done = cc.checked; }); cc.closest(".club-st").classList.toggle("done", cc.checked); await save("projects");
      setTimeout(()=>{ renderAll(); if(typeof renderFileNotes==="function") renderFileNotes(); }, 350);
      if(cc.checked) toast(`Done: ${esc(st.t)}`, esc(p.name), async ()=>{ st.done = prev.done; (st.subs||[]).forEach((x,j)=>{ x.done = prev.subs[j]; }); await save("projects"); renderAll(); });
      return; }
    if(e.target.closest(".club-st, .club-subs")) return;
    if(e.target.closest(".pj-edit")) openProjectEditor(p.id);
    return;
  }
  if(e.target.closest(".date-btn")) return;                 // the date picker handles it (see the change listener below)
  if(row.dataset.pid){ const p = state.projects.find(x=>x.id===row.dataset.pid);
    if(p && e.target.closest(".pj-done, .pj-fin")){ row.classList.add("leaving"); setTimeout(()=>projectDone(p), 220); return; }
    if(e.target.closest(".pj-edit") || !e.target.closest("button")) openProjectEditor(row.dataset.pid); return; }
  if(e.target.closest(".prep-go, .prep-edit")) openPlanEditor(row.dataset.uid);
  else if(e.target.closest(".prep-x")){ const t = findTest(row.dataset.uid); if(t) removeTest(t, "del"); }
  else if(e.target.closest(".prep-fin, .prep-done")){ const t = findTest(row.dataset.uid); if(t){ row.classList.add("leaving"); setTimeout(()=>removeTest(t, "done"), 220); } }
  else if(row.classList.contains("planned") && !e.target.closest("button")) openPlanEditor(row.dataset.uid);
});
// a new date picked for a test or project (calendar icon, or "New date")
$("calCard").addEventListener("change", e=>{
  const inp = e.target.closest(".date-btn input"); if(!inp || !inp.value) return;
  const row = inp.closest(".prep-row"); if(!row) return;
  if(row.dataset.pid){ const p = state.projects.find(x=>x.id===row.dataset.pid); if(p) moveProject(p, inp.value); return; }
  const t = findTest(row.dataset.uid); if(t) moveTest(t, inp.value);
});

// ===== Delete straight from the calendar (day peek, chips, the list under it, the task pop-up) =====
// A Lock In task just goes. A calendar thing goes off Google Calendar too (same path as Done). A test uses Delete test. All have Undo.
async function deleteCalTask(id){
  const i = state.tasks.findIndex(x=>x.id===id); if(i<0) return; const t = state.tasks[i];
  state.tasks = state.tasks.filter(x=>x!==t);
  if(/^[rfm]\|/.test(t.recoUid||"")){ state.recoHidden[t.recoUid+"|"+logical().dk] = true; await save("recoHidden"); }
  await save("tasks"); renderAll();
  toast("Deleted", esc(t.text), async ()=>{ if(!state.tasks.includes(t)) state.tasks.splice(Math.min(i, state.tasks.length), 0, t); await save("tasks"); renderAll(); });
}
async function deleteCalItem(key){
  const it = upcomingItems(true).find(x=>x.key===key); if(!it) return;
  const test = isTestTitle(it.title) && findTest(key); if(test){ await removeTest(test, "del"); return; }
  const back = await markItemDone(it, true);
  if(cleanOrphanPrep()) await save("tasks");
  renderAll();
  toast("Deleted", esc(it.title), async ()=>{ await markItemDone(it, false); await calRestore(back); renderAll(); });
}
const delBtn = (cls, what)=> `<span role="button" tabindex="-1" class="cal-del ${cls}" title="Delete ${esc(what)}" aria-label="Delete ${esc(what)}">${ic("trash")}</span>`;
// the little trash on a chip (week/day/month) or a row in the list under the calendar
document.addEventListener("click", async e=>{
  const b = e.target.closest && e.target.closest("#calGrid .cal-del, #calDay .cal-del"); if(!b) return;
  e.preventDefault(); e.stopImmediatePropagation();
  const host = b.closest("[data-tid], [data-key]"); if(!host) return;
  if(host.dataset.tid) await deleteCalTask(host.dataset.tid); else await deleteCalItem(host.dataset.key);
}, true);

// ===== Click a day to peek: what's on it, plus a quick add for that exact day =====
let peekClosed = {d:null, at:0};
function openDayPeek(k){
  const cell = document.querySelector(`#calGrid .cal-cell[data-d="${k}"]`); if(!cell) return;
  closeTaskPop(true);
  const [y,m,d] = k.split("-").map(Number), dt = new Date(y,m-1,d);
  const its = calItemsByDay()[k] || [], study = state.tasks.filter(t=>t.date===k && !t.done).sort((a,b)=>(a.from??9e9)-(b.from??9e9));
  const rel = relDay(dt);
  const pop = document.createElement("div"); pop.className = "task-pop day-peek"; pop.id = "taskPop"; pop.dataset.day = k;
  pop.innerHTML = `
    <div class="dp-head"><div><div class="dp-day">${dt.toLocaleDateString(undefined,{weekday:"long"})}</div><div class="dp-date">${dt.toLocaleDateString(undefined,{month:"long", day:"numeric"})}</div></div><span class="dp-rel">${rel}</span></div>
    <ul class="dp-list">${
      its.map(it=>`<li class="dp-it ${isTestTitle(it.title)?"test":""}" data-key="${esc(it.key)}"><span class="dp-dot"></span><span class="dp-t">${esc(it.title)}</span>${it.date && !it.allDay ? `<span class="dp-m">${it.date.toLocaleTimeString([], {hour:"numeric",minute:"2-digit"})}</span>` : isTestTitle(it.title) ? `<span class="dp-m">Test</span>` : ""}${delBtn("dp-del", it.title)}</li>`).join("")
      + study.map(t=>`<li class="dp-it study ${t.done?"done":""}" data-tid="${esc(t.id)}"><span class="dp-dot"></span><span class="dp-t">${esc(t.text)}</span><span class="dp-m">${t.from!=null ? fmt(t.from) : "Task"}</span>${delBtn("dp-del", t.text)}</li>`).join("")
      || `<li class="dp-empty">Nothing on this day yet.</li>`}</ul>
    <form class="dp-add"><span class="dp-plus">+</span><input placeholder="Add something due ${rel==="today"?"today":rel==="tomorrow"?"tomorrow":"this day"}…" autocomplete="off"><button type="button" class="dp-more" title="Add a time and description">More</button></form>`;
  document.body.appendChild(pop);
  cell.classList.add("tp-from"); pop._anchor = cell;
  placeTaskPop(pop);
  requestAnimationFrame(()=>pop.classList.add("open"));
  pop.addEventListener("click", async ev=>{
    const del = ev.target.closest(".dp-del");
    if(del){ const row = del.closest(".dp-it"); row.classList.add("leaving");
      if(row.dataset.tid) await deleteCalTask(row.dataset.tid); else await deleteCalItem(row.dataset.key);
      closeTaskPop(true); openDayPeek(k); return; }
    const li = ev.target.closest(".dp-it[data-key]");
    if(li){ const chip = document.querySelector(`#calGrid .cal-chip[data-key="${CSS.escape(li.dataset.key)}"]`); openTaskPop(li.dataset.key, chip || cell); }
    if(ev.target.closest(".dp-more")) openMakePop(cell, k);
  });
  pop.querySelector(".dp-add").addEventListener("submit", async ev=>{
    ev.preventDefault(); const v = pop.querySelector(".dp-add input").value.trim(); if(!v) return;
    closeTaskPop(true); await addDueItem(v, k, null, "");
  });
}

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
  const src = it.src==="cal" ? "To-do calendar" : it.src==="gt" ? (it.list && it.list!=="My Tasks" ? it.list : "Google Tasks") : it.src==="canvas" ? "Canvas" : "Added in Lock In";
  const desc = (it.src==="gt" ? (it.gt && it.gt.notes) : it.desc || "") || "";
  const when = it.date
    ? `${it.date.toLocaleDateString(undefined,{weekday:"long", month:"short", day:"numeric"})}${!it.allDay ? " · " + it.date.toLocaleTimeString([], {hour:"numeric", minute:"2-digit"}) : ""}`
    : "No due date";
  const rel = it.date ? relDay(it.date) : "";
  const soon = it.date && /today|tomorrow|ago/.test(rel);
  pop.innerHTML = `
    <div class="tp-tags">${test ? `<span class="tp-tag test">Test</span>` : ""}${subj && subj!=="Other" ? `<span class="tp-tag">${esc(subj)}</span>` : it.cls ? `<span class="tp-tag">${esc(it.cls)}</span>` : ""}<span class="tp-tag soft">${esc(src)}</span></div>
    <div class="tp-title">${esc(it.title)}</div>
    <div class="tp-due ${soon ? "soon" : ""}"><span class="tp-ic">${ic("cal")}</span><span>${esc(when)}${rel ? ` <b>${rel}</b>` : ""}</span></div>
    ${it.src==="local"
      ? `<textarea class="tp-edit" rows="3" placeholder="Add a description…">${esc(desc)}</textarea>`
      : it.src==="canvas"
      ? `<div class="tp-desc ${desc ? "" : "none"}">${desc ? esc(desc.trim()).replace(/\n/g,"<br>") : "No notes from your teacher."}</div>${/^https:\/\//.test(it.canvas.url||"") ? `<a class="tp-link" href="${esc(it.canvas.url)}" target="_blank" rel="noopener">Open in Canvas ↗</a>` : ""}`
      : `<div class="tp-desc ${desc ? "" : "none"}">${desc ? esc(desc.trim()).replace(/\n/g,"<br>") : "No description. Add one in Google Calendar and it shows up here."}</div>`}
    <div class="tp-actions"><button class="ghost mini sh-danger tp-del">Delete</button><span style="flex:1"></span><button class="ghost mini tp-close">Close</button><button class="primary mini tp-done">✓ Done</button></div>`;
  document.body.appendChild(pop);
  anchor.classList.add("tp-from");
  pop._anchor = anchor;
  placeTaskPop(pop);
  requestAnimationFrame(()=>pop.classList.add("open"));
  pop.querySelector(".tp-close").onclick = ()=>closeTaskPop();
  const ed = pop.querySelector(".tp-edit");
  if(ed){ let tm; ed.addEventListener("input", ()=>{ clearTimeout(tm); tm = setTimeout(async ()=>{ it.local.desc = ed.value; await save("dueItems"); }, 300); }); }
  pop.querySelector(".tp-del").onclick = async ()=>{ closeTaskPop(); await deleteCalItem(it.key); };
  pop.querySelector(".tp-done").onclick = async ()=>{
    closeTaskPop(); await markItemDone(it, true);
    if(cleanOrphanPrep()) await save("tasks");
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
  if(pop.dataset.day) peekClosed = {d:pop.dataset.day, at:Date.now()};
  popKey = null; pop.id = "";
  if(pop._anchor) pop._anchor.classList.remove("tp-from");
  if(now){ pop.remove(); return; }
  pop.classList.remove("open"); pop.classList.add("closing");
  setTimeout(()=>pop.remove(), 220);
}
document.addEventListener("mousedown", e=>{ if($("taskPop") && !e.target.closest(".task-pop, .cal-chip[data-key], #calDay li[data-key], #makeTaskBtn, .addhere, .tmore, #schedule li.routine")) closeTaskPop(); }, true);
document.addEventListener("keydown", e=>{ if(e.key==="Escape" && $("taskPop")){ e.stopPropagation(); closeTaskPop(); } }, true);
// scrolling moves it along with the task; it closes once the task scrolls out of view
window.addEventListener("scroll", ()=>{ const p = $("taskPop"); if(p && p._anchor && !placeTaskPop(p)) closeTaskPop(); }, {passive:true});
window.addEventListener("resize", ()=>{ const p = $("taskPop"); if(p && p._anchor) placeTaskPop(p); });

// ===== Checking things off → Google Calendar =====
// When you finish something that's on your To-do calendar (check off its task, Test done, Project done), its event
// is deleted from Google Calendar, along with any copies of it (same name, same day), so the calendar only shows
// what's still left. Unchecking it (or Undo) puts it back. If Google is blocked (school Wi-Fi), the change waits in
// a queue and goes through on the next sync. Repeating events are never deleted (that would take the whole series).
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
      || items.find(x=>norm(x.title)===norm(t.text) && (!t.date || !x.date || Math.abs(daysBetween(t.date, ymd(x.date))) <= 7)) || null;
}
const cache0 = ()=> (!gtMode() && state.todoUrl && state.todoCache) || [];
// the To-do calendar events for this item: its own, plus copies of it (same name, same day). Never a repeating one.
function calCopies(it){
  const ids = new Set(), own = calRefOf(it); if(own) ids.add(own);
  const cache = cache0();
  if(it.date && it.title){
    const k = norm(cleanTitle(it.title)), dk = ymd(new Date(it.date));
    for(const e of cache) if(norm(cleanTitle(e.title))===k && ymd(new Date(e.start))===dk) ids.add(e.uid);
  }
  const n = {}; for(const e of cache) n[e.uid] = (n[e.uid]||0) + 1;
  return [...ids].filter(id=>!(n[id] > 1));
}
// Done → a ✓ in front of its name on Google Calendar (never deleted). Gives back what it takes to undo that.
async function calRemove(it){
  if(!it || !state.tasksUrl) return null;
  const ids = calCopies(it); if(!ids.length) return null;
  const d = it.date ? new Date(it.date) : null;
  const hide = cache0().filter(e=>ids.includes(e.uid)).map(e=>"c|"+e.uid+"|"+e.start).filter(k=>k!==it.key && !state.todoDone[k]);
  for(const k of hide) state.todoDone[k] = true;                    // the copies go away here right now too
  if(hide.length) await save("todoDone");
  const back = {ids, hide, title:it.title, date:d ? ymd(d) : null, time:(d && !it.allDay) ? `${pad(d.getHours())}:${pad(d.getMinutes())}` : null,
                desc:it.desc||"", local:it.src==="local" ? it.local.id : null};
  state.doneQueue = (state.doneQueue||[]).filter(x=>!ids.includes(x.id)).concat(ids.map(id=>({id, done:true})));
  await save("doneQueue"); flushDone();
  return back;
}
// Undo: take the ✓ back off (or add a finished Google Task again).
async function calRestore(back){
  if(back && back.gt){                                              // a Google Task: add it back
    if(back.canvas){ state.canvasKeep = {...(state.canvasKeep||{}), [back.canvas]: true}; await save("canvasKeep"); }
    if(back.date && !back.canvas){ state.dueItems = [...(state.dueItems||[]), {id:Math.random().toString(36).slice(2), title:back.title, date:back.date, time:back.time, desc:back.desc}];
      await save("dueItems"); syncDueItems().catch(()=>{}); }
    return;
  }
  if(!back || !back.ids) return;
  for(const k of back.hide||[]) delete state.todoDone[k]; await save("todoDone");
  state.doneQueue = (state.doneQueue||[]).filter(x=>!back.ids.includes(x.id)).concat(back.ids.map(id=>({id, done:false})));
  await save("doneQueue"); flushDone();                             // take the ✓ back off
}
async function markItemDone(it, done){
  if(it.src==="local"){ it.local.done = done; await save("dueItems"); }
  else if(done) { state.todoDone[it.key] = true; await save("todoDone"); }
  else { delete state.todoDone[it.key]; await save("todoDone"); }
  const gt = it.src==="gt" ? it.gt : (it.src==="canvas" && gtMode() && it.canvas && it.canvas.task) ? it.canvas.task
           : (it.src==="local" && it.local && it.local.taskId) ? {id:it.local.taskId, list:it.local.list} : null;
  if(gt){                                                          // Google Tasks: done here = checked off there (Undo adds it again)
    if(done){ gtDone(gt); return {gt, title:it.title, date:it.date ? ymd(new Date(it.date)) : null,
                                  time:(it.date && !it.allDay) ? `${pad(new Date(it.date).getHours())}:${pad(new Date(it.date).getMinutes())}` : null, desc:it.desc||"", canvas:it.src==="canvas" ? it.canvas.id : null}; }
    return null;
  }
  return done ? calRemove(it) : null;
}
async function syncTaskDone(t){
  if(t.gtId){                                                       // came from Google Tasks: check off here = checked off there
    if(t.done){ state.todoDone["g|"+t.gtId] = true; await save("todoDone"); gtDone({id:t.gtId, list:t.gtList}); }
    else {
      delete state.todoDone["g|"+t.gtId]; await save("todoDone");
      try{ const r = await gtasksCall({action:"addTask", title:t.text, due:t.date, notes:t.desc||""});
        if(r && r.ok && r.id){ t.gtId = r.id; t.gtList = r.list; t.gtSync = {title:t.text, due:t.date, notes:t.desc||""}; await save("tasks"); } }catch(e){}
    }
    return;
  }
  if(t.done){
    const it = linkedItem(t); if(!it) return;
    t.calLink = {key:it.key, id:calRefOf(it), local:it.src==="local" ? it.local.id : null};
    t.calLink.back = await markItemDone(it, true);
  } else if(t.calLink){                                             // unchecked: undo it everywhere
    const L = t.calLink; t.calLink = null;
    if(L.local){ const d = (state.dueItems||[]).find(x=>x.id===L.local); if(d){ d.done = false; await save("dueItems"); } }
    else { delete state.todoDone[L.key]; await save("todoDone"); }
    if(L.back) await calRestore(L.back);
    else if(L.id) queueDone(L.id, false);                            // checked off in an older version: just take the ✓ off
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
    try{ r = await gtasksCall({action: q.del ? "deleteEvent" : q.done ? "doneEvent" : "undoneEvent", id:q.id, cal:todoCalendarId()||null}); }
    catch(e){ return; }                                             // offline or blocked: try again next sync
    if(!(state.doneQueue||[]).some(x=>x.id===q.id && !!x.del===!!q.del && x.done===q.done)) continue;   // undone while it was on its way
    q.tries = (q.tries||0) + 1;
    // sent, or the event is gone, or the script is too old to know this action, or it keeps failing → stop retrying it
    if(r && (r.ok || /not found|repeat/i.test(r.error||"") || Array.isArray(r.tasks) || q.tries >= 5)){
      state.doneQueue = (state.doneQueue||[]).filter(x=>!(x.id===q.id && !!x.del===!!q.del && x.done===q.done));
      await save("doneQueue");
      if(q.del && r && r.ok){ state.calDeleted = {...(state.calDeleted||{}), [q.id]: Date.now()}; await save("calDeleted"); }   // (until the calendar reloads)
      if(Array.isArray(r.tasks) && !oldScriptWarned){ oldScriptWarned = true;
        toast("Update your Google script", "To clear finished things off Google Calendar: Settings → Sync → Google sync → Copy script → paste it at script.google.com → Deploy → Manage deployments → ✎ → New version → Deploy."); }
    }
  }
}
// things you already checked off before this existed: catch them up once
async function catchUpDone(){
  if(state.doneCatchUp || !state.tasksUrl) return;
  for(const t of state.tasks) if(t.done && !t.calLink) await syncTaskDone(t);
  state.doneCatchUp = true; await save("doneCatchUp"); await save("tasks");
}

// a Google Task you finish here gets checked off in Google Tasks (it is never deleted)
const gtGoing = new Set();
async function gtDone(gt){
  if(!gt || !gt.id || gtGoing.has(gt.id)) return; gtGoing.add(gt.id);
  state.gtDoneIds = [...new Set([...(state.gtDoneIds||[]), gt.id])];
  try{
    const r = await gtasksCall({action:"complete", list:gt.list, id:gt.id});
    if(r && r.ok){ state.gtasks = (state.gtasks||[]).filter(x=>x!==gt && x.id!==gt.id); await save("gtasks"); }
  }catch(e){}
  gtGoing.delete(gt.id);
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
  const asked = Date.now();
  try{
    const r = await gtasksCall({action:"list"});
    if(!Array.isArray(r.tasks)) throw new Error(r.error || "unexpected reply");
    state.gtasks = r.tasks; state.gtasksAt = Date.now(); state.gtasksError = "";
    const v = +r.v || 0; if(v!==state.scriptV){ state.scriptV = v; await save("scriptV"); }
    if(!v && state.gtNagDay!==logical().dk){ state.gtNagDay = logical().dk; await save("gtNagDay");
      toast("Update your Google script", "To switch from the To-do calendar to Google Tasks: Settings → Sync → Google sync → Copy script → paste it at script.google.com → Deploy → Manage deployments → ✎ → New version → Deploy.", null, null, 15000); }
    if(Array.isArray(r.done)){ state.gtDoneIds = [...new Set([...r.done.map(x=>x.id), ...(state.gtDoneIds||[]).filter(id=>gtGoing.has(id))])]; await save("gtDoneIds"); }
    await save("gtasks"); await save("gtasksAt");
    if(gtMode()){
      // a day you moved something to in Lock In stays until Google has it; after that Google's date wins (so moving it there works too)
      const pend = new Set((state.moveQueue||[]).filter(q=>q.kind==="task").map(q=>q.id));
      let mv = false;
      for(const k of Object.keys(state.calMoves||{})) if(/^g\|/.test(k)){ const id = k.slice(2);
        if(!pend.has(id) && !((state.gtMovedAt||{})[id] > asked - 2000)){ delete state.calMoves[k]; mv = true; } }
      if(mv) await save("calMoves");
      if(!state.todoMoved) await moveTodoToTasks();
      await linkGtTasks();
    }
  }catch(e){ state.gtasksError = e.message; }
  await save("gtasksError");
  renderAll();
}
// "No school" / "No classes" days (Canvas puts them on its calendar) aren't assignments, so Lock In skips them.
const NO_SCHOOL_RX = /^\W*(no school|no classes|school closed|student holiday)\b/i;
function isNoSchool(title){
  const t = cleanTitle(title);
  return NO_SCHOOL_RX.test(t) && t.length <= 60 && !/\b(hw|homework|essay|test|quiz|exam|due|assignment|project|worksheet|lab|study|read|turn in|submit)\b/i.test(t);
}
// Once, when your script is new enough: whatever's still on the old To-do calendar is copied into Google Tasks, and
// what you added in Lock In gets sent to Google Tasks (it matches ones that are already there, so no copies).
async function moveTodoToTasks(){
  const cal = todoCalendarId();
  let r; try{ r = cal ? await gtasksCall({action:"todoToTasks", cal}) : {ok:true, moved:0}; }catch(e){ return; }
  if(!r || !r.ok) return;
  state.todoMoved = true; await save("todoMoved");
  const today = logical().dk;
  for(const d of (state.dueItems||[])) if(!d.done && !d.taskId && d.date >= addDays(today, -3)){ d.synced = false; d.eventId = null; d.existed = false; }
  await save("dueItems");
  state.todoCache = null; await save("todoCache");
  toast("Lock In uses Google Tasks now", `${r.moved ? `${r.moved} thing${r.moved===1?"":"s"} moved over from your To-do calendar. ` : ""}What you add shows up in Google Calendar under <b>Tasks</b>. You can delete the To-do calendar.`, null, null, 12000);
  setTimeout(()=>{ syncDueItems().then(()=>syncTasks(true)).catch(()=>{}); }, 500);
}
// Google Tasks due today → Today's tasks (and onto today's schedule). Then the two stay matched up:
// rename, move, add notes, check off or delete it in Google Tasks and Lock In follows; check it off, rename or move it here and Google Tasks follows.
async function linkGtTasks(){
  if(!gtMode() || !Array.isArray(state.gtasks)) return;
  const {dk} = logical(), byId = new Map(state.gtasks.map(g=>[g.id, g])), doneIds = new Set(state.gtDoneIds||[]);
  const canvasOf = new Map((state.canvasItems||[]).filter(c=>c.task).map(c=>[c.task.id, c]));
  let changed = false, added = [];
  const due = (g)=> g.due ? String(g.due).slice(0,10) : "";
  // 1) tasks that are already linked
  for(let i = state.tasks.length - 1; i >= 0; i--){
    const t = state.tasks[i]; if(!t.gtId || t.done) continue;
    const g = byId.get(t.gtId), was = t.gtSync || {};
    if(!g){
      if(gtGoing.has(t.gtId)) continue;
      if(doneIds.has(t.gtId)){ t.done = true; t.doneOn = dk; t.doneAt = logical().mins; if(t.recoUid) await finishSuggestion(t.recoUid).catch(()=>{}); }   // checked off in Google Tasks
      else state.tasks.splice(i, 1);                                    // deleted in Google Tasks
      changed = true; continue;
    }
    const now = {title:cleanTitle(g.title), due:due(g), notes:gtBody(g.notes)}, tm = gtTime(g.notes);
    if(now.title!==was.title){ t.text = now.title; changed = true; }
    else if(t.text!==was.title){ queueMove({kind:"edit", id:g.id, list:g.list, title:t.text}); now.title = t.text; }
    if(now.due!==was.due){ if(now.due && now.due!==t.date){ t.date = now.due; t.from = t.to = null; delete t.auto; delete t.timeSet; } changed = true; }
    else if(t.date && t.date!==was.due && !(t.carriedFrom && t.date===dk)){ queueMove({kind:"task", id:g.id, list:g.list, date:t.date}); now.due = t.date; }
    if(now.notes!==was.notes){ if(now.notes) t.desc = now.notes; else delete t.desc; changed = true; }
    const tmK = tm ? tm.h*60+tm.m : null;
    if(tmK!==(was.tm??null)){ if(tmK!=null && t.date===dk){ const len = (t.to!=null && t.from!=null) ? t.to - t.from : guessLen(t); t.from = tmK; t.to = tmK + len; t.timeSet = true; delete t.auto; } changed = true; }
    now.tm = tmK; t.gtSync = now;
  }
  // 2) new ones due today
  if(state.gtToday !== false){
    const linked = new Set(state.tasks.filter(t=>t.gtId).map(t=>t.gtId));
    for(const g of state.gtasks){
      if(due(g)!==dk || linked.has(g.id) || (state.gtSeen||{})[g.id] || state.todoDone["g|"+g.id]) continue;
      const c = canvasOf.get(g.id);
      if(c && (canvasSkipped(c.cls) || state.todoDone["k|"+c.id])) continue;
      const title = cleanTitle(g.title); if(!title || isTestTitle(title)) continue;   // tests get study sessions instead
      state.gtSeen = {...(state.gtSeen||{}), [g.id]: dk};
      const mine = state.tasks.find(t=>t.date===dk && !t.gtId && norm(t.text)===norm(title));
      const tm = gtTime(g.notes), body = gtBody(g.notes);
      const sync = {title, due:dk, notes:body, tm:tm ? tm.h*60+tm.m : null};
      if(mine){ mine.gtId = g.id; mine.gtList = g.list; mine.gtSync = sync; changed = true; continue; }   // you already have it: just link them
      const t = {id:Math.random().toString(36).slice(2), text:title, subject:detectSubject(title), date:dk, done:false, from:null, to:null,
                 gtId:g.id, gtList:g.list, gtSync:sync, recoUid:c ? "k|"+c.id : "g|"+g.id, ...(body ? {desc:body} : {})};
      t.est = guessLen(t);
      if(tm){ t.from = sync.tm; t.to = sync.tm + t.est; t.timeSet = true; }
      state.tasks.push(t); added.push(t); changed = true;
    }
    const keep = addDays(dk, -7), gs = state.gtSeen||{};                 // forget old ones
    for(const k of Object.keys(gs)) if(gs[k] < keep){ delete gs[k]; }
    await save("gtSeen");
  }
  if(changed){ await save("tasks"); renderAll(); }
  if(added.length) toast(added.length===1 ? `From Google Tasks: ${esc(added[0].text)}` : `${added.length} tasks from Google Tasks`,
    added.length===1 ? (added[0].from!=null ? `On today's schedule at ${fmt(added[0].from)}.` : "Added to today.") : "Added to today's tasks and schedule.");
}

// To-do calendar (iCal) → Coming up
async function syncTodo(force){
  if(!state.todoUrl || gtMode()) return;                            // Google Tasks took over from the To-do calendar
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
    if(Object.keys(state.calDeleted||{}).length){ const live = new Set(state.todoCache.map(e=>e.uid)), cd = {};
      for(const [u, at] of Object.entries(state.calDeleted)) if(live.has(u) && Date.now()-at < 864e5) cd[u] = at;   // still in the feed (Google can lag a bit)
      state.calDeleted = cd; await save("calDeleted"); }
    try{ if(cleanOrphanPrep()) await save("tasks"); }catch(e){}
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
function toast(title, sub, undo, label, ms){
  const t = $("toast");
  t.innerHTML = `<div><div class="tt">${esc(title)}</div><div class="ts">${sub}</div></div>` + (undo ? `<button class="ghost" id="toastUndo">${esc(label || "Undo")}</button>` : "");
  t.classList.add("show");
  if(undo) $("toastUndo").onclick = ()=>{ undo(); t.classList.remove("show"); };
  clearTimeout(toastTimer); toastTimer = setTimeout(()=>t.classList.remove("show"), ms || (label ? 15000 : 4500));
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
      if(gtMode()){                                                   // → Google Tasks (shows in Google Calendar's "Tasks")
        const g = (state.gtasks||[]).find(x=>norm(cleanTitle(x.title))===norm(t.title) && x.due && x.due.slice(0,10)===t.date);
        if(g){ t.synced = true; t.taskId = g.id; t.list = g.list; t.existed = true; t.syncedAt = Date.now(); sent++; continue; }
        try{
          const r = await gtasksCall({action:"addTask", title:t.title, due:t.date, notes:gtNotes(t.time, t.desc)});
          if(r && r.ok && r.id){ t.synced = true; t.taskId = r.id; t.list = r.list; t.syncedAt = Date.now(); if(r.existed) t.existed = true; sent++; }
          else if(r && Array.isArray(r.tasks)){ state.scriptV = 0; await save("scriptV"); break; }   // the old script is back: use the calendar again
          else { failed++; t.syncError = (r && r.error) || "not saved"; }
        }catch(e){ failed++; t.syncError = e.message; break; }
        continue;
      }
      const have = cache0().find(e=>norm(cleanTitle(e.title))===norm(t.title) && ymd(new Date(e.start))===t.date && !/^\s*✓/.test(e.title) && !(state.calDeleted||{})[e.uid]);
      if(have){ t.synced = true; t.eventId = have.uid; t.existed = true; sent++; continue; }   // Google Calendar already has it: don't make a copy
      try{
        const r = await gtasksCall({action:"addEvent", title:t.title, date:t.date, time:t.time||null, desc:t.desc||"", cal:todoCalendarId()||null});
        if(r && r.ok){ t.synced = true; t.eventId = r.id; if(r.existed) t.existed = true; sent++; }
        else { failed++; t.syncError = (r && r.error) || "not saved"; }
      }catch(e){ failed++; t.syncError = e.message; break; }            // network blocked — try again later
    }
    if(sent || failed) await save("dueItems");
    if(sent) setTimeout(()=> gtMode() ? syncTasks(true) : syncTodo(true), gtMode() ? 3000 : 15000);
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
    if(item.synced && item.taskId && !item.existed) gtasksCall({action:"removeTask", id:item.taskId, list:item.list}).catch(()=>{});
    else if(item.synced && item.eventId && !item.existed) gtasksCall({action:"deleteEvent", id:item.eventId, cal:todoCalendarId()||null}).catch(()=>{});
  };
  if(!state.tasksUrl){
    toast(`Added “${title}”`, dueLabel(date, time) + `<br>Saved in Lock In · set up Google sync in Settings to send it to Google Calendar`, undo);
    return;
  }
  const where = gtMode() ? "Google Tasks" : "Google Calendar";
  toast(`Added “${title}”`, dueLabel(date, time) + `<br>Adding to ${where}…`, undo);
  const r = await syncDueItems(); renderAll();
  const line = item.synced ? `<br>Added to ${where} ✓` : `<br>Saved here · will add to ${where} when it can reach Google`;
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
  const wt = new Map(balanceOn() ? todayPlan().wait.map(x=>[x.t.id, x.to]) : []), tk = tomorrowInfo().k;
  $("checkList").innerHTML = open.map(t=>{ const w = wt.get(t.id), best = w && w!==tk;
    return `<li data-id="${t.id}">
      <label class="row-c"><input type="checkbox" class="cd"><span>${esc(t.text)}</span></label>
      <select class="cw">${best ? `<option value="${w}">Move to ${esc(shortDay(w).split(",")[0])} (can wait)</option>` : ""}<option value="tomorrow">Move to tomorrow</option><option value="drop">Drop it</option></select></li>`; }).join("");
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
    if(li.querySelector(".cd").checked){ t.done = true; t.doneOn = dk; noteTime(t); }
    else if(li.querySelector(".cw").value==="drop") state.tasks = state.tasks.filter(x=>x!==t);
    else { const v = li.querySelector(".cw").value; t.date = /^\d{4}-/.test(v) ? v : tk; t.slips = (t.slips||0) + 1; if(t.date!==dk && !t.timeSet && !t.fixedTime){ t.from = t.to = null; } moved++; }
  });
  await save("tasks"); renderAll();
  $("checkin").classList.add("hidden");
  logSleep(moved ? `Moved ${moved} to another day.` : "");
};
async function logSleep(extra){
  const now = Date.now();
  const last = state.sleepLog[state.sleepLog.length-1];
  if(last && now-last < 30*60e3) state.sleepLog[state.sleepLog.length-1] = now; else state.sleepLog.push(now);
  await save("sleepLog");
  openSleep(`Logged ${fmt(logical(now).mins)}. ${extra ? extra+" " : ""}Good night.`);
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
  const t = lockTaskNow(); $("lockTask").textContent = t ? "→ "+t.text : "Pick ONE thing and do only that.";
  if(timer.pick && timer.used && t) $("lockTitle").textContent = t.subject && t.subject!=="Other" ? t.subject : "Focus session";
  applyDim();
  $("lockOverlay").classList.remove("hidden");
  syncFocusSlider();
  if(!timer.running && !timer.used) resetTimer(bedCap(state.focusMin || 25));   // opens paused — press ▶ to start (after a finished session it shows "Break"). Near bedtime it's shorter.
  lockBedNote();
  setPlayLabel(); tickTimer();
}
// Minimize: hide the big timer and go work — the session keeps running
// a small line under the task when the session runs past your bedtime goal
function lockBedNote(){
  const el = $("lockBed"); if(!el) return;
  const m = state.focusMin || 25, now = logical().mins;
  el.textContent = balanceOn() && !timer.running && now + m > studyEnd() && now < bedMin() + 240 ? `Heads up: this runs past your ${fmt(studyEnd())} goal (bed at ${fmt(bedMin())}). Fine if it has to get done.` : "";
}
function closeLock(){
  artLeave(true);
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
  timer = {remaining:min*60e3, end:Date.now()+min*60e3, running:true, used:true, segStart:Date.now(), subject:focusSubject(), task:(lockTaskNow()||{}).id || null, pick:!!timer.pick};
  saveSession(); setPlayLabel(); document.title = "New Tab";
}
function resetTimer(min){ timer = {...timer, remaining:min*60e3, end:0, running:false, used:false, segStart:0, tryRem:0, pick:false}; saveSession(); setPlayLabel(); tickTimer(); }
function setPlayLabel(){
  const b = $("lockPause");
  const lbl = timer.running ? ic("pause")+" Pause" : timer.used && timer.remaining>0 ? ic("play")+" Resume" : ic("play")+" Start";
  if(b.innerHTML !== lbl) b.innerHTML = lbl;
  b.className = timer.running ? "ghost" : "primary";
}
// ===== Focus stats: minutes the timer actually ran =====
function focusSubject(){
  const {cur} = currentBlock(), t = lockTaskNow();
  if(timer.pick && t && t.id===timer.task) return t.subject || "Other";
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
  const now = logical().mins; r.seg = (r.seg||[]).concat([[now - mins, now]]).slice(-60);   // when it ran (check-ins use it)
  if(timer.task){ state.timeSpent[timer.task] = (state.timeSpent[timer.task]||0) + mins; save("timeSpent"); }   // how long this task has really taken
  save("focusLog"); renderFocus();
}
const liveFocusMins = ()=> timer.running && timer.segStart ? Math.max(0, (Math.min(Date.now(), timer.end) - timer.segStart)/60e3) : 0;
// ===== BlockSite on while a session runs (the background script does the switching) =====
const sendBg = (msg)=> new Promise(res=>{ try{ chrome.runtime.sendMessage(msg, r=>{ void chrome.runtime.lastError; res(r||{}); }); }catch(e){ res({}); } });
const timeLeft = ()=> timer.running ? Math.max(0, timer.end-Date.now()) : timer.remaining;
const fmtClock = (ms)=>{ const s = Math.ceil(ms/1000), hh = Math.floor(s/3600), mm = Math.floor(s/60)%60, ss = s%60; return hh ? `${hh}:${pad(mm)}:${pad(ss)}` : `${pad(mm)}:${pad(ss)}`; };
function tickTimer(){
  renderSessPill(); renderOrbitBar();
  if($("lockOverlay").classList.contains("hidden")) return;
  const ms = shownLeft(); lockExtras();
  if(timer.used && ms===0){ $("lockTimer").innerHTML = ic("cup")+" Break"; document.title = "Break time"; }
  else $("lockTimer").textContent = fmtClock(ms);
  setPlayLabel();
  if(artOn){ if((timer.used && ms===0) || (!timer.running && !artManual)) artLeave(); else $("artTime").textContent = fmtClock(ms); }
}
// ===== Fade into space (Settings → Focus): pressing Start fades the timer away over 2 s into the black hole or
// neutron star, full screen. The card from under Notes is borrowed for it (orbit.js only loads when it's needed)
// and put back when you return. Esc, Back to timer, pausing, or the session ending brings the clock back.
let artOn = false, artSpot = null, artBackT = 0, artManual = false;
function artEnter(manual){                                         // manual = the Space button on the Lock in screen (works even with the setting off, or paused)
  if(artOn || (!manual && state.lockArt===false) || !$("orbitCard")) return;
  artOn = true; artManual = !!manual; clearTimeout(artBackT);
  if(!document.fullscreenElement) document.documentElement.requestFullscreen?.().catch(()=>{});   // has to run right in the click
  $("artTime").textContent = fmtClock(shownLeft());
  loadExtras().then(()=>{
    if(!artOn) return;
    const card = $("orbitCard"), pick = state.lockArtPick || "same";
    if(card.parentElement!==$("lockArt")){ artSpot = document.createComment("orbit"); card.before(artSpot); card.classList.add("in-lock"); $("lockArt").prepend(card); }
    // a set pick (or the card being off) shows the black hole / neutron star even if you normally see something else there
    const want = pick!=="same" ? pick : state.hole==="off" ? (state.space==="neutron" ? "neutron" : "blackhole") : "";
    if(want && typeof OrbitScene!=="undefined"){
      if(typeof SceneCustom!=="undefined") SceneCustom.show(false);
      try{ localStorage.setItem("lockin-hole-white", want==="neutron" ? "1" : ""); }catch(e){}   // orbit.js reads this if it only starts now
      OrbitScene.setWhite(want==="neutron");
    }
    requestAnimationFrame(()=>requestAnimationFrame(()=>{ if(artOn) $("lockOverlay").classList.add("art-on"); }));
  });
}
function artLeave(now){
  if(!artOn && !now) return;
  artOn = false; artManual = false; clearTimeout(artBackT);
  $("lockOverlay").classList.remove("art-on");
  if(now) artPutBack(); else artBackT = setTimeout(artPutBack, 1000);   // after the 1 s fade back
}
function artPutBack(){
  if(artOn) return;
  const card = $("orbitCard");
  if(artSpot){ artSpot.replaceWith(card); artSpot = null; }
  card.classList.remove("in-lock");
  applyHoleTheme();                                               // back to its own look under Notes
}
$("artBack").onclick = ()=> artLeave();
$("lockSpace").onclick = ()=> artEnter(true);
// the black hole's own full screen (button on the card under Notes) gets the same bar: time left + Back to timer,
// or "Lock in" when no session is going
function renderOrbitBar(){
  const card = $("orbitCard"); if(!card || !card.classList.contains("is-full")) return;
  const going = timer.used, ms = shownLeft();
  $("orbitTime").hidden = !going;
  if(going) $("orbitTime").textContent = ms===0 ? "Break" : fmtClock(ms);
  const lbl = going ? "Back to timer" : "Lock in";
  if($("orbitBack").dataset.l!==lbl){ $("orbitBack").dataset.l = lbl; $("orbitBack").innerHTML = (going ? BACK_IC : ic("lock")) + " " + lbl; }
}
const BACK_IC = `<svg class="ic" viewBox="0 0 24 24" aria-hidden="true"><path d="M9 4v5H4M15 4v5h5M9 20v-5H4M15 20v-5h5"/></svg>`;
$("orbitBack").addEventListener("click", e=>{
  e.stopPropagation();
  const go = ()=>{ openLock(); if(!document.fullscreenElement) document.documentElement.requestFullscreen?.().catch(()=>{}); };
  if(document.fullscreenElement) document.exitFullscreen().then(go, go); else go();
});
document.addEventListener("fullscreenchange", ()=>{ if(!document.fullscreenElement && artOn) artLeave(); });   // Esc
document.addEventListener("keydown", e=>{ if(e.key==="Escape" && artOn){ e.stopPropagation(); artLeave(); } }, true);   // Esc here only brings the timer back, it doesn't close Lock in
function applyArtSettings(){
  document.querySelectorAll("#artSeg [data-art]").forEach(b=>b.classList.toggle("on", (b.dataset.art==="on") === (state.lockArt!==false)));
  document.querySelectorAll("#artPickSeg [data-ap]").forEach(b=>b.classList.toggle("on", b.dataset.ap===(state.lockArtPick||"same")));
  $("artPickSeg").classList.toggle("dim", state.lockArt===false);
}
$("artSeg").addEventListener("click", async e=>{ const b = e.target.closest("[data-art]"); if(!b) return; state.lockArt = b.dataset.art==="on"; await save("lockArt"); applyArtSettings(); });
$("artPickSeg").addEventListener("click", async e=>{ const b = e.target.closest("[data-ap]"); if(!b) return; state.lockArtPick = b.dataset.ap; await save("lockArtPick"); applyArtSettings(); });
// Small "Locked in · 18:42" pill in the corner of Lock In while a session is going and the big timer is hidden
function renderSessPill(){
  const p = $("sessPill"), show = timer.used && $("lockOverlay").classList.contains("hidden");
  p.classList.toggle("hidden", !show);
  if(!show) return;
  const ms = shownLeft();
  p.innerHTML = ms===0 ? ic("cup")+" Session done · <b>take a break</b>" : `${timer.running ? ic("lock") : ic("pause")} ${timer.running ? "Locked in" : "Paused"} · <b>${fmtClock(ms)}</b>`;
}
wireEasy();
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
  else if(timer.remaining<=0){ startTimer(bedCap(state.focusMin || 25)); lockBedNote(); return artEnter(); }    // after a finished session: start a new one (shorter near bedtime)
  else { timer.end = Date.now()+timer.remaining; timer.running = true; timer.used = true; timer.segStart = Date.now(); timer.subject = focusSubject(); timer.task = (lockTaskNow()||{}).id || null; saveSession(); }
  setPlayLabel(); tickTimer();
  if(timer.running) artEnter();                                   // Start / Resume: fade into space (if it's on)
};
$("lockDone").onclick = async ()=>{
  const t = lockTaskNow(); if(t){ t.done=true; t.doneOn=logical().dk; t.doneAt=logical().mins; noteTime(t); await save("tasks"); renderAll(); }
  const n = lockTaskNow(); $("lockTask").textContent = n ? "→ "+n.text : "All tasks done.";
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
// ===== Tab icon color (Settings → Colors → Tab icon) =====
function applyFavicon(){
  let c = state.favColor || "accent";
  if(c==="accent") c = /^#[0-9a-f]{6}$/i.test(state.accent) ? state.accent : "#7c9cff";
  LockInFavicon(c);
  try{ localStorage.setItem("lockin-fav", c); }catch(e){}
  const seg = $("favSeg"); if(!seg) return;
  seg.querySelectorAll("[data-fav]").forEach(b=>b.classList.toggle("on", b.dataset.fav===(state.favColor||"accent")));
  $("favColor").value = c; $("favPrev").style.setProperty("--fc", c);
}
document.addEventListener("click", e=>{ const b = e.target.closest && e.target.closest("#favSeg [data-fav]"); if(!b) return; state.favColor = b.dataset.fav; save("favColor"); applyFavicon(); });
document.addEventListener("input", e=>{ if(e.target.id!=="favColor") return; state.favColor = e.target.value; save("favColor"); applyFavicon(); });
function applyAccent(){
  setTimeout(applyFavicon, 0);                                  // "Match accent" follows your accent color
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
  if(ch.lockedQueue && (ch.lockedQueue.newValue||[]).length){ processLocked(); return; }
  if(ch.session) sessionFromStorage(ch.session.newValue);
  if(Object.keys(ch).every(k=>k==="syncLease" || k==="captureQueue" || k==="session" || k==="lockedQueue" || k==="lockedTests" || k==="locked" || k==="lockedCourses" || k==="lockedClasses")) return;      // bookkeeping only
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
  if(ch.uiMode) applyMode();
  if(ch.hole || ch.holeTheme || ch.accent || ch.sceneTint || ch.nstar || ch.space) applyHoleTheme();
  if(ch.mistakes) await missSync();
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
const logoUrl = (host)=> "https://www.google.com/s2/favicons?sz=128&domain=" + encodeURIComponent(host);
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
const LOGO_KEY = "lockin-logos4";
function monoLogo(host){
  if(monoLogos.has(host)) return monoLogos.get(host);
  if(savedLogo(host)){ const p = Promise.resolve(logoStore[host]); monoLogos.set(host, p); return p; }
  const p = new Promise(res=>{
    const img = new Image(); img.crossOrigin = "anonymous";
    img.onload = ()=>{ try{ res(cutLogo(img)); }catch(e){ res(null); } };
    img.onerror = ()=>res(null);
    img.src = logoUrl(host);
  }).then(url=>{
    if(url) try{ const keys = Object.keys(logoStore); if(keys.length > 80) delete logoStore[keys[0]]; logoStore[host] = url; localStorage.setItem(LOGO_KEY, JSON.stringify(logoStore)); }catch(e){}
    return url;
  });
  monoLogos.set(host, p); return p;
}
// Turn a site's icon into one clean shape. Done at 64px so it stays sharp on high-res screens.
// Icons on a tile (Instagram, YouTube, X…) become the tile with the symbol cut out. The symbol is found by
// whether it's lighter or darker than the tile, so gradient tiles (like Instagram's) cut out cleanly too.
function cutLogo(img){
  const S = 64, c = document.createElement("canvas"); c.width = c.height = S;
  const x = c.getContext("2d"); x.imageSmoothingQuality = "high"; x.drawImage(img, 0, 0, S, S);
  const d = x.getImageData(0, 0, S, S), px = d.data, N = S*S;
  const sstep = (a, b, v)=>{ const t = Math.min(1, Math.max(0, (v-a)/(b-a))); return t*t*(3-2*t); };
  let solid = 0; for(let i=3; i<px.length; i+=4) if(px[i] > 200) solid++;
  const tiled = solid > N*.55;
  const out = new Float32Array(N);
  if(!tiled){
    for(let j=0; j<N; j++) out[j] = px[j*4+3]/255;                           // a plain logo: just its shape
  } else {
    // sample the tile just inside its edge (and inside rounded corners)
    const mins = [], maxs = [], ring = [];
    const inset = Math.round(S*.13);
    for(let k=inset; k<S-inset; k++) for(const [u,v] of [[k,inset],[k,S-1-inset],[inset,k],[S-1-inset,k]]){
      const i = (v*S+u)*4; if(px[i+3] < 200) continue;
      const r = px[i], g = px[i+1], b = px[i+2]; mins.push(Math.min(r,g,b)); maxs.push(Math.max(r,g,b)); ring.push([r,g,b]);
    }
    if(!ring.length) return null;
    mins.sort((a,b)=>a-b); maxs.sort((a,b)=>a-b);
    const ringLight = mins[Math.floor(mins.length*.95)], ringDark = maxs[Math.floor(maxs.length*.05)];
    // is the symbol lighter or darker than the tile?
    let light = 0, dark = 0;
    for(let j=0; j<N; j++){ const i = j*4; if(px[i+3] < 200) continue;
      const mn = Math.min(px[i],px[i+1],px[i+2]), mx = Math.max(px[i],px[i+1],px[i+2]);
      if(mn > ringLight + 40) light++; if(mx < ringDark - 40) dark++; }
    const avg = ring.reduce((a,c)=>[a[0]+c[0],a[1]+c[1],a[2]+c[2]],[0,0,0]).map(v=>v/ring.length);
    for(let j=0; j<N; j++){
      const i = j*4, a = px[i+3]/255, r = px[i], g = px[i+1], b = px[i+2];
      let sym;
      if(light >= dark && light > N*.02) sym = sstep(ringLight + 15, ringLight + (255-ringLight)*.7, Math.min(r,g,b));
      else if(dark > N*.02) sym = sstep(ringDark - 15, ringDark*.3, Math.max(r,g,b));
      else sym = sstep(.12, .35, Math.hypot(r-avg[0], g-avg[1], b-avg[2]) / 441);      // a colored symbol on a plain tile
      out[j] = a * (1 - sym);
    }
  }
  // sharpen the edges and drop faint specks
  let ink = 0;
  for(let j=0; j<N; j++){ const v = out[j] < .08 ? 0 : sstep(.1, .9, out[j]); px[j*4] = px[j*4+1] = px[j*4+2] = 255; px[j*4+3] = Math.round(v*255); ink += v; }
  if(ink < N*.03) return null;                                                // nothing left to show
  x.putImageData(d, 0, 0);
  const webp = c.toDataURL("image/webp", .9);                    // much smaller than PNG, same smooth edges
  return webp.startsWith("data:image/webp") ? webp : c.toDataURL("image/png");
}
// fill every logo spot for a site (the search bar and the list)
// A logo you've seen before shows up instantly (it's saved). A new one stays invisible until its clean version
// is ready, then fades in, so you never see a rough first draft swap to the final one.
const GLOBE = "data:image/svg+xml," + encodeURIComponent('<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 24 24" fill="none" stroke="#fff" stroke-width="1.8"><circle cx="12" cy="12" r="8.5"/><path d="M3.5 12h17M12 3.5c2.5 2.6 3.6 5.4 3.6 8.5s-1.1 5.9-3.6 8.5c-2.5-2.6-3.6-5.4-3.6-8.5s1.1-5.9 3.6-8.5z"/></svg>');
function savedLogo(host){
  if(!logoStore){ try{ localStorage.removeItem("lockin-logos"); localStorage.removeItem("lockin-logos3"); logoStore = JSON.parse(localStorage.getItem(LOGO_KEY)||"{}"); }catch(e){ logoStore = {}; } }
  return logoStore[host] || null;
}
function paintLogo(el, host){
  if(el.dataset.host===host && el.classList.contains("ready")) return;          // already showing it
  el.dataset.host = host;
  const saved = savedLogo(host);
  if(saved){ el.style.setProperty("--m", `url("${saved}")`); el.classList.add("mono", "ready"); return; }
  el.classList.remove("ready");
  monoLogo(host).then(url=>{
    if(el.dataset.host!==host) return;
    el.style.setProperty("--m", `url("${url || GLOBE}")`); el.classList.add("mono");
    requestAnimationFrame(()=>requestAnimationFrame(()=>el.classList.add("ready")));
  });
}
function refreshLogos(){ }                                       // logos follow your text color by themselves now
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
    if(!h) return x.kind==="suggest" ? "⌕" : "↺";
    const saved = savedLogo(h);
    return saved ? `<span class="fav mono ready" data-host="${esc(h)}" style="--m:url(&quot;${saved}&quot;)"></span>` : `<span class="fav" data-host="${esc(h)}"></span>`; };
  box.innerHTML = list.map((x,i)=>`<li role="option" data-i="${i}" class="${x.kind}"><span class="ic">${icon(x)}</span><span class="t">${mark(x.text)}</span>${x.kind==="past" && (state.searchHist||[]).includes(x.text) ? `<button class="x" tabindex="-1" title="Remove from history">✕</button>` : ""}</li>`).join("");
  box.querySelectorAll(".fav[data-host]:not(.ready)").forEach(el=>paintLogo(el, el.dataset.host));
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
const BACKUP_SKIP = new Set(["calDeleted", "wall","calCache","calFetchedAt","calError","todoCache","todoAt","todoError","gtasks","gtasksAt","gtasksError","doneQueue","doneCatchUp","moveQueue","searchHist","canvasItems","canvasAt","canvasError","scriptV","gtDoneIds","gtMovedAt"]);
function backupData(){
  const data = {}; for(const k of Object.keys(state)) if(!BACKUP_SKIP.has(k)) data[k] = state[k];
  let v = ""; try{ v = chrome.runtime.getManifest().version; }catch(e){}
  return {app:"Lock In", version:v, savedAt:new Date().toISOString(), data};
}
function hashStr(str){ let h = 5381; for(let i=0;i<str.length;i++) h = (h*33 ^ str.charCodeAt(i)) >>> 0; return h.toString(36); }
const fmtWhen = t=>new Date(t).toLocaleString(undefined,{weekday:"short",month:"short",day:"numeric",hour:"numeric",minute:"2-digit"});
async function downloadBackup(){
  const url = URL.createObjectURL(new Blob([JSON.stringify(await fullBackup(), null, 1)], {type:"application/json"}));
  const a = document.createElement("a"); a.href = url; a.download = `lockin-backup-${logical().dk}.json`; a.click();
  setTimeout(()=>URL.revokeObjectURL(url), 60e3);
}
// Locked's classes, notes and flashcards live next to Lock In's settings, so the full copy takes them too
async function fullBackup(){
  const b = backupData();
  if(hasChrome) b.locked = await new Promise(res=>chrome.storage.local.get(["locked","lockedCourses"], res));
  return b;
}
// send the backup to your Google sync script (POST, since it's too big for a link). Script v3+ also puts the full copy
// in your Drive (one file a day, the last 14 kept); older scripts only keep the newest one, without Locked's stuff.
async function cloudSave(){
  if(!state.tasksUrl) return {ok:false, error:"no-google"};
  const b = backupData(), msg = {action:"saveBackup", data: JSON.stringify(b)};
  if(state.scriptV >= 3){ msg.full = JSON.stringify(await fullBackup()); msg.day = logical().dk; }
  const r = await fetch(state.tasksUrl, {method:"POST", body:JSON.stringify(msg), headers:{"Content-Type":"text/plain;charset=utf-8"}, redirect:"follow", cache:"no-store"});
  let j = null; try{ j = JSON.parse(await r.text()); }catch(e){}
  if(j && j.ok){
    try{ localStorage.removeItem("lockin-cloud-hold"); localStorage.setItem("lockin-cloud-at", j.savedAt || Date.now()); localStorage.setItem("lockin-cloud-hash", hashStr(JSON.stringify(b.data))); localStorage.removeItem("lockin-cloud-old");
      localStorage.setItem("lockin-cloud-drive", j.drive ? "yes" : j.driveError ? "error" : ""); }catch(e){}
    return {ok:true, drive:!!j.drive, driveError:j.driveError || ""};
  }
  // an older script doesn't know about backups yet
  if(!(j && j.error)) try{ localStorage.setItem("lockin-cloud-old", "1"); }catch(e){}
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
        toast("Found your backup", `Lock In has a backup in Google from ${fmtWhen(r.savedAt)}.`, ()=>restoreFromGoogle(), "Restore");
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
// Restoring always shows what's in the copy and asks first (openRestore in plus.js), and saves what you have now so it can be undone
function applyBackup(b){
  if(!b || b.app!=="Lock In" || !b.data) return toast("That backup didn't work", "Try another one.");
  openRestore({one:b});
}
async function restoreBackup(file){
  let b; try{ b = JSON.parse(await file.text()); }catch(e){ return toast("That file didn't work", "Pick a lockin-backup .json file."); }
  applyBackup(b);
}
async function restoreFromGoogle(){
  if(!state.tasksUrl) return toast("Connect Google sync first", "Settings → Sync → Google sync.");
  toast("Looking for your backups…", "This can take a few seconds.");
  try{
    let days = []; try{ const l = await gtasksCall({action:"listBackups"}); days = (l && l.backups) || []; }catch(e){}      // the last 14 days in Drive
    if(days.length){ $("toast").classList.remove("show"); return openRestore({days}); }
    const r = await gtasksCall({action:"getBackup"});                                                                      // else the newest copy in the script
    if(Array.isArray(r.tasks)) return toast("Update your Google script first", "Settings → Sync → Google sync → Copy script, paste it at script.google.com, then Deploy → Manage deployments → ✎ → New version.");
    if(!r.ok || !r.data) return toast("No backup in Google yet", "Lock In saves one once a day, or click Back up now.");
    $("toast").classList.remove("show"); applyBackup(JSON.parse(r.data));
  }catch(e){ toast("Couldn't reach Google", "Check your internet and try again."); }
}
// the weekly schedule (and classes) also lives in sync storage, which is small but survives more
async function backupSchedToSync(){
  try{
    if(!chrome.storage.sync) return;
    const sched = {templates:state.templates, classes:state.classes, classesBase:state.classesBase, routines:state.routines, homeBase:state.homeBase, homeDays:state.homeDays, homeOn:state.homeOn, savedAt:Date.now()};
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
    if(b.classesBase && !state.classesBase){ state.classesBase = b.classesBase; await save("classesBase"); }
    if(b.routines && !state.routines){ state.routines = b.routines; await save("routines"); }
    for(const k of ["homeBase","homeDays","homeOn"]) if(b[k]!=null){ state[k] = b[k]; await save(k); }
    renderAll(); toast("Schedule restored", "Lock In found your saved schedule and put it back.");
    return true;
  }catch(e){ return false; }
}
function showBackupStatus(){
  const el = $("backupStatus"); if(!el) return;
  let at = 0, old = false; try{ at = +localStorage.getItem("lockin-cloud-at") || 0; old = !!localStorage.getItem("lockin-cloud-old"); }catch(e){}
  let driveOk = false; try{ driveOk = localStorage.getItem("lockin-cloud-drive")==="yes"; }catch(e){}
  el.textContent = !state.tasksUrl ? "Connect Google sync (above) to keep a backup in your Google account."
    : old ? "Update your Google script to turn on Google backups (Google sync → Copy script → New version)."
    : !at ? "Not saved to Google yet." : `Last saved ${driveOk ? "to your Drive" : "to Google"}: ${fmtWhen(at)}`;
  driveNote();
  document.querySelectorAll("#autoBackupSeg [data-ab]").forEach(b=>b.classList.toggle("on", (b.dataset.ab==="on") === (state.autoBackup!==false)));
}
$("backupNow").onclick = async ()=>{
  $("backupNow").disabled = true;
  let r; try{ r = await cloudSave(); }catch(e){ r = {ok:false, error:"offline"}; }
  $("backupNow").disabled = false; showBackupStatus();
  toast(r.ok ? (r.drive ? "Backed up to your Drive" : "Backed up to Google") : "Couldn't back up to Google",
    r.ok ? (r.driveError ? "Saved, but Google hasn't let the script use your Drive yet. The steps are in this card." : "Restore it anytime from here.") : r.error==="no-google" ? "Connect Google sync first, or download a backup file." : r.error==="old-script" ? "Update your Google script first (Google sync → Copy script → New version)." : "Check your internet and try again.");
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
  CLASSES = state.noClasses ? [] : Array.isArray(state.classes) ? state.classes : DEFAULT_CLASSES.map(c=>({...c}));
  CATEGORIES = Array.isArray(state.categories) ? state.categories : [];
  refreshSubjects(); refreshEditorSelects();
}
// "I'm not in school": no classes at all (for people who work). Your class list is kept, so turning it back off brings it back
function showNoClasses(){ if(!$("noClasses")) return; $("noClasses").checked = !!state.noClasses; $("clsEditor").classList.toggle("hidden", !!state.noClasses);
  if($("resetClasses")) $("resetClasses").hidden = !(state.classesBase && state.classesBase.length); }
function classRow(c){
  const d = document.createElement("div"); d.className = "class-row";
  if(c.color) d.dataset.color = c.color;
  d.innerHTML = `<button class="cc-dot" type="button" title="Pick this class's color" aria-label="Pick this class's color"></button>
    <input class="cn" value="${esc(c.name)}" placeholder="Class name">
    <select class="cl">${Object.entries(LEVELS).map(([k,v])=>`<option value="${k}" ${k===c.level?"selected":""}>${v}</option>`).join("")}</select>
    <input class="ck" value="${esc(c.keys||"")}" placeholder="e.g. bio, biology">
    <button class="del" title="Remove class">✕</button>`;
  d.querySelector(".del").onclick = ()=>{ ccPopClose(); d.remove(); saveClasses(); };
  d.querySelector(".cc-dot").onclick = e=>{ e.stopPropagation(); ccPopOpen(d); };
  return d;
}
// the color dot on each class row: the color it has now (your pick, or the one it gets by its place in the list)
function paintClassDots(){
  [...document.querySelectorAll("#classRows .class-row")].forEach((r,i)=>{
    r.querySelector(".cc-dot").style.setProperty("--cc", r.dataset.color || CLASS_COLORS[i % CLASS_COLORS.length]);
    r.querySelector(".cc-dot").classList.toggle("auto", !r.dataset.color);
  });
}
// a small glass pop-up to pick a class's color: the 10 Lock In colors, your own color, or "Automatic"
let ccPop = null, ccRow = null;
function ccPopClose(){ if(!ccPop) return; ccPop.classList.remove("open"); ccRow = null; }
function ccPopOpen(row){
  if(ccRow===row){ ccPopClose(); return; }
  if(!ccPop){
    ccPop = document.createElement("div"); ccPop.className = "gp cc-pop"; ccPop.setAttribute("role","dialog");
    document.body.appendChild(ccPop);
    ccPop.addEventListener("click", e=>{
      e.stopPropagation(); if(!ccRow) return;
      const b = e.target.closest("[data-c]"); if(!b) return;
      if(b.dataset.c) ccRow.dataset.color = b.dataset.c; else delete ccRow.dataset.color;
      paintClassDots(); ccMark(); saveClasses();
    });
    ccPop.addEventListener("input", e=>{ if(!ccRow || e.target.type!=="color") return; ccRow.dataset.color = e.target.value; paintClassDots(); ccMark(); });
    ccPop.addEventListener("change", e=>{ if(e.target.type==="color") saveClasses(); });
    document.addEventListener("click", e=>{ if(ccRow && !ccPop.contains(e.target)) ccPopClose(); });
    document.addEventListener("keydown", e=>{ if(e.key==="Escape" && ccRow){ e.stopPropagation(); ccPopClose(); } }, true);
    document.addEventListener("scroll", e=>{ if(ccRow && !ccPop.contains(e.target)) ccPopClose(); }, true);
  }
  ccRow = row;
  const name = row.querySelector(".cn").value.trim() || "this class";
  ccPop.innerHTML = `<div class="cc-head">Color for <b>${esc(name)}</b></div>
    <div class="cc-grid">${CLASS_COLORS.map(c=>`<button type="button" data-c="${c}" style="--cc:${c}" title="${c}"></button>`).join("")}</div>
    <div class="cc-foot"><label class="cc-own" title="Pick any color"><input type="color"><span>Your own</span></label>
      <button type="button" class="cc-auto" data-c="">Automatic</button></div>`;
  ccMark();
  const r = row.querySelector(".cc-dot").getBoundingClientRect();
  ccPop.style.left = Math.min(Math.max(8, r.left - 6), innerWidth - 236) + "px";
  const top = r.bottom + 6; ccPop.style.top = (top + 150 > innerHeight && r.top > 160 ? r.top - 156 : top) + "px";
  requestAnimationFrame(()=>ccPop.classList.add("open"));
}
function ccMark(){
  if(!ccPop || !ccRow) return;
  const cur = (ccRow.dataset.color||"").toLowerCase();
  ccPop.querySelectorAll(".cc-grid [data-c]").forEach(b=>b.classList.toggle("on", b.dataset.c===cur));
  ccPop.querySelector(".cc-auto").classList.toggle("on", !cur);
  const own = ccPop.querySelector(".cc-own");
  own.classList.toggle("on", !!cur && !CLASS_COLORS.includes(cur));
  own.querySelector("input").value = /^#[0-9a-f]{6}$/.test(cur) ? cur : (getComputedStyle(ccRow.querySelector(".cc-dot")).getPropertyValue("--cc").trim() || "#60a5fa");
  own.style.setProperty("--cc", own.classList.contains("on") ? cur : "transparent");
}
function renderClassRows(){ ccPopClose(); const box=$("classRows"); box.innerHTML=""; CLASSES.forEach(c=>box.appendChild(classRow(c))); paintClassDots(); }
async function saveClasses(){
  state.classes = [...document.querySelectorAll("#classRows .class-row")].map(r=>({
    name:r.querySelector(".cn").value.trim(), level:r.querySelector(".cl").value, keys:r.querySelector(".ck").value.trim(),
    ...(r.dataset.color ? {color:r.dataset.color} : {})
  })).filter(c=>c.name);
  paintClassDots();
  await save("classes"); applyClasses(); renderAll();
}
$("classRows").addEventListener("change", saveClasses);
// Settings → Planner → Checklist blocks: make lists (name + things), saved as you type
function routineCard(r){
  const d = document.createElement("div"); d.className = "rt-card"; d.dataset.id = r.id; d.dataset.name = r.name;
  const it = x=>`<div class="rt-it"><span class="rt-dot"></span><input class="rt-iv" value="${esc(x)}" placeholder="e.g. Read 20 pages"><button class="del" title="Remove">✕</button></div>`;
  d.innerHTML = `<div class="rt-top">${ic("list")}<input class="rt-name" value="${esc(r.name)}" placeholder="Name, e.g. Daily routine"><button class="del rt-delall" title="Delete this list">✕</button></div>
    <div class="rt-its">${r.items.map(it).join("")}</div>
    <button class="ghost mini rt-addit">+ Add a thing</button>`;
  d._it = it;
  return d;
}
function renderRoutineRows(){ const box = $("rtRows"); if(!box) return; box.innerHTML = ""; routines().forEach(r=>box.appendChild(routineCard(r))); }
// change every saved block that uses a list (rename its label, or turn it back into a normal block once it's deleted)
function fixRoutineBlocks(id, fn){
  const fix = list=> Array.isArray(list) ? list.map(b=> b.subj==="routine:"+id ? fn({...b}) : b) : list;
  for(const d of Object.keys(state.templates||{})) state.templates[d] = fix(state.templates[d]);
  for(const k of Object.keys(state.dayPlans||{})) state.dayPlans[k] = fix(state.dayPlans[k]);
  save("templates"); save("dayPlans");
}
async function saveRoutines(){
  const cards = [...document.querySelectorAll("#rtRows .rt-card")];
  state.routines = cards.map(c=>{
    const name = c.querySelector(".rt-name").value.trim() || "My list";
    if(c.dataset.name && c.dataset.name!==name){ const old = c.dataset.name; fixRoutineBlocks(c.dataset.id, b=>{ if(b.what===old) b.what = name; return b; }); }
    c.dataset.name = name;
    return {id:c.dataset.id, name, items:[...new Set([...c.querySelectorAll(".rt-iv")].map(i=>i.value.trim()).filter(Boolean))]};
  });
  await save("routines"); backupSchedToSync(); renderAll();
}
if($("rtRows")){
  $("rtRows").addEventListener("change", saveRoutines);
  $("rtRows").addEventListener("keydown", e=>{ if(e.key==="Enter" && e.target.matches(".rt-iv")){ e.preventDefault(); e.target.closest(".rt-card").querySelector(".rt-addit").click(); } });
  $("rtRows").addEventListener("click", e=>{
    const card = e.target.closest(".rt-card"); if(!card) return;
    if(e.target.closest(".rt-addit")){ const w = document.createElement("div"); w.innerHTML = card._it(""); const row = w.firstElementChild; card.querySelector(".rt-its").appendChild(row); row.querySelector("input").focus(); return; }
    if(e.target.closest(".rt-delall")){
      const id = card.dataset.id, name = card.dataset.name;
      card.remove(); fixRoutineBlocks(id, b=>({...b, subj:"Other"})); saveRoutines();
      toast(`Deleted “${esc(name)}”`, "Its blocks in your schedule are normal blocks now.");
      return;
    }
    const del = e.target.closest(".rt-it .del"); if(del){ del.closest(".rt-it").remove(); saveRoutines(); }
  });
  $("addRoutine").onclick = ()=>{ const c = routineCard({id:"r"+Date.now().toString(36), name:"", items:[""]}); $("rtRows").appendChild(c); c.querySelector(".rt-name").focus(); };
}
$("addClass").onclick = ()=>{ const r = classRow({name:"", level:"minor", keys:""}); $("classRows").appendChild(r); paintClassDots(); r.querySelector(".cn").focus(); };
// "original" classes = the list Reset goes back to. Shows up once you've pressed it: "Save as new classes" makes your edited list the new original (new semester)
const clsCopy = list=>(list||[]).map(c=>({...c}));
$("resetClasses").onclick = async ()=>{ state.classes = state.classesBase && state.classesBase.length ? clsCopy(state.classesBase) : null; await save("classes"); applyClasses(); renderClassRows(); renderAll(); backupSchedToSync(); };
if($("noClasses")) $("noClasses").addEventListener("change", async e=>{
  state.noClasses = e.target.checked; await save("noClasses"); applyClasses(); showNoClasses(); renderClassRows(); renderAll();
});
if($("saveClassesBase")) $("saveClassesBase").onclick = async ()=>{
  await saveClasses();                                            // catch a box you're still typing in
  const before = state.classesBase;
  state.classesBase = clsCopy(CLASSES); await save("classesBase"); backupSchedToSync(); showNoClasses();
  toast("Saved as your new classes", "Reset now goes back to this list.", async ()=>{ state.classesBase = before; await save("classesBase"); backupSchedToSync(); showNoClasses(); });
};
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
function openSettings(section){ if(typeof SettingsUI==="undefined"){ loadExtras().then(()=>openSettings(section)); return; } SettingsUI.build(); SettingsUI.mode(); applyHoleTheme(); applyShortcutNote(); updateHistCount(); applySuggestToggle(); applyBg(); applyTheme(); applyBlockSettings(); renderBlockList(); applyArtSettings(); applyHomeSettings(); applyBalanceSettings(); applySrSettings(); applyAutoSettings(); applyBreakSettings(); applyPlusSettings(); applyEasySettings(); showBackupStatus(); renderClassRows(); renderCatRows(); showNoClasses(); renderRoutineRows(); renderLayoutEd(); applyFavicon(); showMailState(); showCanvasState(); if(typeof StudyFiles!=="undefined") StudyFiles.showState(); if(typeof LockInFontsUI!=="undefined") LockInFontsUI.open(); $("todoUrl").value = state.todoUrl; $("tasksUrl").value = state.tasksUrl; $("icalUrls").value = state.icalUrls.join("\n"); $("settingsMsg").textContent=""; $("settings").classList.remove("hidden");
  if(typeof section==="string" && $(section)){                     // jump straight to one setting
    const el = $(section); if(typeof SettingsUI!=="undefined") SettingsUI.reveal(el);
    requestAnimationFrame(()=>{ (el.closest(".set-card") || el).scrollIntoView({block:"start"}); if(el.matches("input,textarea")) el.focus({preventScroll:true}); }); } }
$("settingsBtn").onclick = ()=>openSettings();
$("closeSettings").onclick = $("closeSettingsX").onclick = ()=>$("settings").classList.add("hidden");
$("copyScript").onclick = async ()=>{
  await loadExtras();
  if(!state.mailKey){ state.mailKey = newMailKey(); await save("mailKey"); }      // the email key is built in, so the same script works if email gets turned on later
  try{ await navigator.clipboard.writeText(GTASKS_SCRIPT.replace("__LOCKIN_MAIL_KEY__", state.mailKey)); $("copyScript").textContent = "Copied ✓"; }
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
  await Promise.all([syncTodo(true), syncTasks(true), syncCalendar(true), state.mailOn ? fetchMail(true) : null, syncCanvas(true)]);
  const errs = [state.todoError && "To-do calendar: "+state.todoError, state.gtasksError && "Google Tasks: "+state.gtasksError, state.calError,
    state.mailOn && state.mailError && "Email: "+mailErrText().replace(/<[^>]+>/g,""),
    state.canvasOn && state.canvasError && "Canvas: "+canvasErrText(state.canvasError)].filter(Boolean);
  const got = [state.tasksUrl && !state.gtasksError && state.gtasks && `${state.gtasks.length} Google Tasks`, state.mailOn && !state.mailError && state.mail && `${state.mail.items.length} emails`,
    state.canvasOn && !state.canvasError && state.canvasAt && `${(state.canvasItems||[]).filter(t=>!canvasSkipped(t.cls)).length} Canvas assignments`].filter(Boolean);
  $("settingsMsg").textContent = errs.length ? "Problem: "+errs.join("; ") : "Connected ✓" + (got.length ? " Got " + got.join(" and ") + "." : "");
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
  const n0 = Math.round((dt - new Date(logical().date))/864e5);
  if(r.repeat==="allday") return (n0===0 ? "Today" : n0===1 ? "Tomorrow" : dt.toLocaleDateString(undefined,{weekday:"short",month:"short",day:"numeric"})) + ` · all day${t ? `, from ${t}` : ""}`;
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
      ${isToday ? `<input type="checkbox" ${remDone(r,dk)?"checked":""} title="Done for today">` : `<span class="rem-bell">${ic("bell")}</span>`}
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
  $("remText").value = ""; $("remTime").value = ""; $("remRepeat").value = "allday"; $("remDate").value = logical().dk;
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
$("schedule").addEventListener("click", e=>{ const li = e.target.closest("li.rem-line[data-id]"); if(li) toggleRem(li.dataset.id);
  if(schedOff) return;                                          // a day ahead: just a look, nothing to check off yet
  const rl = e.target.closest("li.routine[data-rt]"), r = rl && routines().find(x=>x.id===rl.dataset.rt); if(!r) return;
  const chk = e.target.closest(".rt-chk");
  if(chk){ checkRoutineRow(r, +chk.dataset.i); return; }            // the check button right on the block
  if($("taskPop") && $("taskPop").dataset.rt) closeTaskPop(true);
  if(rtOpen.has(r.id)) rtOpen.delete(r.id); else rtOpen.add(r.id);   // click the block: its things show (or hide again)
  renderSchedule(); });
async function checkRoutineRow(r, i){
  const dk = logical().dk, item = r.items[i]; if(item==null) return;
  const on = await toggleRoutineItem(r, item, dk);
  const pop = $("taskPop");                                       // the pop-up, if it's open, follows along
  if(pop && pop.dataset.rt===r.id){ const cb = pop.querySelector(`input[data-i="${i}"]`); if(cb){ cb.checked = on; cb.closest(".rt-item").classList.toggle("done", on); }
    const l = routineLeft(r, dk).length, c = pop.querySelector(".rt-count"); if(c) c.textContent = l ? `${r.items.length - l} of ${r.items.length} done` : "All done today"; }
  renderSchedule(); renderNow();
  if(on && !routineLeft(r, dk).length) toast(`${esc(r.name)}: all done`, "Nice. It resets tomorrow.");
}
$("schedule").addEventListener("scroll", ()=>{ const p = $("taskPop"); if(p && p.dataset.rt){ const r = p._anchor.getBoundingClientRect(), u = $("schedule").getBoundingClientRect(); if(r.bottom < u.top || r.top > u.bottom) closeTaskPop(); else placeTaskPop(p); } }, {passive:true});
// ===== drag schedule rows to move them (top half of a row = start then, bottom half = start right after it) =====
let schedDrag = null;
const schedDrop = ()=>document.querySelectorAll("#schedule .drop-top, #schedule .drop-bot").forEach(x=>x.classList.remove("drop-top","drop-bot"));
function schedTarget(e){
  const li = e.target.closest("#schedule li[data-s]"); if(!li || li.dataset.k===schedDrag) return null;
  const r = li.getBoundingClientRect(), top = e.clientY < r.top + r.height/2;
  return {li, top, at: top ? +li.dataset.s : +li.dataset.e};
}
$("schedule").addEventListener("dragstart", e=>{
  const el = e.target.closest("[data-k]"); if(!el) return;
  e.stopPropagation(); schedDrag = el.dataset.k; el.classList.add("dragging");
  e.dataTransfer.effectAllowed = "move"; e.dataTransfer.setData("text/plain", schedDrag);
});
$("schedule").addEventListener("dragend", e=>{ document.querySelectorAll("#schedule .dragging").forEach(x=>x.classList.remove("dragging")); schedDrop(); schedDrag = null; });
$("schedule").addEventListener("dragover", e=>{
  if(!schedDrag) return; const t = schedTarget(e); schedDrop(); if(!t) return;
  e.preventDefault(); e.dataTransfer.dropEffect = "move"; t.li.classList.add(t.top ? "drop-top" : "drop-bot");
});
$("schedule").addEventListener("dragleave", e=>{ if(!e.relatedTarget || !$("schedule").contains(e.relatedTarget)) schedDrop(); });
$("schedule").addEventListener("drop", e=>{
  const t = schedDrag && schedTarget(e); schedDrop(); if(!t) return;
  e.preventDefault(); moveSched(schedDrag, t.at);
});
async function moveSched(k, at){
  const {dk, dow} = logical(); const [kind, id, off] = k.split(":");
  if(kind==="b"){                                              // a regular block: becomes today's own plan, other blocks make room
    const had = dk in state.dayPlans, before = had ? state.dayPlans[dk].map(b=>({...b})) : null;
    const plan = baseBlocks(dk, dow), b = plan[+id]; if(!b) return;
    let s0 = dayMin(hhmmToMin(b.s)), e0 = dayMin(hhmmToMin(b.e)); if(e0<=s0) e0 += 1440;
    const ns = at - (+off||0), ne = ns + (e0 - s0); if(ns===s0) return;
    // blocks it lands on get pushed back right after it (and so on down the line); one it cuts into from above gets shortened
    const out = [], rest = [];
    plan.forEach((x,i)=>{ if(i===+id) return;
      let xs = dayMin(hhmmToMin(x.s)), xe = dayMin(hhmmToMin(x.e)); if(xe<=xs) xe += 1440;
      if(xe<=ns){ out.push(x); return; }
      if(xs < ns){ if(ns-xs>=5) out.push({...x, e:minToHHMM(ns)}); if(xe>ne && xe-ne>=5) rest.push({x, xs:ne, xe}); return; }
      rest.push({x, xs, xe});
    });
    let end = ne, pushed = 0;
    for(const r of rest.sort((a,c)=>a.xs-c.xs)){
      if(r.xs < end){ const l = r.xe-r.xs; r.xs = end; r.xe = end+l; pushed++; }
      end = Math.max(end, r.xe);
      out.push({...r.x, s:minToHHMM(r.xs), e:minToHHMM(r.xe)});
    }
    out.push({...b, s:minToHHMM(ns), e:minToHHMM(ne)});
    state.dayPlans[dk] = out.sort((a,c)=>dayMin(hhmmToMin(a.s))-dayMin(hhmmToMin(c.s)));
    await save("dayPlans"); renderAll();
    toast(`Moved “${b.what}”`, `Now ${fmt(at)}–${fmt(at+ne-ns)}, just for today` + (pushed ? `. Pushed ${pushed} thing${pushed>1?"s":""} after it back.` : "."), async ()=>{ if(had) state.dayPlans[dk] = before; else delete state.dayPlans[dk]; await save("dayPlans"); renderAll(); });
    return;
  }
  const t = state.tasks.find(x=>x.id===id); if(!t) return;
  if(t.from===at && t.date===dk) return;
  const len = t.from!=null ? t.to-t.from : 30;
  const snap = state.tasks.filter(x=>x.date===dk || x===t).map(x=>({x, from:x.from, to:x.to, date:x.date}));
  t.date = dk; t.from = at; t.to = at + len; t.timeSet = true;          // you put it here: it stays put
  // anything timed that it now lands on gets pushed back right after it (and so on down the line)
  let end = t.to;
  for(const x of state.tasks.filter(x=>x!==t && x.date===dk && x.from!=null && !x.done && x.to>t.from).sort((a,c)=>a.from-c.from)){
    if(x.from >= end) break;
    const l = x.to-x.from; x.from = Math.max(x.from, end); x.to = x.from + l; end = x.to;
  }
  const pushed = snap.filter(o=>o.x!==t && o.from!==o.x.from).length;
  await save("tasks"); renderAll();
  toast(`Moved “${schedSplit(t).main}”`, `Now ${fmt(t.from)}–${fmt(t.to)}` + (pushed ? `. Pushed ${pushed} thing${pushed>1?"s":""} after it back.` : "."),
    async ()=>{ snap.forEach(o=>{ o.x.from = o.from; o.x.to = o.to; o.x.date = o.date; }); await save("tasks"); renderAll(); });
}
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
    const meta = streak ? `${ic("flame")} ${streak}-day streak · ${total} day${total===1?"":"s"} total` : total ? `${total} day${total===1?"":"s"} practiced` : "Not practiced yet";
    const open = skillOpen===s.id;
    return `<li class="note skill ${open?"open":""}" data-id="${s.id}">
      <div class="sk-row">
      <div class="sk"><div class="nt" contenteditable="plaintext-only" spellcheck="true" title="Click to rename">${esc(s.text)}</div>
        ${s.note && !open ? `<div class="sk-notes">${esc(s.note)}</div>` : ""}
        <div class="meta ${streak>=3?"hot":""}">${meta}</div></div>
      <button class="prac ghost ${on?"on":""}">${on ? "✓ Practiced today" : "Practiced today?"}</button>
      <button class="ed icon-btn" title="Edit skill" aria-label="Edit skill"><svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round"><path d="M4 20h4L19 9l-4-4L4 16z"/><path d="M13.5 6.5l4 4"/></svg></button>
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
  $("focusStreak").innerHTML = streak ? `${ic("flame")} ${streak} day${streak>1?"s":""}` : "";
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

// ===== Settings: Bedtime and balance =====
const CAP_STEPS = [60,90,120,150,180,210,240,300];
function applyBalanceSettings(){
  if(!$("balSeg")) return;
  document.querySelectorAll("#balSeg [data-bal]").forEach(b=>b.classList.toggle("on", (b.dataset.bal==="on") === balanceOn()));
  $("balOpts").style.display = balanceOn() ? "" : "none";
  $("bedTime").value = minToHHMM(state.bedtime ?? BED_DEFAULT);
  const cap = state.studyCap || CAP_DEFAULT;
  $("capSel").innerHTML = CAP_STEPS.map(m=>`<option value="${m}" ${m===cap?"selected":""}>${durTxt(m)}</option>`).join("");
  const eff = capFor();
  $("balNote").innerHTML = !balanceOn() ? "" : `Goal: study done by <b>${fmt(studyEnd())}</b> (${WIND_DOWN} min before bed). Lock In plans to finish before then, but if something has to get done it can still go later (up to ${fmt(lateEnd())}).` +
    (breakOn(logical().dk) ? ` You're on a break right now, so it plans <b>${durTxt(eff)}</b> a day at most.` : eff < cap ? ` You've had ${state.balanceHeavy||"a few"} heavy days lately (work left over or late nights), so for now Lock In plans <b>${durTxt(eff)}</b> a day instead of ${durTxt(cap)} and starts test prep a day earlier. It goes back up after an easier week.` : "");
}
// ===== Settings: Spaced review =====
function applySrSettings(){
  if(!$("srSeg")) return;
  const on = state.srOn!==false, n = (state.reviews||[]).length;
  document.querySelectorAll("#srSeg [data-sr]").forEach(b=>b.classList.toggle("on", (b.dataset.sr==="on") === on));
  $("srNote").innerHTML = on ? `Things you studied come back for quick 15-minute reviews: the next day, then 2, 4, 7, 14 and 30 days apart. Due ones go straight onto your tasks, and Locked flashcards that are due show up too. Tests you finish come back in 1 week, 2 weeks and a month so you still know it for the final.${n ? ` <b>${n}</b> topic${n>1?"s":""} in it right now (see Suggestions).` : ""}`
    : "Off: nothing comes back on its own. You can still tap the review arrow on a task, and reviews stay in Suggestions.";
}
$("srSeg") && $("srSeg").addEventListener("click", async e=>{ const b = e.target.closest("[data-sr]"); if(!b) return; state.srOn = b.dataset.sr==="on"; await save("srOn"); applySrSettings(); renderAll(); });
function applyAutoSettings(){ document.querySelectorAll("#autoSeg [data-auto]").forEach(b=>b.classList.toggle("on", (b.dataset.auto==="on") === autoSchedOn())); }
document.addEventListener("click", async e=>{ const b = e.target.closest("#autoSeg [data-auto]"); if(!b) return; state.autoSched = b.dataset.auto==="on"; await save("autoSched"); applyAutoSettings(); renderAll(); });
function applyBreakSettings(){ document.querySelectorAll("#brkSeg [data-brk]").forEach(b=>b.classList.toggle("on", (b.dataset.brk==="on") === breaksOn())); }
document.addEventListener("click", async e=>{ const b = e.target.closest("#brkSeg [data-brk]"); if(!b) return; state.autoBreaks = b.dataset.brk==="on"; await save("autoBreaks"); applyBreakSettings(); renderAll(); });
$("balSeg") && $("balSeg").addEventListener("click", async e=>{ const b = e.target.closest("[data-bal]"); if(!b) return; state.balanceOn = b.dataset.bal==="on"; await save("balanceOn"); applyBalanceSettings(); renderAll(); });
$("bedTime") && $("bedTime").addEventListener("change", async e=>{ if(!e.target.value) return; state.bedtime = hhmmToMin(e.target.value); await save("bedtime");
  if(fixPrepTimes()) await save("tasks"); applyBalanceSettings(); renderAll(); });
$("capSel") && $("capSel").addEventListener("change", async e=>{ state.studyCap = +e.target.value; await save("studyCap"); applyBalanceSettings(); renderAll(); });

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

// Your own block list. The background script does the blocking (siteSession).
function cleanSite(text){                                          // "https://www.reddit.com/r/x" → "reddit.com"
  text = String(text||"").trim(); if(!text || /\s/.test(text)) return "";
  try{ const u = new URL(/^[a-z]+:\/\//i.test(text) ? text : "https://"+text), h = u.hostname.replace(/^www\./, "").replace(/\.$/, "");
    return /^https?:$/.test(u.protocol) && /^([a-z0-9-]+\.)+[a-z][a-z0-9-]+$/.test(h) ? h : ""; }catch(e){ return ""; }
}
function renderBlockList(){
  $("siteRows").innerHTML = state.blockList.map((h,i)=>`<span class="site-chip">${esc(h)}<button type="button" data-unblock="${i}" aria-label="Take ${esc(h)} off the list" title="Take off the list">${ic("x")}</button></span>`).join("");
  $("siteRows").hidden = !state.blockList.length;
}
$("siteForm").addEventListener("submit", async e=>{ e.preventDefault();
  const h = cleanSite($("siteIn").value);
  if(!h){ $("siteNote").textContent = "That doesn't look like a website. Try something like reddit.com."; return; }
  if(state.blockList.some(x=>h===x || h.endsWith("."+x))) $("siteNote").textContent = `${h} is already blocked.`;
  else { state.blockList = [...state.blockList.filter(x=>!x.endsWith("."+h)), h]; await save("blockList"); $("siteNote").textContent = `${h} is blocked whenever you're locked in.`; }
  $("siteIn").value = ""; renderBlockList();
});
$("siteRows").addEventListener("click", async e=>{ const b = e.target.closest("[data-unblock]"); if(!b) return;
  state.blockList = state.blockList.filter((_,i)=>i!==+b.dataset.unblock); await save("blockList"); $("siteNote").textContent = ""; renderBlockList(); });


// ===== Sync once for all tabs: a short shared "lease" so two Lock In tabs never fetch the same thing at once =====
const TAB_ID = Math.random().toString(36).slice(2);
let staleTab = false;
async function syncAll(){
  if(hasChrome){
    const lease = await store.get("syncLease");
    if(lease && lease.tab!==TAB_ID && lease.until > Date.now()) return;   // another tab is syncing right now
    await store.set("syncLease", {tab:TAB_ID, until:Date.now()+45e3});
  }
  try{ await Promise.allSettled([syncTodo(false), syncTasks(false), syncCalendar(false), syncDueItems(), syncCanvas(false)]); await catchUpDone(); await flushDone(); await flushMoves(); }
  finally{ if(hasChrome) store.set("syncLease", {tab:TAB_ID, until:0}); }
}

// ===== Extras that aren't needed to start typing: loaded once the page is idle (or the moment you need one) =====
// the black hole, your own scene, the tour, the Settings pictures and layout, and the Google script you can copy
let extrasP = null;
function loadExtras(){
  if(extrasP) return extrasP;
  extrasP = Promise.all(["apply.js","orbit.js","scene.js","settings-art.js","settings-ui.js","fonts-ui.js","guide.js","gtasks-script.js","phone.js"].map(src=>new Promise(res=>{
    const s = document.createElement("script"); s.src = src; s.async = false; s.onload = s.onerror = res; document.head.appendChild(s);
  }))).then(()=>{ applyHoleTheme(); if(typeof Apply!=="undefined") renderAll(); });   // renderAll: first steps and study tasks can now say how for your class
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
// ===== Locked (the study tab, locked.html): it shares storage with Lock In =====
// Lock In writes a small list of your tests + plans for Locked ("lockedTests"); Locked writes back a summary ("lockedLog")
// and study tasks to tick off ("lockedQueue"), which are ticked here so Google Calendar gets the ✓ too.
const LOCKED_ICON = `<svg viewBox="0 0 24 24" width="15" height="15" fill="none" stroke="currentColor" stroke-width="1.9" stroke-linecap="round" stroke-linejoin="round"><rect x="4.5" y="10.5" width="15" height="10" rx="2.5"/><path d="M8 10.5V7.5a4 4 0 0 1 8 0v3"/></svg>`;
function openLocked(q){
  const qs = new URLSearchParams(Object.entries(q||{}).filter(([,v])=>v!=null && v!=="")).toString(), url = (hasChrome ? chrome.runtime.getURL("locked.html") : "locked.html") + (qs ? "?"+qs : "");
  if(!hasChrome || !chrome.tabs) return window.open(url, "_blank");
  chrome.tabs.query({url:chrome.runtime.getURL("locked.html")+"*"}, tabs=>{ const t = (tabs||[])[0];
    if(t){ chrome.tabs.update(t.id, {url, active:true}); chrome.windows && chrome.windows.update(t.windowId, {focused:true}); } else chrome.tabs.create({url}); });
}
let lockedSnap = "";
function syncLockedTests(tests){
  if(!hasChrome) return;
  const snap = tests.map(e=>({uid:e.uid, name:e.name, dk:e.dk, days:e.days, kind:kindParts(kindFor(e).kind)[0] || "general", topics:(prepPlan(e.uid)||{}).topics||"", cls:detectSubject(e.title||e.name),
    plan:state.tasks.filter(t=>t.prepFor===e.uid).sort((a,b)=>a.date<b.date?-1:1).map(t=>({id:t.id, date:t.date, tech:t.prepTech||"custom", len:t.from!=null ? t.to-t.from : 30, done:!!t.done, text:t.text}))}));
  const j = JSON.stringify(snap); if(j===lockedSnap) return; lockedSnap = j; store.set("lockedTests", snap);
  store.set("lockedClasses", CLASSES.map(c=>({name:c.name, keys:c.keys||"", level:c.level||""})));   // Locked → Classes lists these
}
// "Unit 3 notes ready": the class has a curriculum in Locked → Classes and the test's name says which unit
function lockedNotesFor(e){
  const cls = detectSubject(e.title||e.name), c = (state.lockedCourseIdx||{})[cls]; if(!c || !(c.units||[]).length) return "";
  if(c.flat || c.units.length===1) return "notes ready";
  const ns = new Set(), rx = /\b(?:units?|periods?|chapters?|ch\.?|modules?|u)\s*(\d{1,2})((?:\s*(?:-|–|—|&|and|,|to|\+)\s*\d{1,2})*)/gi; let m;
  while((m = rx.exec(`${e.name} ${(prepPlan(e.uid)||{}).topics||""}`))){ const a = [+m[1], ...(m[2].match(/\d{1,2}/g)||[]).map(Number)];
    if(/-|–|—|to/.test(m[2]) && a.length===2) for(let k=a[0]; k<=a[1]; k++) ns.add(k); else a.forEach(k=>ns.add(k)); }
  const hit = [...ns].filter(n=>c.units.some(u=>u.n===n)).sort((a,b)=>a-b);
  return hit.length ? `Unit${hit.length>1?"s":""} ${hit.join(", ")} notes ready` : "";
}
let lockedBusy = false;
async function processLocked(){
  if(lockedBusy || !hasChrome) return; lockedBusy = true;
  try{
    const q = (await store.get("lockedQueue")) || []; if(!q.length) return;
    await store.set("lockedQueue", []);
    state.tasks = (await store.get("tasks")) || state.tasks;
    const done = [];
    if(q.some(c=>c.min)){ state.timeSpent = (await store.get("timeSpent")) || {}; for(const c of q) if(c.min) state.timeSpent[c.task] = (state.timeSpent[c.task]||0) + c.min; await save("timeSpent"); if(easySettle()) await save("tasks"); }
    for(const c of q){ if(c.min) continue; const t = state.tasks.find(x=>x.id===c.task); if(!t || t.done) continue;
      t.done = true; t.doneOn = logical().dk; noteTime(t); done.push(t.text);
      if(t.recoUid) await finishSuggestion(t.recoUid);
      syncTaskDone(t).catch(()=>{}); }
    if(done.length){ await save("tasks"); renderAll(); toast(`Done in Locked: ${esc(done[0])}`, done.length>1 ? `and ${done.length-1} more` : "Ticked off"); }
  } finally { lockedBusy = false; }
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
  const own = (state.projKinds||[]).find(k=>"k:"+k.id===type);
  const tpl = own ? own.steps : (PROJECT_STEPS[type] || PROJECT_STEPS.other);
  return tpl.map(([t, f, subs])=>({t, date: addDays(dk, Math.max(0, Math.round(span*f))), done:false, ...(subs && subs.length ? {subs:subs.map(x=>({t:x, done:false}))} : {})}));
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
$("projBtn").onclick = ()=>openProjectEditor();
const oldProjBtn = ()=>{ $("projModal").classList.remove("hidden"); if(!$("projDue").value){ $("projDue").value = addDays(logical().dk, 14); } renderProjPreview(); renderProjList(); $("projName").focus(); };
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

// ===== Inbox: your recent emails, sorted into groups, with what matters pulled out =====
// Reads through your own Google script (Settings → Sync → Google sync → "Also check my email"). Only the subject, sender, a one-line summary
// and the facts it found (amounts, deadlines) are kept; the email text itself is used once and thrown away.
const MAIL_GROUPS = [
  {id:"finance", name:"Finance", words:"bank, payment, paid, receipt, invoice, statement, deposit, withdrawal, transfer, balance, refund, charge, bill, autopay, subscription, renewal, tuition, fee, venmo, paypal, zelle, cash app, credit card, debit card, purchase, order total, chase, capital one, wells fargo, bank of america, discover, amex, citi, schwab, fidelity, greenlight, stripe"},
  {id:"college", name:"Scholarships & college", words:"scholarship, scholarships, award, grant, fafsa, css profile, financial aid, college, university, admissions, admission, application, apply, common app, commonapp, college board, collegeboard, sat, act, ap scores, bigfuture, fastweb, niche, campus visit, early action, early decision, essay, recommendation letter, .edu"},
  {id:"school", name:"School & classes", words:"teacher, class, classes, assignment, homework, grade, grades, gradebook, quiz, exam, midterm, final exam, syllabus, report card, counselor, principal, attendance, field trip, canvas, schoology, google classroom, classroom, powerschool, infinite campus, aeries, remind, parentsquare, school district, k12"},
  {id:"business", name:"Business & news", words:"business, entrepreneur, entrepreneurship, startup, startups, marketing, economy, economics, stock market, stocks, investing, investor, earnings, leadership, management, strategy, case study, pitch, morning brew, the hustle, wsj, wall street journal, bloomberg, forbes, fortune, cnbc, harvard business review, hbr, business insider, axios, the economist, nyt, new york times, ted, tldr, newsletter"},
  {id:"jobs", name:"Jobs & internships", words:"internship, internships, intern, job, jobs, hiring, interview, resume, cover letter, offer letter, position, career, careers, linkedin, handshake, indeed, ziprecruiter, glassdoor, work permit, shift, onboarding, summer program, research program"},
  {id:"clubs", name:"Clubs & activities", words:"club, clubs, meeting, competition, competitions, tournament, practice, rehearsal, volunteer, volunteering, community service, service hours, event, registration, register, rsvp, team, captain, officer, chapter, conference, regionals, nationals, fundraiser, signup, sign up, sign-up"},
  {id:"learning", name:"Learning & courses", words:"course, courses, lesson, lessons, webinar, workshop, tutorial, certificate, khan academy, coursera, edx, udemy, duolingo, brilliant, codecademy, skillshare, masterclass, quizlet, study, studying, practice test, summer course, bootcamp"},
  {id:"orders", name:"Orders & deliveries", off:true, words:"order, order confirmed, your order, shipped, shipping, delivered, delivery, out for delivery, tracking, package, arriving, amazon, ups, fedex, usps, dhl, target, walmart, best buy, ebay, etsy, doordash, uber eats"},
  {id:"security", name:"Accounts & security", off:true, words:"verification code, verify, security alert, sign-in, sign in, signed in, new login, login, password, reset your password, 2-step, two-factor, 2fa, account, suspicious, confirm your email, welcome to"},
];
const MAIL_PROMO_OK = new Set(["business", "learning", "orders"]);     // newsletters and store emails often sit in Promotions, so don't hold that against these
const MAIL_GROUPS_V = 2;                                                // bump when new default groups are added
function mailGroups(){
  // if you've edited your groups, new default groups get added once (yours stay as they are)
  if(state.mailGroups && (state.mailGroupsV||0) < MAIL_GROUPS_V){
    const have = new Set(state.mailGroups.map(g=>g.id));
    state.mailGroups = [...state.mailGroups, ...MAIL_GROUPS.filter(g=>!have.has(g.id)).map(g=>({...g}))];
    state.mailGroupsV = MAIL_GROUPS_V; save("mailGroups"); save("mailGroupsV");
    if(state.mail) state.mail.items.forEach(it=>{ it.group = mailGroupFor(it, it.line||""); });
  }
  return state.mailGroups || MAIL_GROUPS;
}
const MAIL_MONTHS = "jan(?:uary)?|feb(?:ruary)?|mar(?:ch)?|apr(?:il)?|may|june?|july?|aug(?:ust)?|sep(?:t(?:ember)?)?|oct(?:ober)?|nov(?:ember)?|dec(?:ember)?";
function parseLooseDate(str, from){
  const now = new Date(from || Date.now()); let d = null, m;
  if((m = str.match(new RegExp(`(${MAIL_MONTHS})\\.?\\s+(\\d{1,2})(?:st|nd|rd|th)?(?:,?\\s+(\\d{4}))?`, "i")))){
    const mo = ["jan","feb","mar","apr","may","jun","jul","aug","sep","oct","nov","dec"].indexOf(m[1].slice(0,3).toLowerCase());
    d = new Date(m[3] ? +m[3] : now.getFullYear(), mo, +m[2]);
  } else if((m = str.match(/\b(\d{1,2})\/(\d{1,2})(?:\/(\d{2,4}))?\b/))){
    let y = m[3] ? +m[3] : now.getFullYear(); if(y < 100) y += 2000;
    d = new Date(y, +m[1]-1, +m[2]);
  }
  if(!d || isNaN(d)) return null;
  if(!/\d{4}/.test(str) && d < new Date(now.getFullYear(), now.getMonth(), now.getDate()-1)) d.setFullYear(d.getFullYear()+1);   // "Jan 15" in December means next year
  return d;
}
// the facts worth seeing at a glance: money amounts and deadlines
function mailFacts(text, sent){
  const amounts = [...new Set((text.match(/\$\s?\d{1,3}(?:,\d{3})*(?:\.\d{2})?(?!\d)/g) || []).map(a=>a.replace(/\s/g,"")))].slice(0, 2);
  let due = null;
  const dueRe = new RegExp(`(?:due|deadline|apply by|submit by|closes|ends|expires|by|before|no later than)\\s*(?:on|is|:)?\\s*(?:(?:mon|tues|wednes|thurs|fri|satur|sun)day,?\\s*)?((?:${MAIL_MONTHS})\\.?\\s+\\d{1,2}(?:st|nd|rd|th)?(?:,?\\s+\\d{4})?|\\d{1,2}\\/\\d{1,2}(?:\\/\\d{2,4})?)`, "ig");
  for(const m of text.matchAll(dueRe)){
    const d = parseLooseDate(m[1], sent);
    if(d && d >= new Date(Date.now()-864e5) && d < new Date(Date.now()+200*864e5) && (!due || d < due)) due = d;
  }
  return {amounts, due: due ? ymd(due) : null};
}
// one short line that says what the email is about: the sentence with the money or the deadline, else the start
function mailLine(subject, body){
  const sents = (body||"").replace(/https?:\/\/\S+/g,"").split(/(?<=[.!?])\s+/).map(x=>x.trim()).filter(x=>x.length > 25 && x.length < 220 && !/unsubscribe|view (this|in) (email|browser)|privacy policy|©|all rights reserved/i.test(x));
  const key = sents.find(x=>/\bdue\b|deadline|closes|apply by|submit by|expires/i.test(x))                 // a deadline matters most
    || sents.find(x=>/\$\d|award|approved|declined|received|paid|payment|accepted|admit|scholarship/i.test(x));
  let line = (key || sents[0] || "").replace(/^(?:(?:hi|hey|hello)[^.!?]{0,30}[!,.]\s*)?(?:this is (?:just )?a (?:friendly |quick )?reminder that|just a (?:friendly |quick )?reminder(?: that)?|we(?:'re| are) (?:writing|reaching out) to (?:let you know|remind you) that|we wanted to let you know that)\s*/i, "");
  line = line.charAt(0).toUpperCase() + line.slice(1);
  if(line.toLowerCase().startsWith(subject.toLowerCase().slice(0, 20))) line = sents.find(x=>x!==line) || "";
  return line.length > 150 ? line.slice(0, 147).replace(/\s+\S*$/,"") + "…" : line;
}
function senderOf(from){
  const m = String(from||"").match(/^\s*"?([^"<]*?)"?\s*<([^>]+)>/);
  const addr = (m ? m[2] : from || "").trim().toLowerCase(), name = (m && m[1].trim()) || addr.split("@")[0];
  return {name, addr};
}
function mailGroupFor(it, text){
  const t = " " + (it.subject + " " + text).toLowerCase() + " ", subj = " " + it.subject.toLowerCase() + " ", from = (it.fromName + " " + it.fromAddr).toLowerCase();
  let best = null, top = 0;
  for(const g of mailGroups()){
    if(g.off) continue;                                          // groups you've unchecked don't sort anything
    let score = 0;
    for(let w of g.words.split(",")){ w = w.trim().toLowerCase(); if(!w) continue;
      const re = new RegExp((/^\w/.test(w) ? "\\b" : "") + w.replace(/[.*+?^${}()|[\]\\]/g,"\\$&") + (/\w$/.test(w) ? "\\b" : ""), "i");
      if(re.test(from)) score += 3; if(re.test(subj)) score += 2; else if(re.test(t)) score += 1; }
    if(it.promo && !MAIL_PROMO_OK.has(g.id)) score -= 3;          // sales emails that only mention money don't count
    if(score > top){ top = score; best = g.id; }
  }
  return top >= 2 ? best : "other";
}
function digestMail(items){
  return items.map(raw=>{
    const {name, addr} = senderOf(raw.from), text = raw.body || "";
    const it = {id:raw.id, subject:raw.subject, fromName:name, fromAddr:addr, date:raw.date, unread:!!raw.unread, promo:!!raw.promo};
    it.facts = mailFacts(raw.subject + ". " + text, raw.date);
    it.line = mailLine(raw.subject, text);
    it.group = mailGroupFor(it, text);
    return it;
  });
}
let mailBusy = false;
async function fetchMail(manual){
  if(!state.mailOn || !state.tasksUrl || !state.mailKey || mailBusy) return;
  mailBusy = true; if(manual) $("mailRefresh")?.classList.add("spin");
  try{
    const r = await fetch(state.tasksUrl, {method:"POST", body:JSON.stringify({action:"getMail", key:state.mailKey, days:state.mailDays||7}),
      headers:{"Content-Type":"text/plain;charset=utf-8"}, redirect:"follow", cache:"no-store"});
    const j = await r.json();
    if(!j.ok){ state.mailError = j.error || "error"; }
    else { state.mailError = ""; state.mail = {at:j.at || Date.now(), items:digestMail(j.items||[])}; await save("mail"); }
  }catch(e){ state.mailError = "offline"; }
  mailBusy = false; $("mailRefresh")?.classList.remove("spin");
  renderMail(); if(typeof showMailState==="function") showMailState();
}
const mailAgo = (t)=>{ const m = Math.round((Date.now()-t)/6e4); return m < 1 ? "just now" : m < 60 ? `${m}m ago` : m < 1440 ? `${Math.round(m/60)}h ago` : `${Math.round(m/1440)}d ago`; };
const mailDue = (k)=>{ const n = daysFrom(logical().date, k); return n===0 ? "due today" : n===1 ? "due tomorrow" : n < 0 ? "past due" : n < 7 ? `due ${dayLabel(k).split(",")[0]}` : `due ${dayLabel(k).split(",").slice(1).join(",").trim() || dayLabel(k)}`; };
const MAIL_DOTS = new Set(["finance","college","school","business","jobs","clubs","learning","orders","security","other"]);
function renderMail(){
  const box = $("mailBody"); if(!box) return;
  const pill = $("mailPill");
  if(!state.mailOn || !state.tasksUrl){
    pill.textContent = ""; $("mailRefresh").hidden = true;
    box.innerHTML = `<div class="mail-empty"><div class="muted small">See what's up in your email without opening it: money stuff and scholarships, sorted and summed up.</div>
      <button class="sh-add mail-setup">Connect your email</button></div>`;
    return;
  }
  $("mailRefresh").hidden = false;
  if(!state.mail){ pill.textContent = ""; box.innerHTML = `<div class="muted small">${state.mailError ? mailErrText() : "Checking your email…"}</div>`; return; }
  const items = state.mail.items.filter(it=>!state.mailSeen[it.id]);
  pill.textContent = mailAgo(state.mail.at);
  const groups = [...mailGroups().filter(g=>!g.off).map(g=>({...g, items:items.filter(it=>it.group===g.id)})), {id:"other", name:"Everything else", items:items.filter(it=>it.group==="other")}];
  const row = (it)=>`<li class="mail-it ${it.unread?"unread":""}" data-id="${esc(it.id)}">
      <div class="mi-top"><span class="mi-from">${esc(it.fromName)}</span><span class="mi-when">${mailAgo(it.date)}</span></div>
      <div class="mi-sub">${esc(it.subject)}</div>
      ${it.line ? `<div class="mi-line">${esc(it.line)}</div>` : ""}
      ${it.facts.amounts.length || it.facts.due ? `<div class="mi-facts">${it.facts.amounts.map(a=>`<span class="mf money">${esc(a)}</span>`).join("")}${it.facts.due ? `<span class="mf due ${daysFrom(logical().date,it.facts.due)<=3?"soon":""}">${mailDue(it.facts.due)}</span>` : ""}</div>` : ""}
      <button class="mi-x" title="Hide this one" aria-label="Hide">✕</button></li>`;
  box.innerHTML = (state.mailError ? `<div class="small mail-warn">${mailErrText()}</div>` : "")  + groups.filter(g=>g.items.length).map(g=>{
    const open = state.mailOpen[g.id] ?? (g.id!=="other");
    return `<div class="mail-g ${open?"open":""}" data-g="${g.id}"><button class="mail-gh"><span class="mg-dot mg-${MAIL_DOTS.has(g.id) ? g.id : "own"}"></span>${esc(g.name)}<span class="mg-n">${g.items.length}</span><svg viewBox="0 0 24 24"><path d="M6 9l6 6 6-6"/></svg></button>
      <div class="mail-gb"><ul>${g.items.slice(0, 12).map(row).join("")}</ul></div></div>`;
  }).join("");
  if(!items.length && !state.mailError) box.innerHTML = `<div class="muted small">No new emails.</div>`;
}
function mailErrText(){
  const e = state.mailError;
  return e==="bad-key" || e==="no-key" ? "Your Google script needs the email update: Settings → Sync → Google sync → Copy script, paste it over the old one, and deploy a new version."
    : /Gmail|permission|authoriz/i.test(e) ? "Google needs your OK to read Gmail: open your script, run it once, and press Allow."
    : e==="offline" ? "Couldn't reach Google. Showing the last check." : "Something went wrong checking email: " + esc(e);
}
$("mailCard").addEventListener("click", async e=>{
  if(e.target.closest(".mail-setup")){ openSettings("sync");
    setTimeout(()=>{ try{ SettingsUI.show("sync"); }catch(err){} const d = $("mailSetup"); if(d){ setTimeout(()=>{ d.scrollIntoView({block:"center", behavior:"smooth"}); d.classList.remove("flash"); void d.offsetWidth; d.classList.add("flash"); }, 120); } }, 300); return; }
  const gh = e.target.closest(".mail-gh");
  if(gh){ const g = gh.parentElement; g.classList.toggle("open"); state.mailOpen[g.dataset.g] = g.classList.contains("open"); save("mailOpen"); return; }
  const li = e.target.closest(".mail-it"); if(!li) return;
  if(e.target.closest(".mi-x")){ state.mailSeen[li.dataset.id] = Date.now(); save("mailSeen"); li.classList.add("gone"); setTimeout(renderMail, 180); return; }
  window.open(`https://mail.google.com/mail/u/0/#inbox/${encodeURIComponent(li.dataset.id)}`, "_blank");
});
$("mailRefresh").onclick = ()=>fetchMail(true);

// ----- Settings → Sync → Google sync → "Also check my email" -----
function newMailKey(){ const a = new Uint8Array(18); crypto.getRandomValues(a); return [...a].map(b=>b.toString(36).padStart(2,"0")).join("").slice(0,28); }
function showMailState(){
  const st = $("mailState"); if(!st) return;
  st.textContent = state.mailOn ? (state.mailError ? "needs a fix" : "on") : "";
  st.className = "pill " + (state.mailOn && !state.mailError ? "ok" : "");
  st.hidden = !state.mailOn;
  if($("mailOn")) $("mailOn").checked = !!state.mailOn;
  if($("mailOpts")) $("mailOpts").hidden = !state.mailOn;
  if($("mailDays")) $("mailDays").value = String(state.mailDays || 7);
  renderMailGroupsEd();
}
function renderMailGroupsEd(){
  const ed = $("mailGroupsEd"); if(!ed) return;
  ed.innerHTML = mailGroups().map((g,i)=>`<div class="mge ${g.off?"off":""}" data-i="${i}"><input type="checkbox" class="mge-on" ${g.off?"":"checked"} title="${g.off?"Off: click to use this group":"On: uncheck to stop using this group"}"><input class="mge-n" value="${esc(g.name)}" placeholder="Group name"><textarea class="mge-w" rows="2" placeholder="words or senders, separated by commas">${esc(g.words)}</textarea><button class="pl-x mge-x" title="Remove group">✕</button></div>`).join("");
}
async function saveMailGroups(groups){ state.mailGroups = groups; await save("mailGroups");
  if(state.mail){ state.mail.items.forEach(it=>{ it.group = mailGroupFor(it, it.line||""); }); } renderMail(); }
document.addEventListener("change", e=>{
  const row = e.target.closest && e.target.closest(".mge"); if(!row) return;
  const gs = mailGroups().map(g=>({...g})), g = gs[+row.dataset.i];
  if(e.target.matches(".mge-n")) g.name = e.target.value.trim() || g.name;
  if(e.target.matches(".mge-w")) g.words = e.target.value;
  if(e.target.matches(".mge-on")){ g.off = !e.target.checked; row.classList.toggle("off", g.off); }
  saveMailGroups(gs);
});
document.addEventListener("click", async e=>{
  const t = e.target; if(!t.closest) return;
  if(t.closest("#mailAddGroup")){ await saveMailGroups([...mailGroups().map(g=>({...g})), {id:"g"+Math.random().toString(36).slice(2,7), name:"New group", words:""}]); renderMailGroupsEd();
    const ns = document.querySelectorAll(".mge-n"); ns[ns.length-1]?.select(); }
  if(t.closest(".mge-x")){ const i = +t.closest(".mge").dataset.i; await saveMailGroups(mailGroups().filter((_,k)=>k!==i)); renderMailGroupsEd(); }
});
document.addEventListener("change", e=>{ if(e.target.id==="mailDays"){ state.mailDays = +e.target.value; save("mailDays"); fetchMail(true); } });
// the email checkbox: on checks your inbox right away, off forgets everything from it
document.addEventListener("change", async e=>{
  if(e.target.id!=="mailOn") return;
  const box = e.target, msg = $("mailMsg");
  if(!box.checked){
    state.mailOn = false; state.mail = null; state.mailError = ""; await save("mailOn"); await save("mail");
    showMailState(); renderMail(); msg.textContent = "Email is off. Nothing from your inbox is kept."; return;
  }
  if(!state.tasksUrl){ box.checked = false; msg.textContent = "Set up Google sync first: paste your Web app URL above and press Save & sync, then tick this."; return; }
  if(!state.mailKey){
    box.checked = false;
    msg.textContent = "One more step: open the steps above, press Copy script, paste it over your script in script.google.com, deploy a new version and Allow Gmail. Then tick this again.";
    return;
  }
  state.mailOn = true; await save("mailOn"); showMailState(); msg.textContent = "Checking…";
  await fetchMail(true);
  if(state.mailError==="bad-key" || state.mailError==="no-key"){ state.mailOn = false; state.mailError = ""; await save("mailOn");
    msg.textContent = "Your Google script doesn't have the email part yet. Open the steps above, press Copy script, paste it over your script, deploy a new version and Allow Gmail. Then tick this again."; }
  else msg.textContent = state.mailError ? mailErrText().replace(/<[^>]+>/g,"") : `Connected ✓ Found ${state.mail.items.length} emails from the last ${state.mailDays||7} days.`;
  showMailState(); renderMail();
});

// ===== Canvas assignments (Settings → Sync → Google sync → "Also bring in my Canvas assignments") =====
// Your Google script reads Canvas's calendar feed and hands back each assignment: title, class tag, due date, notes, link.
// They show up in Coming up / the calendar / Suggestions like anything else due. ✓ Done is kept here (Canvas can't be changed).
function canvasNameMap(){ return state.canvasNames || {}; }
function canvasClass(raw){ if(!raw) return ""; const m = canvasNameMap(); return m[raw] || m[String(raw).trim()] || raw; }
const canvasSkipped = (raw)=> /^(skip|hide|none|-)$/i.test(canvasClass(raw));
// short Canvas names that don't share a word with your class (CSP = computer science) → words your class might use
const CANVAS_ALIASES = [[/^(csp|cs|apcsp|compsci|computerscience)/, ["computer", "software", "programming", "coding", "csp"]]];
// which of your Lock In classes a Canvas class is (by its name or keywords, either way round), else "Other"
function canvasSubject(raw){
  const norm = (s)=> String(s||"").toLowerCase().replace(/[^a-z0-9]/g,"");
  const keysOf = (c)=> [c.name, c.name.replace(/^ap\s+/i,""), ...(c.keys||"").split(",")].map(norm).filter(k=>k.length>=3);
  for(const name of [canvasClass(raw), raw]){
    const n = norm(name); if(n.length < 3) continue;
    for(const c of CLASSES) if(keysOf(c).some(k=>n.includes(k) || k.startsWith(n))) return c.name;
  }
  for(const name of [canvasClass(raw), raw]){
    const al = CANVAS_ALIASES.find(([rx])=>rx.test(norm(name))); if(!al) continue;
    for(const c of CLASSES) if(keysOf(c).some(k=>al[1].some(w=>k.includes(w)))) return c.name;
  }
  return "Other";
}
function canvasHints(){
  const canvasHintMemo = canvasHints.m || (canvasHints.m = {sig:null, map:new Map()});    // on the function, so it works even before this line has run
  if(!state.canvasOn || !(state.canvasItems||[]).length) return canvasHintMemo.map.size ? (canvasHintMemo.map = new Map()) : canvasHintMemo.map;
  const sig = refId(state.canvasItems)+"|"+refId(state.canvasNames)+"|"+refId(CLASSES)+"|"+CLASSES.length;
  if(canvasHintMemo.sig!==sig){
    const m = new Map();
    for(const t of state.canvasItems){ if(canvasSkipped(t.cls)) continue; const sub = canvasSubject(t.cls); if(sub!=="Other") m.set(cleanTitle(t.title).toLowerCase(), sub); }
    canvasHintMemo.sig = sig; canvasHintMemo.map = m;
  }
  return canvasHintMemo.map;
}
function canvasErrText(m){
  return m==="bad-url" ? "That doesn't look like a Canvas calendar feed link. In Canvas: Calendar → Calendar Feed (bottom right) → copy the link."
    : m==="canvas-link" ? "Canvas didn't accept that feed link. Copy it again from Canvas → Calendar → Calendar Feed."
    : /UrlFetch|permission|authoriz/i.test(m) ? "Google needs your OK for the script to reach Canvas: open your script, run it once, and press Allow."
    : scriptErrText(m);
}
let canvasBusy = false;
async function syncCanvas(force){
  if(!state.canvasOn || !state.canvasUrl || !state.tasksUrl || canvasBusy) return;
  if(!force && Date.now()-state.canvasAt < 30*60e3) return;           // Canvas's feed doesn't change minute to minute
  canvasBusy = true;
  try{
    const toTasks = gtMode() && state.canvasToTasks !== false;
    const j = await askScript({action:"getCanvas", url:state.canvasUrl, toTasks});
    const had = new Set((state.canvasItems||[]).filter(t=>t.task).map(t=>t.task.id));
    state.canvasItems = j.items || []; state.canvasAt = Date.now(); state.canvasError = "";
    if(!toTasks) for(const t of state.canvasItems) delete t.task;
    await save("canvasItems"); await save("canvasAt");
    if(state.canvasItems.some(t=>t.task && !had.has(t.task.id))) setTimeout(()=>syncTasks(true), 2000);   // new ones in Google Tasks: pick them up
  }catch(e){ state.canvasError = e.message || "error"; }
  canvasBusy = false;
  await save("canvasError"); renderAll(); showCanvasState();
}
function canvasNamesText(){ return Object.entries(canvasNameMap()).map(([k,v])=>`${k} = ${v}`).join("\n"); }
function showGtState(){
  if(typeof Phone!=="undefined") Phone.show();
  const st = $("gtState"); if(!st) return;
  $("gtToday").checked = state.gtToday !== false;
  const on = gtMode();
  st.textContent = on ? "on" : state.tasksUrl ? "update script" : ""; st.className = "pill " + (on ? "ok" : ""); st.hidden = !state.tasksUrl;
  $("gtMsg").innerHTML = !state.tasksUrl ? "Set up Google sync first (paste your Web app URL and press Save & sync)."
    : !on ? "Your Google script is the old one, so Lock In still uses the To-do calendar. Copy the script above, paste it over the old one, then <b>Deploy → Manage deployments → ✎ → New version → Deploy</b>."
    : state.gtasksError ? "Google Tasks sync issue: " + esc(state.gtasksError)
    : state.gtasksAt ? `Using Google Tasks ✓ ${(state.gtasks||[]).length} open · checked ${mailAgo(state.gtasksAt)}.` : "";
  if($("todoNote")) $("todoNote").hidden = !on;
  if($("canvasToTasks")) $("canvasToTasks").checked = state.canvasToTasks !== false;
}
function showCanvasState(){
  showGtState();
  const st = $("canvasState"); if(!st) return;
  const bad = state.canvasOn && state.canvasError;
  st.textContent = state.canvasOn ? (bad ? "needs a fix" : "on") : ""; st.className = "pill " + (state.canvasOn && !bad ? "ok" : ""); st.hidden = !state.canvasOn;
  $("canvasOn").checked = !!state.canvasOn; $("canvasOpts").hidden = !state.canvasOn;
  if(document.activeElement!==$("canvasUrl")) $("canvasUrl").value = state.canvasUrl || "";
  if(document.activeElement!==$("canvasNames")) $("canvasNames").value = canvasNamesText();
  const msg = $("canvasMsg");
  if(!state.canvasOn) msg.textContent = "";
  else if(!state.tasksUrl) msg.textContent = "Set up Google sync first (paste your Web app URL and press Save & sync).";
  else if(state.canvasError) msg.textContent = canvasErrText(state.canvasError);
  else if(state.canvasAt){ const its = (state.canvasItems||[]).filter(t=>!canvasSkipped(t.cls)), n = its.length, cls = new Set(its.map(t=>canvasClass(t.cls)).filter(Boolean));
    msg.textContent = `Connected ✓ ${n} assignment${n===1?"":"s"} from ${cls.size} class${cls.size===1?"":"es"} · checked ${mailAgo(state.canvasAt)}.`; }
  else msg.textContent = "";
}
document.addEventListener("change", async e=>{
  const id = e.target && e.target.id;
  if(id==="gtToday"){ state.gtToday = e.target.checked; await save("gtToday"); showGtState(); if(state.gtToday) await syncTasks(true); }
  if(id==="canvasToTasks"){ state.canvasToTasks = e.target.checked; await save("canvasToTasks"); if(state.canvasOn){ $("canvasMsg").textContent = "Checking Canvas…"; await syncCanvas(true); } }
  if(id==="canvasOn"){
    state.canvasOn = e.target.checked; await save("canvasOn");
    if(!state.canvasOn){ state.canvasItems = []; state.canvasAt = 0; state.canvasError = ""; await save("canvasItems"); await save("canvasAt"); await save("canvasError"); renderAll(); showCanvasState(); $("canvasMsg").textContent = "Canvas is off. Its assignments are gone from Lock In."; return; }
    showCanvasState(); $("canvasMsg").textContent = "Checking Canvas…"; await syncCanvas(true);
  }
  if(id==="canvasUrl"){
    const v = e.target.value.trim();
    if(v && !/^https:\/\/[^\/\s]+\/feeds\/calendars\/[^\/\s]+\.ics/.test(v)){ $("canvasMsg").textContent = canvasErrText("bad-url"); return; }
    state.canvasUrl = v; await save("canvasUrl"); if(v){ $("canvasMsg").textContent = "Checking Canvas…"; await syncCanvas(true); } else showCanvasState();
  }
  if(id==="canvasNames"){
    const m = {};
    for(const line of e.target.value.split(/\n/)){ const i = line.lastIndexOf("="); if(i<1) continue; const k = line.slice(0,i).trim(), v = line.slice(i+1).trim(); if(k && v) m[k] = v; }
    state.canvasNames = m; await save("canvasNames"); renderAll(); showCanvasState();
  }
});
document.addEventListener("click", e=>{ if(e.target.closest && e.target.closest("#canvasCheck")){ $("canvasMsg").textContent = "Checking Canvas…"; syncCanvas(true); } });

// ===== Asking your Google script for things that need the private key (Canvas, your phone) =====
async function askScript(body){
  if(!state.tasksUrl) throw new Error("no-sync");
  if(!state.mailKey) throw new Error("no-key");
  const r = await fetch(state.tasksUrl, {method:"POST", body:JSON.stringify({...body, key:state.mailKey}),
    headers:{"Content-Type":"text/plain;charset=utf-8"}, redirect:"follow", cache:"no-store"});
  let j; try{ j = await r.json(); }catch(e){ throw new Error("old-script"); }
  if(!j.ok) throw new Error(j.error==="unknown action" ? "old-script" : j.error || "error");
  return j;
}
function scriptErrText(m){
  return m==="no-sync" ? "Set up Google sync first (paste your Web app URL and press Save & sync)."
    : m==="no-key" || m==="bad-key" || m==="old-script" ? "Your Google script needs the new version: open Google sync's steps, press Copy script, paste it over your script, deploy a new version, and Allow what Google asks."
    : /Failed to fetch|NetworkError/i.test(m) ? "Couldn't reach your Google script (offline or blocked Wi-Fi). Try again in a bit."
    : m;
}
// ===== Default / Advanced mode (the switch at the top of Settings; Locked follows it) =====
// boot.js has what Default hides and why it's safe: it's only what shows. Everything set up in Advanced keeps working.
const simpleMode = ()=> LockInMode.isSimple();
function applyMode(){
  LockInMode.set(state.uiMode);
  applyLayout(); if(typeof SettingsUI!=="undefined") SettingsUI.mode();
}
async function setMode(m){
  if(m===state.uiMode) return;
  state.uiMode = m; await save("uiMode"); applyMode(); renderAll();
}
document.addEventListener("click", e=>{
  const b = e.target.closest && e.target.closest("[data-uimode]"); if(!b) return;
  setMode(b.dataset.uimode);
});
// the first time this version opens: Default. If you already use Lock In, say where everything went.
async function firstMode(){
  if(state.uiMode) return;
  state.uiMode = "default"; await save("uiMode");
  if(hasUserData()) toast("Lock In is in Default mode now", "Just the basics show. Everything else is still there and still running.", ()=>setMode("advanced"), "Show everything", 20000);
}

// ===== Layout (Settings → Layout): move sections around, switch off the ones you don't use =====
const SEC_NAMES = {now:"Right now", week:"This week", tasks:"Tasks", skills:"Skills", focus:"Focus", sched:"Schedule", notes:"Notes", orbit:"Space scene", cal:"Coming up", mail:"Inbox"};
const ZONE_NAMES = {top:"Top · full width", c1:"Left", c2:"Middle", c3:"Right"};
function applyLayout(){
  state.layout = LockInLayout.apply(state.layout);
  try{ localStorage.setItem("lockin-layout", JSON.stringify(state.layout)); }catch(e){}
  if(state.layout.tabsOff.includes(state.taskTab)) showTab("tasks");
}
async function setLayout(l){ state.layout = l; applyLayout(); await save("layout"); renderLayoutEd(); renderPrep(); }
const GRIP = `<svg class="lay-grip" viewBox="0 0 12 14" fill="currentColor" aria-hidden="true"><circle cx="3" cy="2" r="1.3"/><circle cx="9" cy="2" r="1.3"/><circle cx="3" cy="7" r="1.3"/><circle cx="9" cy="7" r="1.3"/><circle cx="3" cy="12" r="1.3"/><circle cx="9" cy="12" r="1.3"/></svg>`;
function renderLayoutEd(){
  const box = $("layoutEd"); if(!box) return;
  const l = LockInLayout.fix(state.layout);
  box.innerHTML = ["top","c1","c2","c3"].map(z=>`<div class="lay-zone ${z==="top"?"top":""}" data-zone="${z}"><div class="lay-zl">${ZONE_NAMES[z]}</div>`
    + l[z].map(k=>{ const on = !l.hidden.includes(k);
        const has = k==="tasks" || LockInLayout.PARTS[k], open = has && layOpen.has(k);
        return `<div class="lay-item ${on?"":"off"} ${open?"open":""}" draggable="true" data-sec="${k}" title="Drag to move">${GRIP}<span class="lay-n">${SEC_NAMES[k]}</span>`
          + (has ? `<button class="lay-more" type="button" title="${open?"Close":"Pick what shows inside"}" aria-label="What shows inside ${SEC_NAMES[k]}" aria-expanded="${open}"><svg viewBox="0 0 24 24"><path d="M6 9l6 6 6-6"/></svg></button>` : "")
          + `<input type="checkbox" class="lay-sw" ${on?"checked":""} title="${on?"Showing":"Hidden"}" aria-label="Show ${SEC_NAMES[k]}">`
          + (open ? `<div class="lay-parts" title="">${layParts(k, l)}</div>` : "") + `</div>`; }).join("")
    + `</div>`).join("");
}
// the dropdown under a section: what shows inside it
const layOpen = new Set();
function layParts(k, l){
  const sw = (attr, key, name, off)=>`<input type="checkbox" class="lay-sw" ${attr}="${key}" ${off?"":"checked"} title="${off?"Hidden":"Showing"}" aria-label="Show ${esc(name)}">`;
  if(k!=="tasks") return LockInLayout.PARTS[k].map(([key, name])=>{ const off = l.partsOff.includes(key);
    return `<div class="lay-part ${off?"off":""}"><span class="lay-n">${name}</span>${sw("data-part", key, name, off)}</div>`; }).join("");
  return `<div class="lay-part fixed"><span class="lay-n">Today's tasks</span><span class="small muted">always on</span></div>`
    + [["sugg","Suggestions"],["rem","Reminders"]].map(([t,n])=>{ const off = l.tabsOff.includes(t);
        return `<div class="lay-part ${off?"off":""}"><span class="lay-n">${n}</span>${sw("data-tab", t, n, off)}</div>`; }).join("")
    + subs().map(sb=>{ const t = "s:"+sb.id, off = l.tabsOff.includes(t);
        return `<div class="lay-part mine ${off?"off":""}" data-id="${sb.id}"><span class="lay-drag" draggable="true" title="Drag to reorder">${GRIP}</span>`
          + `<input class="lay-n ls-n" maxlength="30" value="${esc(sb.name)}" title="Click to rename" aria-label="Subsection name">`
          + `<button class="ls-x" type="button" title="Delete this subsection" aria-label="Delete ${esc(sb.name)}">✕</button>${sw("data-tab", t, sb.name, off)}</div>`; }).join("")
    + `<button id="subNew" class="lay-add" type="button">+ New subsection</button>`;
}
document.addEventListener("click", e=>{
  const b = e.target.closest && e.target.closest(".lay-more"); if(!b) return;
  const k = b.closest(".lay-item").dataset.sec; layOpen.has(k) ? layOpen.delete(k) : layOpen.add(k); renderLayoutEd();
});
// typing or dragging inside a dropdown shouldn't pick up the whole section
document.addEventListener("mousedown", e=>{
  const p = e.target.closest && e.target.closest(".lay-parts"); if(!p || e.target.closest(".lay-drag")) return;
  const it = p.closest(".lay-item"); it.draggable = false; document.addEventListener("mouseup", ()=>{ it.draggable = true; }, {once:true});
});
let layDrag = null;
document.addEventListener("dragstart", e=>{
  const it = e.target.closest && e.target.closest(".lay-item"); if(!it || e.target.closest(".lay-parts")) return;
  layDrag = it; it.classList.add("dragging"); e.dataTransfer.effectAllowed = "move"; e.dataTransfer.setData("text/plain", it.dataset.sec);
});
document.addEventListener("dragover", e=>{
  if(!layDrag) return; const z = e.target.closest && e.target.closest(".lay-zone"); if(!z) return;
  const topItem = layDrag.closest(".lay-zone").dataset.zone==="top";
  if(topItem !== (z.dataset.zone==="top")) return;              // top bars stay on top, cards stay in the columns
  e.preventDefault();
  document.querySelectorAll(".lay-zone.over").forEach(x=>{ if(x!==z) x.classList.remove("over"); }); z.classList.add("over");
  // slide it into place as you drag
  const items = [...z.querySelectorAll(".lay-item:not(.dragging)")], row = z.dataset.zone==="top";
  const after = items.find(x=>{ const r = x.getBoundingClientRect(); return row ? e.clientX < r.left + r.width/2 : e.clientY < r.top + r.height/2; });
  if(after) z.insertBefore(layDrag, after); else z.appendChild(layDrag);
});
document.addEventListener("dragend", ()=>{
  if(!layDrag) return; layDrag.classList.remove("dragging"); layDrag = null;
  document.querySelectorAll(".lay-zone.over").forEach(x=>x.classList.remove("over"));
  const l = LockInLayout.fix(state.layout);
  for(const z of ["top","c1","c2","c3"]) l[z] = [...document.querySelectorAll(`.lay-zone[data-zone="${z}"] .lay-item`)].map(x=>x.dataset.sec);
  setLayout(l);
});
document.addEventListener("change", e=>{
  if(!e.target.matches(".lay-sw") || !e.target.closest("#layoutEd")) return;
  const l = LockInLayout.fix(state.layout), on = e.target.checked, flip = (list, k)=> on ? list.filter(x=>x!==k) : [...list, k];
  if(e.target.dataset.tab) l.tabsOff = flip(l.tabsOff, e.target.dataset.tab);           // a tab inside Tasks
  else if(e.target.dataset.part) l.partsOff = flip(l.partsOff, e.target.dataset.part);  // a part inside a section
  else { const k = e.target.closest(".lay-item").dataset.sec; l.hidden = flip(l.hidden, k); }
  setLayout(l);
});
document.addEventListener("click", e=>{
  if(e.target.id!=="layoutReset") return;
  const old = state.layout; setLayout(null);
  toast("Layout reset", "Everything is back where it started.", ()=>setLayout(old));
});

// ===== Your own subsections inside Tasks: extra tabs next to Today's tasks / Suggestions / Reminders =====
// Make one in Settings → Layout → the arrow on Tasks → + New subsection. Each one is a simple
// checklist (Errands, Reading list, Packing…). Rename, reorder, hide or delete them in Settings → Layout.
const subId = ()=>"x"+Math.random().toString(36).slice(2,8);
const subs = ()=> Array.isArray(state.subs) ? state.subs : (state.subs = []);
const subOf = (tab)=> String(tab||"").startsWith("s:") ? subs().find(x=>"s:"+x.id===tab) || null : null;
let subRenaming = null;                                   // the subsection whose name box is open in the card
const saveSubs = ()=>save("subs");
function renderSubs(){
  const row = $("taskTabs"); if(!row) return;
  row.querySelectorAll(".tab.sub").forEach(b=>b.remove());
  for(const sb of subs()){
    const open = (sb.items||[]).filter(i=>!i.done).length;
    row.insertAdjacentHTML("beforeend", `<button class="tab sub ${state.taskTab==="s:"+sb.id?"on":""}" data-tab="s:${sb.id}" role="tab" title="${esc(sb.name)}"><span class="sub-n">${esc(sb.name)}</span> <span class="pill">${open||""}</span></button>`);
  }
  LockInLayout.tabs(LockInLayout.fix(state.layout));
  renderSubPanel();
}
function renderSubPanel(){
  const box = $("tabSubs"), sb = subOf(state.taskTab); if(!box || !sb) return;
  const items = sb.items || (sb.items = []), done = items.filter(i=>i.done).length;
  const list = [...items.filter(i=>!i.done), ...items.filter(i=>i.done)];
  box.innerHTML = (subRenaming===sb.id
      ? `<form class="sub-name row-c"><input id="subNameIn" maxlength="30" value="${esc(sb.name)}" placeholder="Name it, e.g. Errands" autocomplete="off"><button class="primary">Save</button></form>` : "")
    + `<form class="taskform sub-form"><div class="row-c"><input class="sub-in" placeholder="Add to ${esc(sb.name)}…" autocomplete="off"><button class="primary">Add</button></div></form>
    <ul class="tasks sub-list">${list.length ? list.map(i=>`<li class="${i.done?"done":""}" data-id="${i.id}">
      <input type="checkbox" ${i.done?"checked":""}>
      <span class="t" contenteditable="plaintext-only" spellcheck="true" title="Click to edit">${esc(i.text)}</span>
      ${i.done ? "" : `<button class="clk sub-today" title="Move to today's tasks">${ic("cal")}</button>`}
      <button class="x" title="Delete">✕</button></li>`).join("")
      : `<li class="muted small">Nothing here yet. Add anything you want to keep track of.</li>`}</ul>
    <div class="row-c sub-foot">${done ? `<button class="ghost mini sub-clear">Clear finished (${done})</button>` : ""}
      <button class="ghost mini sub-ren" style="margin-left:auto">Rename</button><button class="ghost mini sub-del">Delete</button></div>`;
}
async function newSub(fromSettings){
  const sb = {id:subId(), name:"New list", items:[]};
  state.subs = [...subs(), sb]; await saveSubs();
  if(fromSettings){
    renderSubs(); renderLayoutEd();
    layOpen.add("tasks"); renderLayoutEd();
    const ns = document.querySelectorAll("#layoutEd .ls-n"), n = ns[ns.length-1]; if(n){ n.focus(); n.select(); }
  } else {
    renderSubs(); showTab("s:"+sb.id); subRenaming = sb.id; renderSubPanel(); renderLayoutEd();
    const i = $("subNameIn"); if(i){ i.focus(); i.select(); }
  }
}
async function renameSub(id, name){
  const sb = subs().find(x=>x.id===id); name = String(name||"").trim().slice(0,30);
  if(!sb || !name || name===sb.name) return;
  sb.name = name; await saveSubs(); renderSubs();
}
async function deleteSub(id){
  const old = subs(), sb = old.find(x=>x.id===id); if(!sb) return;
  state.subs = old.filter(x=>x!==sb); await saveSubs();
  if(state.taskTab==="s:"+id) showTab("tasks");
  renderSubs(); renderLayoutEd();
  const n = (sb.items||[]).length;
  toast(`Deleted “${sb.name}”`, n ? `${n} item${n>1?"s":""} went with it.` : "", async ()=>{ state.subs = old; await saveSubs(); renderSubs(); renderLayoutEd(); });
}
$("tabSubs").addEventListener("submit", async e=>{
  e.preventDefault(); const sb = subOf(state.taskTab); if(!sb) return;
  if(e.target.matches(".sub-name")){
    subRenaming = null; await renameSub(sb.id, $("subNameIn").value); renderSubPanel(); renderLayoutEd();
    $("tabSubs").querySelector(".sub-in")?.focus(); return;
  }
  const inp = e.target.querySelector(".sub-in"), text = inp.value.trim(); if(!text) return inp.focus();
  sb.items = [...(sb.items||[]), {id:subId(), text, done:false}];
  await saveSubs(); renderSubs(); $("tabSubs").querySelector(".sub-in")?.focus();
});
$("tabSubs").addEventListener("click", async e=>{
  const sb = subOf(state.taskTab); if(!sb) return;
  if(e.target.closest(".sub-ren")){ subRenaming = sb.id; renderSubPanel(); const i = $("subNameIn"); i.focus(); i.select(); return; }
  if(e.target.closest(".sub-del")) return deleteSub(sb.id);
  if(e.target.closest(".sub-clear")){
    const old = sb.items; sb.items = old.filter(i=>!i.done); await saveSubs(); renderSubs();
    toast("Cleared", `Took the finished items out of ${esc(sb.name)}.`, async ()=>{ sb.items = old; await saveSubs(); renderSubs(); }); return;
  }
  const li = e.target.closest("li[data-id]"); if(!li) return;
  const it = (sb.items||[]).find(x=>x.id===li.dataset.id); if(!it) return;
  if(e.target.matches("input[type=checkbox]")) it.done = e.target.checked;
  else if(e.target.closest(".x")) sb.items = sb.items.filter(x=>x!==it);
  else if(e.target.closest(".sub-today")){                 // move it into Today's tasks (a time like "5-6" works here too)
    const p = parseTask(it.text), tm = {from:p.from, to:p.to}, old = sb.items;
    const t = {id:Math.random().toString(36).slice(2), text:p.text, subject:detectSubject(p.text), date:logical().dk, done:false, from:tm.from, to:tm.to};
    state.tasks.push(t); sb.items = old.filter(x=>x!==it);
    await save("tasks"); await saveSubs(); renderAll();
    toast("Moved to today", esc(p.text), async ()=>{ state.tasks = state.tasks.filter(x=>x!==t); sb.items = old; await save("tasks"); await saveSubs(); renderAll(); });
    return;
  } else return;
  await saveSubs(); renderSubs();
});
$("tabSubs").addEventListener("keydown", e=>{
  if(e.target.id==="subNameIn" && e.key==="Escape"){ e.preventDefault(); subRenaming = null; renderSubPanel(); return; }
  if(e.target.matches("li .t") && (e.key==="Enter" || e.key==="Escape")){ e.preventDefault(); if(e.key==="Escape") e.target.textContent = e.target.dataset.was ?? e.target.textContent; e.target.blur(); }
});
$("tabSubs").addEventListener("focusin", e=>{ if(e.target.matches("li .t")) e.target.dataset.was = e.target.textContent; });
$("tabSubs").addEventListener("focusout", async e=>{                     // finished editing an item's text
  if(!e.target.matches("li .t")) return;
  const sb = subOf(state.taskTab), it = sb && (sb.items||[]).find(x=>x.id===e.target.closest("li").dataset.id); if(!it) return;
  const v = e.target.textContent.replace(/\s+/g," ").trim();
  if(!v){ e.target.textContent = it.text; return; }
  if(v!==it.text){ it.text = v; await saveSubs(); }
});
// Settings → Layout → Tasks dropdown: rename, delete, reorder your subsections
document.addEventListener("change", e=>{
  if(e.target.matches("#layoutEd .lay-parts .ls-n")) renameSub(e.target.closest(".lay-part").dataset.id, e.target.value).then(()=>renderLayoutEd());
});
document.addEventListener("keydown", e=>{ if(e.target.matches && e.target.matches("#layoutEd .lay-parts .ls-n") && e.key==="Enter"){ e.preventDefault(); e.target.blur(); } });
document.addEventListener("click", e=>{
  if(!e.target.closest) return;
  if(e.target.closest("#subNew")) newSub(true);
  const x = e.target.closest("#layoutEd .lay-parts .ls-x"); if(x) deleteSub(x.closest(".lay-part").dataset.id);
});
let subDrag = null;
document.addEventListener("dragstart", e=>{
  const g = e.target.closest && e.target.closest("#layoutEd .lay-parts .lay-drag"); if(!g) return;
  subDrag = g.closest(".lay-part"); subDrag.classList.add("dragging");
  e.dataTransfer.effectAllowed = "move"; e.dataTransfer.setData("text/plain", subDrag.dataset.id);
  try{ e.dataTransfer.setDragImage(subDrag, 14, 16); }catch(err){}
});
document.addEventListener("dragover", e=>{
  if(!subDrag) return; const box = e.target.closest && e.target.closest("#layoutEd .lay-parts"); if(!box) return;
  e.preventDefault();
  const after = [...box.querySelectorAll(".lay-part.mine:not(.dragging)")].find(x=>{ const r = x.getBoundingClientRect(); return e.clientY < r.top + r.height/2; });
  box.insertBefore(subDrag, after || box.querySelector("#subNew"));
});
document.addEventListener("dragend", async ()=>{
  if(!subDrag) return; subDrag.classList.remove("dragging"); subDrag = null;
  const order = [...document.querySelectorAll("#layoutEd .lay-part.mine")].map(x=>x.dataset.id);
  state.subs = order.map(id=>subs().find(s=>s.id===id)).filter(Boolean); await saveSubs(); renderSubs();
});

function renderAll(){ bigCache = null; inPass(()=>{ try{ if(autoPlaceToday()){ passMemo.clear(); save("tasks"); } }catch(e){} renderAllRaw(); }); }
function renderAllRaw(){ try{ renderMail(); }catch(e){} try{ if(typeof renderFileNotes==="function") renderFileNotes(); }catch(e){} renderNow(); renderSchedule(); renderTasks(); try{ renderRecap(); }catch(e){} renderReminders(); renderSubs(); renderSkills(); renderUpcoming(); renderNotes(); renderWeek(); renderFocus(); if(typeof CollegeDays!=="undefined") CollegeDays.note(); }
(async function(){
  await load();
  showHints = !state.hintsSeen;
  migrateOldInstall();
  if(!state.setupDone && !Array.isArray(state.classes)) state.classes = [];     // brand-new: no preset classes, the tour adds yours
  applyClasses(); applyBg(); applyTheme(); applyMode();
  applyAccent(); applyHoleTheme();                                       // black hole colors from your saved choice
  focusSearch();
  sessionFromStorage(await store.get("session"));
  applyAccent(); renderAll(); showTab(state.taskTab);
  if(!state.setupDone) openTour();                                       // first time ever: the setup tour
  // Everything that isn't needed to type waits until the page is idle (or you start scrolling):
  // syncing with Google, the heading font, the update check.
  let lateDone = false;
  const late = ()=>{
    if(lateDone) return; lateDone = true;
    try{ if(balanceLearn()) renderAll(); }catch(e){}                    // learn from how the last week went (once a day)
    try{ topUpProjSessions(); }catch(e){}
    missSync().then(c=>{ if(c) renderAll(); }).catch(()=>{});             // mistakes you redid in Locked while no Lock In tab was open
    try{ if(autoReviewTasks()){ save("tasks"); renderAll(); } }catch(e){}   // spaced reviews that are due today go onto today's tasks
    try{ if(fixPrepTimes()){ save("tasks"); renderAll(); } }catch(e){}   // study sessions set before you get home move to when you're home
    try{ if(typeof StudyFiles!=="undefined") StudyFiles.init(); else setTimeout(()=>{ try{ StudyFiles.init(); }catch(e){} }, 1500); }catch(e){}
    try{ if(state.mailOn && (!state.mail || Date.now() - state.mail.at > 15*6e4)) fetchMail(); }catch(e){}   // email: at most every 15 minutes
    const f = document.createElement("link"); f.rel = "stylesheet";
    f.href = "https://fonts.googleapis.com/css2?family=Plus+Jakarta+Sans:wght@500;600;700&display=swap";
    document.head.appendChild(f);
    loadExtras(); checkForUpdate(); syncAll(); processCaptures(); processLocked();
    firstMode().catch(()=>{});
    try{ initPlus(); }catch(e){}
    restoreSchedFromSync().then(()=>{ backupSchedToSync(); autoBackup(); });
  };
  (window.requestIdleCallback || ((fn)=>setTimeout(fn, 800)))(late, {timeout:1500});
  window.addEventListener("scroll", late, {once:true, passive:true});
  // Tabs in the background do nothing: no clock ticks, no syncing. The tab you're looking at does the work,
  // and only one tab syncs at a time (the others just get the new data through storage).
  setInterval(()=>{ if(!document.hidden){ inPass(renderNow); tickTimer(); } }, 1000);
  setInterval(()=>{ if(document.hidden) return; let moved = 0; try{ moved = autoPlaceToday(); }catch(e){}
    if(moved){ save("tasks"); renderAll(); } else inPass(()=>{ renderSchedule(); if(!calUserMoved) renderUpcoming(); }); }, 60e3);
  setInterval(()=>{ if(!document.hidden) syncAll(); }, 3*60e3);
  document.addEventListener("visibilitychange", async ()=>{
    if(document.hidden) return;
    if(staleTab){ staleTab = false; await load(); await missSync(); applyClasses(); applyAccent(); applyTheme(); applyBg(); applyMode(); }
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
  if(on) renderOrbitBar();
});
