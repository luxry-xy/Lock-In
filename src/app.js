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
const lum = (hex)=>{ const n=parseInt(String(hex).slice(1),16); return (0.299*(n>>16&255)+0.587*(n>>8&255)+0.114*(n&255))/255; };
function setThemeVars(th){
  const t = {...THEME_DEFAULTS, ...(th||{})}, root = document.documentElement, r = root.style;
  for(const k of ["text","muted","clock","bg","card"]) r.setProperty("--"+k, t[k]);
  if(th && Object.keys(th).length) r.setProperty("--line", `color-mix(in srgb, ${t.text} 11%, ${t.card})`); else r.removeProperty("--line");
  r.background = t.bg;
  root.classList.toggle("light", lum(t.bg) > 0.6);
}

// First frame: draw the clock and put the cursor in the search bar right away (before anything else loads)
(function firstPaint(){
  const now = new Date(), txt = `${now.getHours()%12 || 12}:${pad(now.getMinutes())}`;
  try{                                                                   // no flash of the wrong colors/background
    const bg = localStorage.getItem("lockin-bg");
    if(bg==="blank") document.body.classList.add("no-art");
    const th = JSON.parse(localStorage.getItem("lockin-theme")||"{}"); setThemeVars(th);
    const w = bg==="custom" && localStorage.getItem("lockin-wall");
    if(w){ $("wallImg").style.backgroundImage = `url("${w}")`; document.body.classList.add("has-wall"); }
  }catch(e){}
  const c = $("clock"); c.dataset.t = txt;
  c.innerHTML = ClockFace.svg(txt) + `<span class="ampm">${now.getHours()<12?"AM":"PM"}</span>`;
  $("search").focus({preventScroll:true});
  requestAnimationFrame(()=>requestAnimationFrame(()=>document.body.classList.remove("boot")));
})();

let state = { tasks:[], calDone:{}, arrival:{}, templates:{}, dayPlans:{}, sleepLog:[], accent:"#7c9cff", dim:45,
              bg:"art", wall:"", wallDim:35, wallBw:false, theme:{}, googleSuggest:true, hintsSeen:false, setupDone:false,
              categories:null, homeOn:null, homeBase:960, homeDays:"weekdays", focusMin:25, notes:"", noteList:[], searchHist:[], dueItems:[], classes:null, skills:[], tasksUrl:"", gtasks:null, gtasksAt:0, gtasksError:"",
              todoUrl:"", todoCache:null, todoAt:0, todoError:"", todoDone:{},
              icalUrls:[], calCache:null, calFetchedAt:0, calError:"", recoHidden:{} };
async function load(){ for(const k of Object.keys(state)){ const v = await store.get(k); if(v!=null) state[k]=v; } }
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
function upcomingItems(all){
  const today = new Date(logical().date);
  const oldest = new Date(today); oldest.setDate(oldest.getDate()-3);
  const out = [], seen = new Set();
  if(state.todoUrl && state.todoCache) for(const e of state.todoCache){
    const d = new Date(e.start), key = "c|"+e.uid+"|"+e.start;
    if(state.todoDone[key]) continue;
    const day = new Date(d); day.setHours(0,0,0,0);
    if((state.dueItems||[]).some(x=>x.done && x.title.toLowerCase()===cleanTitle(e.title).toLowerCase() && x.date===ymd(day))) continue;
    if(!all && day < oldest) continue;
    out.push({key, uid:key, title:cleanTitle(e.title), date:d, allDay:e.allDay, src:"cal"});
    seen.add(cleanTitle(e.title).toLowerCase()+"|"+ymd(day));
  }
  for(const t of (state.dueItems||[])){                                 // things added right here in Lock In
    if(t.done) continue;
    if(seen.has(t.title.toLowerCase()+"|"+t.date)) continue;           // Google Calendar already has it — show that copy
    const [y,m,d] = t.date.split("-").map(Number);
    const dt = new Date(y, m-1, d, ...(t.time ? t.time.split(":").map(Number) : [0,0]));
    const day = new Date(y, m-1, d);
    if(!all && day < oldest) continue;
    out.push({key:"l|"+t.id, uid:"l|"+t.id, title:t.title, date:dt, allDay:!t.time, src:"local", local:t, pending:!t.synced});
    seen.add(t.title.toLowerCase()+"|"+t.date);
  }
  if(state.tasksUrl && state.gtasks) for(const t of state.gtasks){
    const key = "g|"+t.id; if(state.todoDone[key]) continue;
    const d = t.due ? dueDate(t.due) : null;
    if(d && seen.has(cleanTitle(t.title).toLowerCase()+"|"+ymd(d))) continue;
    out.push({key, uid:key, title:cleanTitle(t.title), date:d, allDay:true, src:"gt", list:t.listName, gt:t});
  }
  return out.sort((x,y)=>(x.date?x.date.getTime():9e15)-(y.date?y.date.getTime():9e15));
}
function schoolEvents(){
  return upcomingItems().filter(x=>x.date).map(x=>({uid:x.key, title:x.title, start:x.date, allDay:x.allDay}));
}
function suggestions(all){
  const {date, dk} = logical();
  const out = [];
  for(const e of schoolEvents()){
    const day = new Date(e.start); day.setHours(0,0,0,0);
    const days = Math.round((day - date)/864e5);
    const isTest = /test|quiz|exam|midterm|final|assessment/i.test(e.title);
    if(days < 0 || days > (isTest ? 10 : 7)) continue;
    const key = e.uid+"|"+dk;
    if(!all && state.recoHidden[key]) continue;
    if(!all && state.tasks.some(t=>t.date===dk && t.recoUid===e.uid)) continue;
    const subject = detectSubject(e.title), name = cleanTitle(e.title);
    const label = name;
    out.push({key, uid:e.uid, days, subject, isTest,
      text: isTest ? `Study for ${label}` : label,
      how: isTest ? (days<=1 ? "Final review: practice questions + blurt the big ideas" : "45 min active recall — blurt, then fill the gaps") : "Do the next concrete piece"});
  }
  return out.sort((a,b)=>a.days-b.days);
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
  $("recos").innerHTML = list.length ? `<h3>Suggested from your To-do calendar</h3>` + list.map(r=>{
    const when = r.days===0?"today":r.days===1?"tomorrow":`in ${r.days} days`;
    return `<div class="reco" data-key="${esc(r.key)}"><div class="grow"><div>${esc(r.text)}</div><div class="muted small">${esc(r.how)}</div></div>
      <span class="when ${r.days>3?"far":""}">${when}</span><button class="primary add">+ Add</button><button class="x" title="Not today">✕</button></div>`;
  }).join("") : "";
}
$("recos").addEventListener("click", async e=>{
  const el = e.target.closest(".reco"); if(!el) return;
  const r = suggestions().find(x=>x.key===el.dataset.key); if(!r) return;
  if(e.target.matches(".add")){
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
  $("schedule").innerHTML = blocks.length ? blocks.map(b=>{
    const cls = [b.kind, b===cur?"current":"", b.e<=mins?"past":"", b.task&&b.task.done?"done":""].join(" ");
    const q = (b.queue||[]).map(t=>`<span class="queue">→ ${esc(t.text)}</span>`).join("");
    return `<li class="${cls}"><span class="tm">${fmt(b.s)}–${fmt(b.e)}</span><span class="what">${b.kind==="task"?"📌 ":""}${esc(b.what)}${q}</span></li>`;
  }).join("") : `<li class="sched-empty"><div class="se-title">Start adding!</div>
      <div class="muted small">Build your day: study blocks, practice, breaks, whatever works for you.</div>
      <button class="primary mini" id="startAdding">+ Add your first block</button></li>`;
  const sa = $("startAdding"); if(sa) sa.onclick = ()=>{ openEditor(); if(!document.querySelector("#editRows .edit-row")) $("addRow").click(); };
  // "Got home at" slider — only if it's turned on (Settings) and it's one of its days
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
$("saveWeekly").onclick = async ()=>{ const {dk,dow}=logical(); state.templates[dow]=readRows(); delete state.dayPlans[dk]; await save("templates"); await save("dayPlans"); closeEditor(); };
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
  await save("templates"); await save("dayPlans"); closeEditor();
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
      <span class="t">${esc(t.text)}</span>
      ${t.from!=null && t.date===dk ? `<span class="tag time">${fmt(t.from)}–${fmt(t.to)}</span>`:""}
      <span class="tag">${esc(t.subject)}</span>
      ${!t.done && t.date<dk ? '<span class="tag carry">carried over</span>':''}
      <button class="x" title="Delete">✕</button>
    </li>`).join("") : hint(`No tasks yet. Be specific ("Math 4.3 #1–20", not "math"). Add a time to put it on your schedule.`);
  const open = list.filter(t=>!t.done).length;
  $("taskCount").textContent = open ? `${open} left` : (list.length ? "all done ✓" : "");
  renderCalToday(); renderRecos();
}
$("taskList").addEventListener("click", async (e)=>{
  const li = e.target.closest("li[data-id]"); if(!li) return;
  const t = state.tasks.find(x=>x.id===li.dataset.id); if(!t) return;
  if(e.target.matches("input[type=checkbox]")){ t.done = e.target.checked; t.doneOn = t.done?logical().dk:null; }
  else if(e.target.matches(".x")){ state.tasks = state.tasks.filter(x=>x!==t); }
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
function taskPreview(){
  const raw = $("taskInput").value; if(!raw.trim()){ $("taskHint").textContent = ""; return; }
  const p = parseTask(raw);
  const subj = $("taskSubject").value==="Auto" ? detectSubject(p.text) : $("taskSubject").value;
  $("taskHint").textContent = (p.from!=null ? `📌 ${fmt(p.from)}–${fmt(p.to)} on today's schedule` : "→ goes into your next free block")
    + (subj!=="Other" ? ` · ${subj}` : "");
}
$("taskInput").addEventListener("input", taskPreview);
$("taskSubject").addEventListener("change", taskPreview);
$("taskForm").addEventListener("submit", async (e)=>{
  e.preventDefault();
  const raw = $("taskInput").value.trim(); if(!raw) return;
  const p = parseTask(raw);
  const subject = $("taskSubject").value==="Auto" ? detectSubject(p.text) : $("taskSubject").value;
  state.tasks.push({id:Math.random().toString(36).slice(2), text:p.text, subject, date:logical().dk, done:false, from:p.from, to:p.to});
  $("taskInput").value=""; $("taskHint").textContent = "";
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
function calItemsByDay(){
  const map = {};
  for(const it of upcomingItems(true)){ if(!it.date) continue; const k = ymd(it.date); (map[k] = map[k] || []).push(it); }
  return map;
}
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
    const chips = its.slice(0,2).map(it=>`<span class="cal-chip ${isTestTitle(it.title)?"test":""}" title="${esc(it.title)}">${esc(it.title)}</span>`).join("")
      + (its.length>2 ? `<span class="cal-more">+${its.length-2} more</span>` : "");
    html += `<button class="${cls}" data-d="${k}"><span class="n">${dnum}</span>${chips}</button>`;
  }
  const g = $("calGrid"); g.innerHTML = html;
  if(anim){ g.classList.remove("anim-next","anim-prev"); void g.offsetWidth; g.classList.add(anim); }
  renderCalDay(byDay);
  // status line
  const bits = [];
  if(!state.todoUrl && !state.tasksUrl){ $("calStatus").innerHTML = showHints ? `<a href="#" id="connectLink">Connect your To-do calendar</a> to fill this in.` : ""; const cl = $("connectLink"); if(cl) cl.onclick = (e)=>{ e.preventDefault(); openSettings(); }; return; }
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
      + (its.length ? its.map(it=>`<li data-key="${esc(it.key)}"><span>${esc(it.title)}${it.pending ? ` <span class="tag ${state.tasksUrl?"carry":""}" title="${state.tasksUrl?"Will be added to Google Calendar the next time Lock In can reach Google":"Only in Lock In — set up Google sync in ⚙︎ to send it to Google Calendar"}">${state.tasksUrl?"⟳ not synced yet":"only here"}</span>`:""}${it.date && !it.allDay ? ` <span class="muted">· ${it.date.toLocaleTimeString([], {hour:"numeric",minute:"2-digit"})}</span>`:""}${it.list && it.list!=="My Tasks" ? ` <span class="list">· ${esc(it.list)}</span>`:""}</span><button class="chk" title="Done — hide it">✓</button></li>`).join("")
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
  calSel = c.dataset.d; renderUpcoming();
});
$("calDay").addEventListener("click", async e=>{
  if(e.target.matches(".addhere")){ $("gcalDate").value = e.target.dataset.d; $("gcalText").focus(); return; }
  if(!e.target.matches(".chk")) return;
  const li = e.target.closest("li[data-key]"); const it = upcomingItems(true).find(x=>x.key===li.dataset.key); if(!it) return;
  li.style.transition = "opacity .3s"; li.style.opacity = .3;
  if(it.src==="local"){ it.local.done = true; await save("dueItems"); }
  else { state.todoDone[it.key] = true; await save("todoDone"); }
  if(it.src==="gt"){ gtasksCall({action:"complete", list:it.gt.list, id:it.gt.id}).then(async r=>{ if(r.ok){ state.gtasks = state.gtasks.filter(x=>x!==it.gt); await save("gtasks"); } }).catch(()=>{}); }
  setTimeout(renderAll, 250);
});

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
    state.todoCache = ICal.expand(ICal.parse(text), from, to).map(e=>({uid:e.uid, title:e.title, start:e.start.getTime(), allDay:e.allDay}));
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
$("gcalDate").value = ymd(logical().date);
let toastTimer = null;
function toast(title, sub, undo){
  const t = $("toast");
  t.innerHTML = `<div><div class="tt">${esc(title)}</div><div class="ts">${sub}</div></div>` + (undo ? `<button class="ghost" id="toastUndo">Undo</button>` : "");
  t.classList.add("show");
  if(undo) $("toastUndo").onclick = ()=>{ undo(); t.classList.remove("show"); };
  clearTimeout(toastTimer); toastTimer = setTimeout(()=>t.classList.remove("show"), 4500);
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
        const r = await gtasksCall({action:"addEvent", title:t.title, date:t.date, time:t.time||null, cal:todoCalendarId()||null});
        if(r && r.ok){ t.synced = true; t.eventId = r.id; sent++; }
        else { failed++; t.syncError = (r && r.error) || "not saved"; }
      }catch(e){ failed++; t.syncError = e.message; break; }            // network blocked — try again later
    }
    if(sent || failed) await save("dueItems");
    if(sent) setTimeout(()=>syncTodo(true), 15000);
  } finally { dueSyncing = false; }
  return {sent, failed};
}

$("gcalForm").addEventListener("submit", async (e)=>{
  e.preventDefault();
  const title = $("gcalText").value.trim(); if(!title) return;
  const date = $("gcalDate").value || ymd(logical().date), time = $("gcalTime").value || null;
  const item = {id:Math.random().toString(36).slice(2), title, date, time};
  state.dueItems = [...(state.dueItems||[]), item]; await save("dueItems");
  $("gcalText").value = ""; $("gcalTime").value = "";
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
});

// ===== Sleep log =====
$("sleepBtn").onclick = async ()=>{
  const now = Date.now();
  const last = state.sleepLog[state.sleepLog.length-1];
  if(last && now-last < 30*60e3) state.sleepLog[state.sleepLog.length-1] = now; else state.sleepLog.push(now);
  await save("sleepLog");
  openSleep(`Logged ${fmt(logical(now).mins)}. Good night 🌙`);
};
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
let timer = {end:0, remaining:25*60e3, running:false};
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
  startTimer(state.focusMin);                                     // restart the countdown at the new length
  await save("focusMin");
}
function topTask(){
  const {cur} = currentBlock();
  if(cur && cur.task && !cur.task.done) return cur.task;
  if(cur && cur.queue && cur.queue.length) return cur.queue[0];
  const t = openTasks();
  return (cur && t.find(x=>x.subject===cur.subj)) || t[0] || null;
}
function applyDim(){ $("lockInner").style.filter = `brightness(${state.dim/100})`; $("dimSlider").value = state.dim; }
function openLock(){
  const {cur} = currentBlock();
  $("lockTitle").textContent = cur ? cur.what : "Focus session";
  const t = topTask(); $("lockTask").textContent = t ? "→ "+t.text : "Pick ONE thing and do only that.";
  $("lockTip").textContent = tipFor(cur && cur.subj) || tipFor(t && t.subject) || "";
  $("lockTip").style.display = $("lockTip").textContent ? "" : "none";
  applyDim();
  $("lockOverlay").classList.remove("hidden");
  document.documentElement.requestFullscreen?.().catch(()=>{});
  syncFocusSlider();
  if(!timer.running) startTimer(state.focusMin || 25);
}
function closeLock(){
  $("lockOverlay").classList.add("hidden");
  if(document.fullscreenElement) document.exitFullscreen().catch(()=>{});
  document.title = "New Tab";
}
function startTimer(min){ timer = {remaining:min*60e3, end:Date.now()+min*60e3, running:true}; $("lockPause").textContent="Pause"; document.title="New Tab"; }
function tickTimer(){
  if($("lockOverlay").classList.contains("hidden")) return;
  const ms = timer.running ? Math.max(0, timer.end-Date.now()) : timer.remaining;
  const s = Math.floor(ms/1000), hh = Math.floor(s/3600), mm = Math.floor(s/60)%60, ss = s%60;
  $("lockTimer").textContent = hh ? `${hh}:${pad(mm)}:${pad(ss)}` : `${pad(mm)}:${pad(ss)}`;
  if(timer.running && ms===0){ timer.running=false; timer.remaining=0; $("lockTimer").textContent="Break ☕"; document.title="⏰ Break time"; }
}
$("lockBtn").onclick = openLock;
$("lockExit").onclick = closeLock;
$("dimSlider").addEventListener("input", async e=>{ state.dim=+e.target.value; applyDim(); await save("dim"); });
$("focusSlider").addEventListener("input", e=>setFocusLen(+e.target.value));
$("focusSlider").addEventListener("wheel", e=>{ e.preventDefault(); setFocusLen(+$("focusSlider").value + (e.deltaY>0 ? -1 : 1)); }, {passive:false});
$("lockPause").onclick = ()=>{
  if(timer.running){ timer.remaining=Math.max(0,timer.end-Date.now()); timer.running=false; $("lockPause").textContent="Resume"; }
  else { timer.end=Date.now()+timer.remaining; timer.running=true; $("lockPause").textContent="Pause"; }
};
$("lockDone").onclick = async ()=>{
  const t = topTask(); if(t){ t.done=true; t.doneOn=logical().dk; await save("tasks"); renderAll(); }
  const n = topTask(); $("lockTask").textContent = n ? "→ "+n.text : "All tasks done. 🎉";
};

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
  else { const c = /^#[0-9a-f]{6}$/i.test(state.accent) ? state.accent : "#7c9cff"; root.setProperty("--accent",c); root.setProperty("--on-accent",onColor(c)); $("customColor").value=c; }
  $("swatches").innerHTML = (SYS_OK?`<button class="sys ${state.accent==="system"?"on":""}" data-c="system" title="Match my system accent color"></button>`:"")
    + PRESETS.map(c=>`<button style="background:${c}" class="${state.accent===c?"on":""}" data-c="${c}" title="${c}"></button>`).join("");
}
async function setAccent(c){ state.accent=c; applyAccent(); await save("accent"); }
$("swatches").addEventListener("click", e=>{ const c=e.target.dataset.c; if(c) setAccent(c); });
$("customColor").addEventListener("input", e=>setAccent(e.target.value));
// keep all open tabs in sync when you change color/tasks in one
if(hasChrome && chrome.storage.onChanged) chrome.storage.onChanged.addListener(async (ch)=>{ await load(); applyClasses(); applyAccent(); applyTheme(); if(ch.bg||ch.wall||ch.wallDim||ch.wallBw) applyBg(); renderAll(); });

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
    for(const s of g){ if(list.length >= HIST_SHOW) break; if(s.toLowerCase()!==t && !list.some(p=>p.text.toLowerCase()===s.toLowerCase())) list.push({text:s, kind:"suggest"}); }
  }
  for(const p of past){ if(list.length >= HIST_SHOW) break; if(!list.includes(p)) list.push(p); }
  renderHist(list);
}
function renderHist(list){
  list = list.map(x=> typeof x==="string" ? {text:x, kind:"past"} : x);
  histItems = list.map(x=>x.text); histSel = -1;
  const box = $("searchHist"), q = $("search").value.trim();
  if(!list.length){ closeHist(); return; }
  const mark = (h)=>{ if(!q) return esc(h); const i = h.toLowerCase().indexOf(q.toLowerCase());
    return i<0 ? esc(h) : esc(h.slice(0,i)) + "<b>"+esc(h.slice(i,i+q.length))+"</b>" + esc(h.slice(i+q.length)); };
  box.innerHTML = list.map((x,i)=>`<li role="option" data-i="${i}" class="${x.kind}"><span class="ic">${x.kind==="suggest"?"⌕":"↺"}</span><span class="t">${mark(x.text)}</span>${x.kind==="past" && (state.searchHist||[]).includes(x.text) ? `<button class="x" tabindex="-1" title="Remove from history">✕</button>` : ""}</li>`).join("");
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
$("search").addEventListener("input", ()=>{
  const q = $("search").value;
  if(!q.trim()){ histReq++; closeHist(); return; }
  clearTimeout(suggestTimer); suggestTimer = setTimeout(()=>showSuggestions(q), 90);
});
$("search").addEventListener("keydown", e=>{
  const open = !$("searchHist").classList.contains("hidden");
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
  const s = $("search"); s.focus(); s.value += text;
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
$("noteInput").addEventListener("keydown", e=>{ if(e.key==="Enter" && !e.shiftKey){ e.preventDefault(); addNote(); } });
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

// ===== Esc closes things =====
document.addEventListener("keydown", e=>{
  if(e.key!=="Escape") return;
  document.querySelectorAll(".overlay").forEach(o=>{ if(o.id!=="lockOverlay" && o.id!=="setup") o.classList.add("hidden"); });
  if(!$("lockOverlay").classList.contains("hidden")) closeLock();
});

// ===== Only clock + search at first. The rest fades in as you scroll down, fully at the bottom — and then stays =====
let revealed = false;
function reveal(){
  if(revealed) return; revealed = true;
  if(!state.hintsSeen){ state.hintsSeen = true; save("hintsSeen"); }
  const c = $("content"); c.classList.add("shown"); c.style.opacity = 1; c.style.pointerEvents = "auto";
  document.querySelector(".scroll-hint").style.opacity = 0;
  document.body.classList.remove("idle");
}
function onScroll(){
  if(revealed) return;
  const max = document.documentElement.scrollHeight - window.innerHeight;
  const p = max > 0 ? window.scrollY / max : 1;
  if(p >= 0.985){ reveal(); return; }
  const o = Math.max(0, Math.min(1, (p - 0.05) / 0.93));
  const c = $("content"); c.style.opacity = (o*o*(3-2*o)).toFixed(3);   // smooth ease
  c.style.pointerEvents = o > 0.6 ? "auto" : "none";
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
  document.body.classList.toggle("no-art", blank);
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
                          : state.bg==="custom" && !state.wall ? "Choose a picture below" : "";
  $("wallOpts").style.display = state.bg==="custom" ? "" : "none";
  $("wallThumb").src = state.wall || "";
  $("wallRemove").style.display = state.wall ? "" : "none";
  $("wallDim").value = state.wallDim??35; $("wallDimV").textContent = (state.wallDim??35)+"%";
  document.querySelectorAll("#bwSeg [data-bw]").forEach(b=>b.classList.toggle("on", (b.dataset.bw==="on") === !!state.wallBw));
}
async function setBg(v){ state.bg = v; await save("bg"); applyBg(); if(v==="custom" && !state.wall) $("wallFile").click(); }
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
$("aiWall").addEventListener("click", async e=>{
  const b = e.target.closest("[data-copy]"); if(!b) return;
  const t = $(b.dataset.copy); t.select();
  try{ await navigator.clipboard.writeText(t.value); }catch(_){ document.execCommand("copy"); }
  const old = b.textContent; b.textContent = "Copied ✓"; setTimeout(()=>b.textContent = old, 1600);
});
// scroll the mouse wheel over the Darken slider to change them
for(const id of ["wallDim"]) $(id).addEventListener("wheel", e=>{
  e.preventDefault(); const s = $(id), step = +s.step || 1;
  s.value = Math.max(+s.min, Math.min(+s.max, +s.value + (e.deltaY < 0 ? step : -step)));
  s.dispatchEvent(new Event("input")); s.dispatchEvent(new Event("change"));
}, {passive:false});

// ===== Colors =====
function applyTheme(){
  setThemeVars(state.theme);
  const t = {...THEME_DEFAULTS, ...(state.theme||{})};
  document.querySelectorAll("#themeGrid [data-t]").forEach(i=>{ i.value = t[i.dataset.t]; });
  try{ localStorage.setItem("lockin-theme", JSON.stringify(state.theme||{})); }catch(e){}
}
let themeSaveT;
$("themeGrid").addEventListener("input", e=>{
  const k = e.target.dataset.t; if(!k) return;
  state.theme = {...(state.theme||{}), [k]: e.target.value}; applyTheme();
  clearTimeout(themeSaveT); themeSaveT = setTimeout(()=>save("theme"), 300);
});
$("resetTheme").onclick = async ()=>{ state.theme = {}; await save("theme"); applyTheme(); };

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
function openSettings(section){ updateHistCount(); applySuggestToggle(); applyBg(); applyTheme(); applyHomeSettings(); renderClassRows(); renderCatRows(); $("todoUrl").value = state.todoUrl; $("tasksUrl").value = state.tasksUrl; $("icalUrls").value = state.icalUrls.join("\n"); $("settingsMsg").textContent=""; $("settings").classList.remove("hidden");
  if(typeof section==="string" && $(section)) requestAnimationFrame(()=>$(section).scrollIntoView({block:"start"})); }
$("settingsBtn").onclick = ()=>openSettings();
$("closeSettings").onclick = $("closeSettingsX").onclick = ()=>$("settings").classList.add("hidden");
$("copyScript").onclick = async ()=>{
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
function renderSkills(){
  const ae = document.activeElement;
  if(ae && ae.classList && ae.classList.contains("nt") && ae.closest("#skillList")) return;   // renaming — don't redraw under the cursor
  const {dk} = logical();
  const list = state.skills;
  $("skillList").innerHTML = list.length ? list.map(s=>{
    const on = (s.days||[]).includes(dk), streak = skillStreak(s), total = (s.days||[]).length;
    const meta = streak ? `🔥 ${streak}-day streak · ${total} day${total===1?"":"s"} total` : total ? `${total} day${total===1?"":"s"} practiced` : "Not practiced yet";
    return `<li class="note skill" data-id="${s.id}">
      <div class="sk"><div class="nt" contenteditable="plaintext-only" spellcheck="true" title="Click to rename">${esc(s.text)}</div>
        <div class="meta ${streak>=3?"hot":""}">${meta}</div></div>
      <button class="prac ghost ${on?"on":""}">${on ? "✓ Practiced today" : "Practiced today?"}</button>
      <button class="x" title="Remove skill">✕</button></li>`;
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
  else if(e.target.closest(".x")){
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
  s.text = e.target.innerText.replace(/\n/g," ").trim();
  clearTimeout(skillSaveTimer); skillSaveTimer = setTimeout(()=>save("skills"), 350);
});
$("skillList").addEventListener("keydown", e=>{ if(e.key==="Enter" && e.target.classList.contains("nt")){ e.preventDefault(); e.target.blur(); } });
$("skillList").addEventListener("focusout", async e=>{
  const li = e.target.closest(".skill"); if(!li || !e.target.classList.contains("nt")) return;
  li.classList.remove("editing");
  const s = state.skills.find(x=>x.id===li.dataset.id);
  if(s && !s.text) state.skills = state.skills.filter(x=>x!==s);
  clearTimeout(skillSaveTimer); await save("skills"); setTimeout(renderSkills, 0);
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
  $("tourSkip").style.visibility = step==="done" ? "hidden" : "visible";
  $("tourNext").textContent = step==="welcome" ? "Let's go" : step==="done" ? "Start adding!" : "Next";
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
    <p>Next, build your schedule: add blocks with a time, a name, and one of your classes or block types.</p>
    <p class="small">Tip: scroll down on any new tab to see your schedule, tasks and calendar. The ⚙︎ button has everything else.</p>`;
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
$("tourNext").onclick = ()=>{ tourReadRows(); if(TOUR_STEPS[tour.step]==="done") return finishTour(true); tour.step++; renderTour(); };
$("tourBack").onclick = ()=>{ tourReadRows(); tour.step = Math.max(0, tour.step-1); renderTour(); };
$("tourSkip").onclick = ()=>finishTour(false);

function renderAll(){ renderNow(); renderSchedule(); renderTasks(); renderSkills(); renderUpcoming(); renderNotes(); }
(async function(){
  await load();
  showHints = !state.hintsSeen;
  migrateOldInstall();
  if(!state.setupDone && !Array.isArray(state.classes)) state.classes = [];     // brand-new: no preset classes, the tour adds yours
  applyClasses(); applyBg(); applyTheme();
  focusSearch();
  // heading font loads in the background so it never slows the page down
  const f = document.createElement("link"); f.rel = "stylesheet";
  f.href = "https://fonts.googleapis.com/css2?family=Plus+Jakarta+Sans:wght@500;600;700&display=swap";
  document.head.appendChild(f);
  checkForUpdate();
  applyAccent(); renderAll();
  if(!state.setupDone) openTour();                                       // first time ever: the setup tour
  syncTodo(false); syncTasks(false); syncCalendar(false); syncDueItems();
  setInterval(()=>{ renderNow(); tickTimer(); }, 1000);
  setInterval(()=>{ renderSchedule(); if(!calUserMoved) renderUpcoming(); }, 60e3);   // calendar rolls to the new month on its own
  setInterval(()=>{ syncTodo(false); syncTasks(false); syncCalendar(false); syncDueItems(); }, 3*60e3);
})();
