// ===== Lock In on your phone =====
// Shows a copy of your planner that Lock In (in your browser) leaves in your own Google script, and sends back small
// changes, like "checked off this task". The change shows here right away, waits in `ops` until your computer has made
// it, and is only then forgotten, so nothing is lost when either side is offline. Lock In's phone.js is the other half.
// Nothing personal is in this page: your link and key come from the code you scan, and stay on this phone.
(()=>{
"use strict";
const $ = (id)=> document.getElementById(id);
const esc = (s)=> String(s??"").replace(/[&<>"']/g, c=>({"&":"&amp;","<":"&lt;",">":"&gt;",'"':"&quot;","'":"&#39;"}[c]));
const mem = {get(k, d){ try{ return JSON.parse(localStorage.getItem("li-"+k)) ?? d; }catch(e){ return d; } }, set(k, v){ try{ v==null ? localStorage.removeItem("li-"+k) : localStorage.setItem("li-"+k, JSON.stringify(v)); }catch(e){} }};
const uid = ()=> "p" + Date.now().toString(36) + Math.random().toString(36).slice(2, 9);
const pad = (n)=> String(n).padStart(2, "0");
const ymd = (d)=> `${d.getFullYear()}-${pad(d.getMonth()+1)}-${pad(d.getDate())}`;
const dOf = (k)=>{ const [y,m,d] = k.split("-").map(Number); return new Date(y, m-1, d); };
const add = (k, n)=>{ const d = dOf(k); d.setDate(d.getDate()+n); return ymd(d); };
const gap = (a, b)=> Math.round((dOf(b) - dOf(a))/864e5);
const fmt = (m)=>{ m = Math.round(m)%1440; const h = Math.floor(m/60); return `${h%12||12}:${pad(m%60)}${h>=12?"pm":"am"}`; };
const toMin = (s)=>{ const [h,m] = s.split(":").map(Number); return h*60+m; };
const len = (m)=> m < 60 ? `${m} min` : `${Math.floor(m/60)} hr${m%60 ? ` ${m%60}` : ""}`;
const dayName = (k, o)=> dOf(k).toLocaleDateString(undefined, o || {weekday:"short", month:"short", day:"numeric"});
const rel = (k)=>{ const n = gap(now().dk, k); return n===0 ? "today" : n===1 ? "tomorrow" : n===-1 ? "yesterday" : n > 0 ? `in ${n} days` : `${-n} days ago`; };
const same = (a, b)=> String(a).toLowerCase().replace(/\s+/g," ").trim()===String(b).toLowerCase().replace(/\s+/g," ").trim();
const hex = (c)=> /^#[0-9a-f]{6}$/i.test(c||"") ? c : "";
const cc = (c)=> hex(c) ? ` style="--c:${c}"` : "";
// a day in Lock In runs 4 am to 4 am, so late nights still count as today
function now(ts){ const n = ts ? new Date(ts) : new Date(); let mins = n.getHours()*60 + n.getMinutes() + n.getSeconds()/60; const d = new Date(n); d.setHours(0,0,0,0); if(mins < 240){ d.setDate(d.getDate()-1); mins += 1440; } return {dk:ymd(d), mins}; }
const dayMin = (m)=> m < 240 ? m+1440 : m;

const I = {
  tick:'<svg viewBox="0 0 24 24"><path d="M6 12.5l4 4 8-9"/></svg>', chev:'<svg viewBox="0 0 24 24"><path d="M9.5 6l6 6-6 6"/></svg>', left:'<svg viewBox="0 0 24 24"><path d="M14.5 6l-6 6 6 6"/></svg>',
  play:'<svg viewBox="0 0 24 24"><path class="fill" d="M8 5.5v13l10-6.5z"/></svg>', down:'<svg viewBox="0 0 24 24"><path d="M6 9.5l6 6 6-6"/></svg>',
  share:'<svg viewBox="0 0 24 24"><path d="M12 14.5V3.5M8.5 7L12 3.5 15.5 7"/><path d="M8 10.5H6v10h12v-10h-2"/></svg>'
};

// ----- saved on this phone -----
let link = mem.get("link", null), snap = mem.get("snap", null), snapAt = mem.get("at", 0), ops = mem.get("ops", []), sess = mem.get("sess", null);
let tab = "today", seg = "tasks", schedDay = null, calDay = null, calMonth = null, openRt = null, status = "", busy = false, sendT = 0, hello = false, out = new Set();   // out = changes on their way right now

// ----- the code you scan: #s=<script id>&k=<key> -----
function readLink(text){
  const h = String(text||"").trim().replace(/^[^#]*#/, ""); if(!h) return null;
  const q = new URLSearchParams(h), s = q.get("s"), u = q.get("u"), k = q.get("k")||"";
  const url = s && /^[\w-]{20,}$/.test(s) ? `https://script.google.com/macros/s/${s}/exec` : u && /^https:\/\/script\.google\.com\/[\w\-./]+\/exec$/.test(u) ? u : "";
  return url && /^[\w-]{20,64}$/.test(k) ? {url, key:k} : null;
}
function useLink(l){
  if(link && (link.url!==l.url || link.key!==l.key)){ snap = null; snapAt = 0; mem.set("snap", null); mem.set("at", 0); ops.forEach(o=>{ delete o.sent; }); mem.set("ops", ops); }
  link = l; mem.set("link", l); status = "";
}
function takeHash(){                                                       // the app icon keeps the link it was made from, so only read each one once
  const h = location.hash; if(!h || h===mem.get("hash", "")) return;
  const l = readLink(h); if(!l) return;
  if(link && link.url!==l.url && !confirm("This code is for a different Lock In. Switch this phone to it?")) return;
  mem.set("hash", h); useLink(l);
}

// ----- sync -----
async function sync(){
  if(!link || busy || document.hidden) return;
  if(navigator.onLine===false){ status = "off"; paintStat(); return; }
  busy = true;
  const send = ops.filter(o=>!o.sent && !(o.hold > Date.now())).slice(0, 100);
  out = new Set(send.map(o=>o.id)); paintStat();
  try{
    const r = await fetch(link.url, {method:"POST", credentials:"omit", redirect:"follow", cache:"no-store", headers:{"Content-Type":"text/plain;charset=utf-8"},
      body:JSON.stringify({action:"phoneSync", key:link.key, have:snapAt, ops:send.map(({hold, sent, ...o})=>o)})});
    const j = await r.json(); if(!j.ok) throw new Error(j.error || "?");
    for(const id of j.got||[]){ const o = ops.find(x=>x.id===id); if(o && !o.sent) o.sent = Date.now(); }
    if(j.data){ const s = await unpack(j.data); if(s && s.v===1){ snap = s; snapAt = j.at; mem.set("snap", snap); mem.set("at", snapAt); } }
    const made = new Set((snap && snap.applied)||[]);
    ops = ops.filter(o=>!made.has(o.id) && !(o.sent && snapAt - o.sent > 2*864e5)); mem.set("ops", ops);   // your computer has it: the copy shows it from now on
    status = "ok"; mem.set("okAt", Date.now());
  }catch(e){ status = /bad-phone-key/.test(e.message) ? "unlinked" : /unknown action/.test(e.message) ? "script" : "off"; }
  busy = false; out.clear(); refresh();
  if(status==="ok" && ops.some(o=>!o.sent)) soon(1500);
}
// leaving the app right after a tap: hand the change over on the way out (if it arrives twice, the ids match and it counts once)
function flush(){
  const send = ops.filter(o=>!o.sent).slice(0, 30); if(!link || !send.length) return;
  fetch(link.url, {method:"POST", credentials:"omit", keepalive:true, headers:{"Content-Type":"text/plain;charset=utf-8"}, body:JSON.stringify({action:"phoneSync", key:link.key, have:snapAt, ops:send.map(({hold, sent, ...o})=>o)})}).catch(()=>{});
}
const soon = (ms)=>{ clearTimeout(sendT); sendT = setTimeout(sync, ms); };
async function unpack(b64){
  const raw = Uint8Array.from(atob(b64), c=>c.charCodeAt(0));
  return JSON.parse(await new Response(new Blob([raw]).stream().pipeThrough(new DecompressionStream("gzip"))).text());
}
function op(k0, o, hold){
  const x = {id:uid(), at:Date.now(), k0, ...o, ...(hold ? {hold:Date.now()+hold} : {})};
  ops.push(x); mem.set("ops", ops); soon(hold ? hold + 200 : 1200); return x;
}
const drop = (id)=>{ const o = ops.find(x=>x.id===id); if(!o || o.sent || out.has(id)) return false; ops = ops.filter(x=>x!==o); mem.set("ops", ops); return true; };
// on/off things: changing your mind before it went out just cancels it
function flip(k0, o, on){
  const prev = ops.filter(x=>x.k0===k0 && x.i===o.i && x.t===o.t && x.d===o.d).pop();
  if(prev && prev.on!==on && drop(prev.id)) return;
  op(k0, {...o, on});
}

// ----- what's on screen: the copy, plus your changes that your computer hasn't made yet -----
function view(){
  const s = snap ? structuredClone(snap) : {tasks:[], sched:{}, routines:[], due:[], tests:[], notes:[], rems:[], lists:[], easy:5, focus:25};
  const {dk} = now();
  if(s.dk!==dk) s.tasks = s.tasks.filter(t=>!t.x);                            // a new day started since that copy: yesterday's finished tasks are gone
  const T = (i)=> s.tasks.find(t=>t.i===i), L = (l)=> s.lists.find(x=>x.i===l) || {items:[]};
  const made = new Set(s.applied||[]);
  for(const o of ops) if(!made.has(o.id)) switch(o.k0){
    case "task.add": if(!T(o.i)) s.tasks.push({i:o.i, t:o.t, s:"", d:now(o.at).dk, f:o.m ?? null, o:o.m!=null ? o.m+60 : null, x:false, p:"", neu:1}); break;
    case "task.done": { const t = T(o.i); if(t) t.x = o.on; break; }
    case "task.del": s.tasks = s.tasks.filter(t=>t.i!==o.i); break;
    case "task.step": { const t = T(o.i); if(t) t.p = o.t; break; }
    case "due.add": s.due.push({k:"l|"+o.i, t:o.t, d:o.d, m:o.m ?? null, q:/test|quiz|exam|midterm|final/i.test(o.t) ? 1 : 0}); break;
    case "due.done": s.due = s.due.filter(x=>x.k!==o.k); break;
    case "test.done": s.tests = s.tests.filter(x=>x.u!==o.u); s.due = s.due.filter(x=>x.k!==o.u); break;
    case "note.add": s.notes.unshift({i:o.i, t:o.t, a:o.at}); break;
    case "note.edit": { const n = s.notes.find(x=>x.i===o.i); if(n){ n.t = o.t; n.a = o.at; } break; }
    case "note.del": s.notes = s.notes.filter(x=>x.i!==o.i); break;
    case "rem.add": s.rems.push({i:o.i, t:o.t, d:o.d, h:o.h||"", r:o.r, x:[]}); break;
    case "rem.done": { const r = s.rems.find(x=>x.i===o.i); if(r) r.x = r.x.filter(d=>d!==o.d).concat(o.on ? [o.d] : []); break; }
    case "rem.del": s.rems = s.rems.filter(x=>x.i!==o.i); break;
    case "rt.done": { const r = s.routines.find(x=>x.i===o.i); if(r){ const l = (r.done[o.d]||[]).filter(x=>x!==o.t); r.done[o.d] = o.on ? [...l, o.t] : l; } break; }
    case "list.add": L(o.l).items.push({i:o.i, t:o.t, x:false}); break;
    case "list.done": { const it = L(o.l).items.find(x=>x.i===o.i); if(it) it.x = o.on; break; }
    case "list.del": { const l = L(o.l); l.items = l.items.filter(x=>x.i!==o.i); break; }
  }
  return s;
}
let V = null;
const byTime = (a, b)=> (a.f ?? 9999) - (b.f ?? 9999);
const todays = ()=>{ const {dk} = now(); return V.tasks.filter(t=>t.d<=dk || t.x).sort((a,b)=>(a.x-b.x) || (a.d<dk) - (b.d<dk) || byTime(a,b)); };
const taskOf = (i)=> V.tasks.find(t=>t.i===i);
const occurs = (r, k)=>{ if(!r.d || k < r.d) return false; const w = dOf(k).getDay(); return r.r==="daily" || (r.r==="weekdays" ? w>=1 && w<=5 : r.r==="weekly" ? dOf(r.d).getDay()===w : k===r.d); };
function blocks(k){                                                          // the schedule for a day, with things you deleted taken out and new timed tasks put in
  const {dk} = now(), list = (V.sched[k]||[]).filter(b=>!b.t || taskOf(b.t)), have = new Set(list.map(b=>b.t));
  for(const t of V.tasks) if(t.neu && t.f!=null && t.d===k && !have.has(t.i)) list.push({s:dayMin(t.f), e:dayMin(t.f)+60, w:t.t, k:"task", t:t.i, c:""});
  return list.sort((a,b)=>a.s-b.s).map(b=>({...b, done:!!(b.t && (taskOf(b.t)||{}).x), today:k===dk}));
}
const STUDY = new Set(["heavy","medium","easy","club","task"]);
function right(){
  const {dk, mins} = now(), bl = blocks(dk), cur = bl.filter(b=>mins>=b.s && mins<b.e).pop() || null, next = bl.find(b=>b.s>mins && !b.done) || null;
  const open = todays().filter(t=>!t.x && !t.w);
  let t = null;
  if(cur && !cur.done && STUDY.has(cur.k)) t = cur.t ? taskOf(cur.t) : (cur.q||[]).map(taskOf).find(x=>x && !x.x) || open[0] || null;
  else if(!cur || cur.done) t = open[0] || null;
  return {cur, next, t, mins, open};
}

// ----- drawing -----
const ck = (a, on, c, label)=> `<button class="ck${on?" on":""}" data-a="${a}" role="checkbox" aria-checked="${!!on}" aria-label="${esc(label)}"${cc(c)}><i>${I.tick}</i></button>`;
const taskRow = (t)=>{ const {dk} = now();
  return `<li class="row${t.x?" done":""}" data-i="${esc(t.i)}"${cc(t.c)}>${ck("task", t.x, t.c, t.t)}<button class="bd" data-a="open"><span class="tx">${esc(t.t)}</span>${t.x ? "" : `<span class="meta">${t.f!=null && t.d===dk ? `<span class="tag time">${fmt(t.f)}</span>` : ""}${t.s && t.s!=="Other" ? `<span class="tag cls">${esc(t.s)}</span>` : ""}${t.w ? `<span class="tag">can wait till ${esc(dayName(t.w,{weekday:"short"}))}</span>` : t.d<dk ? `<span class="tag">from ${esc(dayName(t.d,{weekday:"short"}))}</span>` : ""}</span>`}</button></li>`; };
function drawToday(){
  const {cur, next, t, mins} = right(), d = new Date(), {dk} = now();
  let title, meta = "", bar = "";
  if(cur){ title = cur.w; meta = cur.done ? "Done. Nice." : `${fmt(cur.s)} – ${fmt(cur.e)} · ${Math.max(1, Math.ceil(cur.e-mins))} min left`; bar = `<div class="pbar"><i style="width:${Math.round((mins-cur.s)/(cur.e-cur.s)*100)}%"></i></div>`; }
  else if(t){ title = next ? "Open time" : "Next up"; meta = `Next task: ${t.t}`; }
  else { title = todays().length ? "All done for today" : "Nothing planned right now"; meta = todays().length ? "Everything's checked off." : "Add a task, or enjoy the free time."; }
  const easy = V.easy || 0;
  const step = t && easy && !sess ? `<div class="step"><button class="st" data-a="open" data-t="${esc(t.i)}"><span>${cur && cur.t===t.i ? "First step" : esc(t.t)}</span><b>${esc(t.p || "Open it and do the smallest piece")}</b></button><button class="btn pri" data-a="easy" data-t="${esc(t.i)}">${I.play} Just ${easy} min</button></div>` : "";
  const rems = V.rems.filter(r=>occurs(r, dk)), remLeft = rems.filter(r=>!r.x.includes(dk)).length, tl = todays(), left = tl.filter(x=>!x.x).length;
  const segs = [["tasks","Tasks",left],["rem","Reminders",remLeft], ...V.lists.map(l=>["l:"+l.i, l.n, l.items.filter(x=>!x.x).length])];
  if(!segs.some(x=>x[0]===seg)) seg = "tasks";
  let body = "";
  if(seg==="tasks") body = `<ul>${tl.map(taskRow).join("")}</ul>` + (tl.length ? "" : `<div class="empty">No tasks for today. Tap + to add one, like “math hw 5-6”.</div>`);
  else if(seg==="rem"){
    const row = (r, on)=>`<li class="row${on && r.x.includes(dk)?" done":""}" data-i="${esc(r.i)}">${on ? ck("rem", r.x.includes(dk), "", r.t) : ""}<button class="bd" data-a="openrem"><span class="tx">${esc(r.t)}</span><span class="meta"><span class="tag">${esc(remWhen(r))}</span></span></button></li>`;
    const later = V.rems.filter(r=>!occurs(r, dk)).sort((a,b)=>a.d<b.d?-1:1);
    body = `<ul>${rems.map(r=>row(r,true)).join("")}</ul>` + (rems.length ? "" : `<div class="empty">Nothing to remember today.</div>`) + (later.length ? `<div class="sub">Coming up</div><ul>${later.map(r=>row(r,false)).join("")}</ul>` : "");
  } else {
    const l = V.lists.find(x=>"l:"+x.i===seg);
    body = `<form class="quick" data-f="list"><input placeholder="Add to ${esc(l.n)}" autocomplete="off" enterkeyhint="done" maxlength="300"><button class="btn">Add</button></form><ul>${[...l.items].sort((a,b)=>a.x-b.x).map(x=>`<li class="row${x.x?" done":""}" data-i="${esc(x.i)}">${ck("item", x.x, "", x.t)}<span class="bd"><span class="tx">${esc(x.t)}</span></span><button class="more" data-a="delitem" aria-label="Delete ${esc(x.t)}"><svg viewBox="0 0 24 24"><path d="M7 7l10 10M17 7L7 17"/></svg></button></li>`).join("")}</ul>`;
  }
  return `<div class="head"><div><div class="clock">${clock(d)}</div><div class="date">${esc(d.toLocaleDateString(undefined,{weekday:"long", month:"long", day:"numeric"}))}</div></div>${stat()}</div>
    <section class="card now"><div class="now-l">RIGHT NOW</div><div class="now-t">${esc(title)}</div><div class="now-m">${esc(meta)}</div>${bar}${step}${next ? `<div class="next">Next: ${esc(next.w)} at ${fmt(next.s)}</div>` : ""}</section>
    <div class="seg" role="tablist">${segs.map(([k,n,c])=>`<button role="tab" data-a="seg" data-k="${esc(k)}" class="${k===seg?"on":""}" aria-selected="${k===seg}">${esc(n)}${c ? `<em>${c}</em>` : ""}</button>`).join("")}</div>
    <section class="card" style="padding-top:6px;padding-bottom:6px">${body}</section>`;
}
const clock = (d)=> ClockFace.svg(`${d.getHours()%12||12}:${pad(d.getMinutes())}`) + `<small>${d.getHours()<12?"AM":"PM"}</small>`;
const remWhen = (r)=>{ const t = r.h ? ` · ${fmt(toMin(r.h))}` : ""; return (r.r==="daily" ? "Every day" : r.r==="weekdays" ? "Weekdays" : r.r==="weekly" ? `Every ${dayName(r.d,{weekday:"long"})}` : occurs(r, now().dk) ? "Today" : dayName(r.d)) + t; };
function drawSched(){
  const {dk, mins} = now(); if(!schedDay || schedDay < dk) schedDay = dk;
  const strip = Array.from({length:14}, (_, i)=>add(dk, i)).map(k=>{ const its = V.due.filter(x=>x.d<=k && (x.e||x.d)>=k), dot = its.some(x=>x.q) ? "test" : its.length ? "due" : "";
    return `<button data-a="sday" data-k="${k}" class="${k===schedDay?"on":""}">${k===dk ? "Today" : esc(dayName(k,{weekday:"short"}))}<b>${dOf(k).getDate()}</b><i class="dot ${dot}"></i></button>`; }).join("");
  const today = schedDay===dk, bl = blocks(schedDay), due = V.due.filter(x=>x.d<=schedDay && (x.e||x.d)>=schedDay);
  const rows = bl.map(b=>{
    const rt = b.r && V.routines.find(r=>r.i===b.r), did = rt ? rt.done[schedDay]||[] : [], q = (b.q||[]).map(taskOf).filter(t=>t && !t.x);
    const cls = `blk ${esc(b.k)}${today && b.e<=mins ? " past" : ""}${today && mins>=b.s && mins<b.e ? " cur" : ""}${b.done?" done":""}`;
    return `<li><div class="${cls}"${cc(b.c)}><span class="tm">${fmt(b.s)}<small>${len(b.e-b.s)}</small></span><${rt||b.t?"button":"div"} class="wh" ${rt ? `data-a="rt" data-k="${esc(b.r+b.s)}" aria-expanded="${openRt===b.r+b.s}"` : b.t ? `data-a="open" data-t="${esc(b.t)}"` : ""}><b>${esc(b.w)}</b>${rt ? `<span class="do">${did.length} of ${rt.items.length} done</span>` : q.length ? `<span class="do">Do: ${esc(q.map(t=>t.t).join(", "))}</span>` : ""}</${rt||b.t?"button":"div"}>${b.t ? `<span class="ckw" data-i="${esc(b.t)}">${ck("task", b.done, b.c, b.w)}</span>` : ""}</div>${
      rt && openRt===b.r+b.s ? `<ul class="rt">${rt.items.map(x=>`<li class="row${did.includes(x)?" done":""}">${today ? `<span data-r="${esc(rt.i)}" data-x="${esc(x)}" style="display:contents">${ck("rti", did.includes(x), "", x)}</span>` : ""}<span class="bd"><span class="tx">${esc(x)}</span></span></li>`).join("")}</ul>` : ""}</li>`; }).join("");
  return `<div class="title">Schedule${stat()}</div><div class="days">${strip}</div>
    ${due.length ? `<div class="meta" style="margin:0 2px 12px">${due.slice(0,6).map(x=>`<span class="tag ${x.q?"test":"time"}">${x.q?"":"Due: "}${esc(x.t)}</span>`).join("")}</div>` : ""}
    <section class="card" style="padding:8px">${rows ? `<ul>${rows}</ul>` : `<div class="empty" style="padding:14px 12px">${V.sched[schedDay] ? `Nothing scheduled ${today?"today":"this day"}.` : "This day isn't here yet. Open Lock In on your computer to fill it in."}</div>`}</section>`;
}
function drawCal(){
  const {dk} = now(); if(!calDay) calDay = dk; if(!calMonth) calMonth = calDay.slice(0,7);
  const first = dOf(calMonth+"-01"), start = add(calMonth+"-01", -((first.getDay()+6)%7)), end = new Date(first.getFullYear(), first.getMonth()+1, 0), n = Math.ceil((gap(start, ymd(end))+1)/7)*7;
  const on = (k)=> V.due.filter(x=>x.d<=k && (x.e||x.d)>=k), tasksOn = (k)=> V.tasks.filter(t=>t.d===k && !t.x && !on(k).some(x=>same(x.t, t.t))).sort(byTime);
  const cells = Array.from({length:n}, (_, i)=>add(start, i)).map(k=>{ const its = on(k), test = its.some(x=>x.q), due = its.some(x=>!x.q) || (k>=dk && tasksOn(k).length);
    return `<button data-a="day" data-k="${k}" class="${k.slice(0,7)!==calMonth?"out ":""}${k===dk?"td ":""}${k===calDay?"on":""}" aria-label="${esc(dayName(k,{weekday:"long",month:"long",day:"numeric"}))}${its.length?`, ${its.length} due`:""}"><b>${dOf(k).getDate()}</b><i class="dots">${test?'<i class="dot test"></i>':""}${due?'<i class="dot due"></i>':""}</i></button>`; }).join("");
  const its = on(calDay).sort((a,b)=>(b.q||0)-(a.q||0) || (a.m??-1)-(b.m??-1)), tk = calDay>=dk ? tasksOn(calDay) : [];
  const dueRow = (x)=>`<li class="row" data-k="${esc(x.k)}"${cc(x.c)}>${ck(x.q ? "testdone" : "due", false, x.c, x.t)}<button class="bd" data-a="opendue"><span class="tx">${esc(x.t)}</span>${x.q || x.m!=null || x.e ? `<span class="meta">${x.q?'<span class="tag test">Test</span>':""}${x.m!=null?`<span class="tag time">${fmt(x.m)}</span>`:""}${x.e?`<span class="tag">till ${esc(dayName(x.e,{month:"short",day:"numeric"}))}</span>`:""}</span>` : ""}</button></li>`;
  const tests = V.tests.map(e=>`<li class="row" data-u="${esc(e.u)}"${cc(e.c)}><button class="bd" data-a="opentest"><span class="tx">${esc(e.n)}</span><span class="meta"><span class="tag ${gap(dk,e.d)<=3?"test":""}">${esc(dayName(e.d))} · ${rel(e.d)}</span>${e.s ? `<span class="tag">${e.x} of ${e.s} study sessions</span>` : ""}</span></button><span class="more">${I.chev}</span></li>`).join("");
  return `<div class="title">Coming up${stat()}</div>
    <section class="card" id="calCard"><div class="cal-h"><b>${esc(first.toLocaleDateString(undefined,{month:"long"}))}<em>${first.getFullYear()}</em></b><div>${calMonth!==dk.slice(0,7) || calDay!==dk ? `<button class="td" data-a="caltoday">Today</button>` : ""}<button data-a="mon" data-n="-1" aria-label="Month before">${I.left}</button><button data-a="mon" data-n="1" aria-label="Next month">${I.chev}</button></div></div>
      <div class="grid">${["M","T","W","T","F","S","S"].map(x=>`<span>${x}</span>`).join("")}${cells}</div></section>
    <section class="card"><div class="day-h"><h2>${esc(calDay===dk ? "Today" : dayName(calDay,{weekday:"long",month:"short",day:"numeric"}))}</h2><button data-a="addday">+ Add on this day</button></div><ul>${its.map(dueRow).join("")}${tk.map(taskRow).join("")}</ul>${its.length||tk.length ? "" : `<div class="empty" style="padding-top:4px">Nothing due.</div>`}</section>
    <section class="card"><h2>Tests</h2>${tests ? `<ul style="margin-top:4px">${tests}</ul>` : `<div class="empty">No tests coming up. Add one with + and put “test” or “quiz” in the name.</div>`}</section>`;
}
const noteWhen = (a)=>{ const d = new Date(a), k = ymd(d); return `${k===ymd(new Date()) ? "Today" : d.toLocaleDateString(undefined,{month:"short",day:"numeric"})}, ${d.toLocaleTimeString([],{hour:"numeric",minute:"2-digit"})}`; };
const drawNotes = ()=> `<div class="title">Notes${stat()}</div><button class="btn wide" data-a="newnote" style="margin-bottom:14px">Write a note</button>
  ${V.notes.map(n=>`<button class="card note" data-a="opennote" data-i="${esc(n.i)}">${esc(n.t)}<small>${esc(noteWhen(n.a))}</small></button>`).join("") || `<div class="empty" style="text-align:center">No notes yet. Jot down anything you don't want to forget.</div>`}`;

// ----- the little sync label -----
const ago = (t)=>{ const m = Math.round((Date.now()-t)/6e4); return m<1 ? "just now" : m<60 ? `${m} min ago` : m<1440 ? `${Math.round(m/60)} hr ago` : `${Math.round(m/1440)} day${m<2160?"":"s"} ago`; };
function statNow(){
  const n = ops.length;
  if(status==="unlinked") return ["bad","Not linked"]; if(status==="script") return ["bad","Needs a fix"];
  if(status==="off") return ["wait", n ? `Offline · ${n} waiting` : "Offline"];
  if(busy) return ["busy", n ? `${n} waiting` : "Syncing"];
  return n ? ["wait", `${n} waiting`] : ["", "Synced"];
}
const stat = ()=>{ const [c, t] = statNow(); return `<button class="stat ${c}" data-a="stat"><i></i><span>${esc(t)}</span></button>`; };
const paintStat = ()=>{ const el = document.querySelector(".stat"); if(el){ const [c, t] = statNow(); el.className = "stat "+c; el.lastElementChild.textContent = t; } };

// ----- setup screens -----
const isApp = ()=> navigator.standalone===true || matchMedia("(display-mode: standalone)").matches;
const isPhone = /iPhone|iPad|iPod/.test(navigator.userAgent) || (navigator.platform==="MacIntel" && navigator.maxTouchPoints > 1);
const drawHello = ()=> !link ? `<div class="hello"><img class="logo" src="icon-180.png" alt=""><h1>Lock In on your phone</h1><p>First, link it to Lock In on your computer.</p>
    <ol><li><span>On your computer, open Lock In → <b>Settings</b> → <b>Sync</b> → <b>Lock In on your phone</b>.</span></li><li><span>Press <b>Link my phone</b> and scan the code, or copy the link and paste it here.</span></li></ol>
    <form data-f="link"><input id="linkIn" placeholder="Paste the setup link" autocomplete="off" autocapitalize="off" spellcheck="false"><button class="btn pri wide" style="margin-top:10px">Link this phone</button><p id="linkMsg" class="small" style="margin-top:10px"></p></form></div>`
  : `<div class="hello"><img class="logo" src="icon-180.png" alt=""><h1>One more step: make it an app</h1><p>Then it opens from its own icon, full screen.</p>
    <ol><li><span>Tap ${I.share} <b>Share</b> in Safari. (If you don't see it, tap the <b>•••</b> button first.)</span></li><li><span>Scroll down and tap <b>Add to Home Screen</b>, then <b>Add</b>.</span></li><li><span>Open <b>Lock In</b> from your Home Screen. It's already linked.</span></li></ol>
    <button class="link" data-a="here">Use it here in Safari for now</button></div>`;

// ----- put it on the page -----
function look(){
  const l = (snap && snap.look) || {}, light = l.mode==="light" || (l.mode==="auto" && matchMedia("(prefers-color-scheme: light)").matches), root = document.documentElement;
  const th = {...(light ? {text:"#1b1e25",muted:"#5f6674",clock:"#17191e",bg:"#f3f4f7",card:"#ffffff"} : {text:"#e8eaf0",muted:"#8b91a1",clock:"#f4f4f4",bg:"#0f1115",card:"#171a21"})};
  for(const k in th) th[k] = hex(((light ? l.light : l.dark)||{})[k]) || th[k];
  for(const k in th) root.style.setProperty("--"+k, th[k]);
  const lum = (c)=>{ const n = parseInt(c.slice(1),16); return (0.299*(n>>16&255)+0.587*(n>>8&255)+0.114*(n&255))/255; };
  root.style.setProperty("--line", `color-mix(in srgb, ${th.text} ${light?13:11}%, ${th.card})`);
  const a = hex(l.accent); if(a){ root.style.setProperty("--accent", a); root.style.setProperty("--on-accent", lum(a) > .5 ? "#0b0d12" : "#ffffff"); }
  root.classList.toggle("light", lum(th.bg) > .6);
  document.querySelector('meta[name="theme-color"]').content = th.bg;
}
let lastHtml = "";
function draw(force){
  const setup = !link || (!isApp() && isPhone && !hello);
  $("tabs").hidden = setup;
  if(setup){ if(lastHtml!=="setup"+!!link){ $("view").innerHTML = drawHello(); lastHtml = "setup"+!!link; } return; }
  V = view();
  const h = !snap && !ops.length ? `<div class="title">Lock In${stat()}</div><div class="empty">${status==="unlinked" ? "This phone isn't linked anymore. On your computer, open Settings → Sync → Lock In on your phone and scan the new code." : status==="script" ? "Your Google script needs the new version. Open Settings → Sync on your computer." : status==="off" ? "Can't reach Google right now. It'll keep trying." : "Getting your planner. If this stays empty, open a Lock In tab on your computer."}</div>`
    : {today:drawToday, sched:drawSched, cal:drawCal, notes:drawNotes}[tab]();
  document.querySelectorAll("#tabs [data-tab]").forEach(b=>{ const on = b.dataset.tab===tab; b.classList.toggle("on", on); on ? b.setAttribute("aria-current","page") : b.removeAttribute("aria-current"); });
  if(h===lastHtml && !force) return;
  const ds = $("view").querySelector(".days"), sg = $("view").querySelector(".seg"), dx = ds && ds.scrollLeft, sx = sg && sg.scrollLeft;
  $("view").innerHTML = h; lastHtml = h;
  const d2 = $("view").querySelector(".days"), s2 = $("view").querySelector(".seg"); if(d2 && dx) d2.scrollLeft = dx; if(s2 && sx) s2.scrollLeft = sx;
}
const typing = ()=>{ const a = document.activeElement; return a && $("view").contains(a) && a.matches("input,textarea"); };
function refresh(){ look(); if(typing()) paintStat(); else draw(); }          // never redraw a box you're typing in

// ----- sheets -----
let sheetFrom = null;
function sheet(html, focus){
  if($("sheet").hidden) sheetFrom = document.activeElement;
  $("sheet").innerHTML = html; $("sheet").hidden = $("shade").hidden = false; $("sheet").scrollTop = 0;
  const f = focus && $("sheet").querySelector(focus); if(f) f.focus({preventScroll:true});      // right in the tap, or iPhone won't open the keyboard
  requestAnimationFrame(()=>{ $("sheet").classList.add("in"); $("shade").classList.add("in"); });
}
function closeSheet(){
  if($("sheet").hidden) return; if($("sheet").contains(document.activeElement)) document.activeElement.blur();
  $("sheet").classList.remove("in"); $("shade").classList.remove("in"); const h = $("sheet").innerHTML;
  setTimeout(()=>{ if($("sheet").innerHTML===h && !$("sheet").classList.contains("in")){ $("sheet").hidden = $("shade").hidden = true; $("sheet").innerHTML = ""; } }, 260);
  if(sheetFrom && sheetFrom.isConnected) sheetFrom.focus({preventScroll:true});
}
let form = null;
function addSheet(o){ form = {kind:"task", when:"today", rep:"allday", ...o}; drawAdd(true); }
function drawAdd(first){
  const f = form, tx = first ? (f.text||"") : $("addText").value, day = f.day || now().dk, tm = first ? "" : ($("addTime") ? $("addTime").value : f.time||"");
  const pick = (k, opts)=> `<div class="pick">${opts.map(([v,l])=>`<button type="button" data-a="pick" data-k="${k}" data-v="${v}" class="${f[k]===v?"on":""}" aria-pressed="${f[k]===v}">${l}</button>`).join("")}</div>`;
  const dateF = `<div class="two" style="margin-top:10px">${f.when==="day" ? `<div><label class="small muted" for="addDay">Day</label><input type="date" id="addDay" value="${day}" min="${now().dk}"></div>` : ""}<div><label class="small muted" for="addTime">Time (optional)</label><input type="time" id="addTime" value="${esc(tm)}"></div></div>`;
  const html = `<form data-f="add">${pick("kind", [["task","Task"],["rem","Reminder"],["note","Note"]])}
    <div class="fld">${f.kind==="note" ? `<textarea id="addText" placeholder="Write a note" maxlength="6000">${esc(tx)}</textarea>` : `<input id="addText" placeholder="${f.kind==="rem" ? "What should you remember?" : "What do you need to do?"}" value="${esc(tx)}" autocomplete="off" enterkeyhint="done" maxlength="300">`}</div>
    ${f.kind==="note" ? "" : `<div class="fld">${pick("when", [["today","Today"],["tmrw","Tomorrow"],["day","Pick a day"]])}${dateF}</div>`}
    ${f.kind==="rem" ? `<div class="fld"><label>Repeat</label>${pick("rep", [["allday","Just that day"],["daily","Every day"],["weekdays","Weekdays"],["weekly","Weekly"]])}</div>` : ""}
    <div class="acts"><button type="button" class="btn" data-a="close">Cancel</button><button class="btn pri">Add</button></div></form>`;
  if(first) sheet(html, "#addText"); else { const had = document.activeElement && document.activeElement.id==="addText"; $("sheet").innerHTML = html; if(had || f.refocus) $("addText").focus({preventScroll:true}); }
}
function submitAdd(){
  const f = form, t = $("addText").value.trim(); if(!t) return $("addText").focus();
  if(f.kind==="note"){ op("note.add", {i:uid(), t}); closeSheet(); toast("Note saved"); return draw(); }
  const {dk} = now(), d = f.when==="tmrw" ? add(dk,1) : f.when==="day" ? ($("addDay").value || dk) : dk, tv = $("addTime").value;
  if(f.kind==="rem"){ op("rem.add", {i:uid(), t, d, h:tv, r:f.rep}); toast("Reminder added"); }
  else if(d===dk){ op("task.add", {i:uid(), t, m:tv ? dayMin(toMin(tv)) : null}); toast("Added to today"); }
  else { op("due.add", {i:uid(), t, d, m:tv ? toMin(tv) : null}); toast(`Added for ${dayName(d)}`); }
  closeSheet(); draw();
}
function taskSheet(t){
  if(!t) return; const {dk} = now(), easy = V.easy||0;
  sheet(`<div class="sh-t">${esc(t.t)}</div><div class="meta"${cc(t.c)}>${t.f!=null ? `<span class="tag time">${t.d===dk?"":esc(dayName(t.d))+", "}${fmt(t.f)} – ${fmt(t.o)}</span>` : t.d!==dk ? `<span class="tag">${esc(dayName(t.d))}</span>` : ""}${t.s && t.s!=="Other" ? `<span class="tag cls">${esc(t.s)}</span>` : ""}</div>
    ${t.n ? `<div class="sh-n">${esc(t.n)}</div>` : ""}
    ${!t.x && easy ? `<form class="fld" data-f="step" data-t="${esc(t.i)}"><label for="stepIn">First small step</label><input id="stepIn" value="${esc(t.p||"")}" placeholder="What's the first small thing?" maxlength="120" enterkeyhint="done" autocomplete="off"></form><button class="btn pri wide" style="margin-top:12px" data-a="easy" data-t="${esc(t.i)}">${I.play} Just ${easy} min</button>` : ""}
    <div class="acts"><button class="btn bad" data-a="deltask" data-t="${esc(t.i)}">Delete</button><button class="btn" data-a="donetask" data-t="${esc(t.i)}">${t.x ? "Not done yet" : "Done"}</button></div>`);
}
const noteSheet = (n)=> sheet(`<form data-f="note" data-i="${esc(n.i)}"><textarea id="noteIn" rows="8" maxlength="6000" aria-label="Note">${esc(n.t)}</textarea><div class="acts"><button type="button" class="btn bad" data-a="delnote" data-i="${esc(n.i)}">Delete</button><button class="btn pri">Save</button></div></form>`);
function statSheet(){
  const seen = snap && snapAt ? `Your computer last updated this ${ago(snapAt)}.` : "Nothing from your computer yet.", n = ops.length, sent = ops.filter(o=>o.sent).length;
  const text = status==="unlinked" ? "This phone isn't linked anymore. On your computer, open Settings → Sync → Lock In on your phone, then paste the new link below."
    : status==="script" ? "Your Google script needs the new version. On your computer, open Settings → Sync and follow the steps there."
    : `${status==="off" ? "Can't reach Google right now. Everything still works, and it'll send your changes when you're back online." : seen}${n ? ` ${n} change${n===1?"":"s"} from this phone ${sent===n ? (n===1?"is":"are")+" saved in your Google account and will" : "will"} show up on your computer the next time a Lock In tab is open.` : ""}`;
  sheet(`<div class="sh-t">Sync</div><div class="sh-n" style="margin-top:0">${esc(text)}</div>${status==="unlinked" ? `<form data-f="link"><input id="linkIn" placeholder="Paste the new setup link" autocomplete="off" autocapitalize="off" spellcheck="false"><p id="linkMsg" class="small muted"></p><button class="btn pri wide">Link this phone</button></form>` : ""}
    <div class="acts"><button class="btn bad" data-a="forget">Unlink</button><button class="btn" data-a="syncnow">Sync now</button></div>`);
}
let toastT = 0;
function toast(text, undo){
  const el = $("toast"); el.innerHTML = `<span>${esc(text)}</span>${undo ? "<button>Undo</button>" : ""}`; el.classList.add("in");
  if(undo) el.querySelector("button").onclick = ()=>{ el.classList.remove("in"); undo(); };
  clearTimeout(toastT); toastT = setTimeout(()=>el.classList.remove("in"), undo ? 4600 : 2200);
}
// deleting and finishing wait 5 seconds before they're sent, so Undo is just "never mind"
function withUndo(k0, o, text){ const x = op(k0, o, 5000); draw(); toast(text, ()=>{ if(drop(x.id)) draw(); }); }

// ----- Just 5 min. It goes by the clock, so locking your phone or switching apps doesn't stop it. -----
let wasBig = "";
function startEasy(t){ if(!t) return; closeSheet(); sess = {i:t.i, t:t.t, at:Date.now(), easy:V.easy||5, all:Math.max(V.focus||25, (V.easy||5)+10)}; mem.set("sess", sess); drawSess(); draw(); }
const sessMin = ()=> Math.max(0, Math.min(sess.all, (Date.now()-sess.at)/6e4));
function drawSess(){
  const el = $("session"); if(!sess){ el.hidden = true; el.innerHTML = ""; return; }
  if(el.hidden || !el.innerHTML){ const t = view().tasks.find(x=>x.i===sess.i); wasBig = "";
    el.innerHTML = `<div class="big" role="timer"></div><div class="what">${esc(sess.t)}</div><div class="say"></div>
      <div class="in"><form data-f="sstep"><input aria-label="Small step" value="${esc((t && t.p)||"")}" placeholder="What's the first small thing?" maxlength="120" enterkeyhint="done" autocomplete="off"></form><form data-f="park"><input aria-label="Park a thought" placeholder="Random thought? Park it here" maxlength="1000" enterkeyhint="done" autocomplete="off"></form></div>
      <div class="acts"><button class="btn" data-a="stop">Stop here</button><button class="btn pri" data-a="sdone">Finished it</button></div>`; el.hidden = false; }
  tickSess();
}
function tickSess(){
  if(!sess || $("session").hidden) return;
  const m = (Date.now()-sess.at)/6e4, first = m < sess.easy, over = m >= sess.all, left = Math.max(0, Math.ceil(((first ? sess.easy : sess.all) - m)*60)), big = `${Math.floor(left/60)}:${pad(left%60)}`;
  if(big!==wasBig){ wasBig = big; $("session").querySelector(".big").innerHTML = ClockFace.svg(big); }
  const say = first ? "That's all you have to do. After this, stopping is fine." : over ? "Session done. Nice work, take a break." : "You started, that was the hard part. Keep going or stop, both count.";
  const s = $("session").querySelector(".say"); if(s.textContent!==say) s.textContent = say;
}
function endEasy(done){
  const m = Math.round(sessMin()*10)/10, s = sess; sess = null; mem.set("sess", null); drawSess();
  if(m >= .5) op("task.min", {i:s.i, m});
  if(done) flip("task.done", {i:s.i}, true);
  toast(done ? "Done. Nice work" : m >= .5 ? `That counts: ${Math.max(1, Math.round(m))} min` : "No worries, it's here when you're ready"); draw();
}

// ----- taps -----
document.addEventListener("click", (e)=>{
  if(e.target.id==="shade") return closeSheet();
  const tb = e.target.closest("#tabs button");
  if(tb){ if(tb.id==="addBtn") return addSheet(tab==="notes" ? {kind:"note"} : tab==="cal" && calDay > now().dk ? {when:"day", day:calDay} : tab==="today" && seg==="rem" ? {kind:"rem"} : {});
    if(tab===tb.dataset.tab) scrollTo({top:0, behavior:"smooth"}); else { tab = tb.dataset.tab; draw(true); scrollTo(0,0); } return; }
  const b = e.target.closest("[data-a]"); if(!b) return;
  const D = b.dataset, li = b.closest("[data-i],[data-k],[data-u]"), i = li && li.dataset.i, {dk} = now(), T = ()=> taskOf(D.t || i);
  switch(D.a){
    case "seg": seg = D.k; draw(); break;
    case "task": { const t = T(); if(t){ flip("task.done", {i:t.i}, !t.x); draw(); } break; }
    case "donetask": { const t = T(); closeSheet(); if(t){ flip("task.done", {i:t.i}, !t.x); draw(); } break; }
    case "deltask": { const t = T(); closeSheet(); if(t) withUndo("task.del", {i:t.i}, "Task deleted"); break; }
    case "open": taskSheet(T()); break;
    case "easy": { const t = T(), s = $("stepIn"); if(t && s && s.value.trim() && s.value.trim()!==t.p){ op("task.step", {i:t.i, t:s.value.trim()}); } startEasy(t); break; }
    case "rem": { const r = V.rems.find(x=>x.i===i); if(r){ flip("rem.done", {i, d:dk}, !r.x.includes(dk)); draw(); } break; }
    case "openrem": { const r = V.rems.find(x=>x.i===i); if(r) sheet(`<div class="sh-t">${esc(r.t)}</div><div class="meta"><span class="tag">${esc(remWhen(r))}</span></div><div class="acts"><button class="btn bad" data-a="delrem" data-i="${esc(r.i)}">Delete</button><button class="btn" data-a="close">Close</button></div>`); break; }
    case "delrem": closeSheet(); withUndo("rem.del", {i:D.i}, "Reminder deleted"); break;
    case "item": { const l = seg.slice(2), it = (V.lists.find(x=>x.i===l)||{items:[]}).items.find(x=>x.i===i); if(it){ flip("list.done", {l, i}, !it.x); draw(); } break; }
    case "delitem": withUndo("list.del", {l:seg.slice(2), i}, "Deleted"); break;
    case "sday": schedDay = D.k; openRt = null; draw(); break;
    case "rt": openRt = openRt===D.k ? null : D.k; draw(); break;
    case "rti": { const w = b.closest("[data-r]").dataset, r = V.routines.find(x=>x.i===w.r); if(r){ flip("rt.done", {i:w.r, t:w.x, d:dk}, !(r.done[dk]||[]).includes(w.x)); draw(); } break; }
    case "day": calDay = D.k; calMonth = D.k.slice(0,7); draw(); break;
    case "mon": moveMonth(+D.n); break;
    case "caltoday": calDay = dk; calMonth = dk.slice(0,7); draw(); break;
    case "addday": addSheet(calDay > dk ? {when:"day", day:calDay} : {}); break;
    case "due": { const x = V.due.find(y=>y.k===li.dataset.k); if(x) withUndo("due.done", {k:x.k}, "Done"); break; }
    case "testdone": { const x = V.due.find(y=>y.k===li.dataset.k); if(x) withUndo(V.tests.some(y=>y.u===x.k) ? "test.done" : "due.done", {u:x.k, k:x.k}, "Test done"); break; }
    case "opendue": { const x = V.due.find(y=>y.k===li.dataset.k); if(x) sheet(`<div class="sh-t">${esc(x.t)}</div><div class="meta">${x.q?'<span class="tag test">Test</span>':""}<span class="tag">${esc(dayName(x.d))}${x.m!=null?`, ${fmt(x.m)}`:""} · ${rel(x.d)}</span></div>${x.n?`<div class="sh-n">${esc(x.n)}</div>`:""}<div class="acts"><button class="btn" data-a="close">Close</button><button class="btn pri" data-k="${esc(x.k)}" data-a="${x.q?"testdone2":"due2"}">Done</button></div>`); break; }
    case "due2": closeSheet(); withUndo("due.done", {k:D.k}, "Done"); break;
    case "testdone2": closeSheet(); withUndo(V.tests.some(y=>y.u===D.k) ? "test.done" : "due.done", {u:D.k, k:D.k}, "Test done"); break;
    case "opentest": { const x = V.tests.find(y=>y.u===li.dataset.u); if(!x) break; const pl = V.tasks.filter(t=>!t.x && t.t.includes(x.n)).sort((a,c)=>a.d<c.d?-1:1);
      sheet(`<div class="sh-t">${esc(x.n)}</div><div class="meta"><span class="tag test">${esc(dayName(x.d))} · ${rel(x.d)}</span></div>${pl.length ? `<div class="sub">Study sessions left</div><ul>${pl.map(t=>`<li class="row"><span class="bd"><span class="tx">${esc(t.t)}</span><span class="meta"><span class="tag">${esc(t.d===dk?"Today":dayName(t.d))}${t.f!=null?`, ${fmt(t.f)}`:""}</span></span></span></li>`).join("")}</ul>` : `<div class="sh-n">Make a study plan for it in Lock In on your computer.</div>`}
        <div class="acts"><button class="btn" data-a="close">Close</button><button class="btn pri" data-a="testdone2" data-k="${esc(x.u)}">Test done</button></div>`); break; }
    case "newnote": addSheet({kind:"note"}); break;
    case "opennote": { const n = V.notes.find(x=>x.i===D.i); if(n) noteSheet(n); break; }
    case "delnote": { const n = V.notes.find(x=>x.i===D.i); closeSheet(); if(n) withUndo("note.del", {i:n.i, b:n.t}, "Note deleted"); break; }
    case "pick": form[D.k] = D.v; form.refocus = D.k==="kind"; drawAdd(); break;
    case "close": closeSheet(); break;
    case "stat": statSheet(); break;
    case "syncnow": closeSheet(); sync(); break;
    case "forget": if(D.sure){ link = null; snap = null; snapAt = 0; ops = []; sess = null; for(const k of ["link","snap","at","ops","sess","okAt"]) mem.set(k, null); lastHtml = ""; closeSheet(); look(); draw(); }
      else { D.sure = 1; b.textContent = ops.length ? `Lose ${ops.length} change${ops.length===1?"":"s"}?` : "Tap again to unlink"; } break;
    case "here": hello = true; mem.set("here", true); draw(); sync(); break;
    case "stop": endEasy(false); break;
    case "sdone": endEasy(true); break;
  }
});
document.addEventListener("submit", (e)=>{
  e.preventDefault(); const f = e.target, i = f.querySelector("input,textarea");
  switch(f.dataset.f){
    case "add": submitAdd(); break;
    case "list": { const t = i.value.trim(); if(!t) break; op("list.add", {l:seg.slice(2), i:uid(), t}); i.value = ""; draw(); const n = $("view").querySelector(".quick input"); if(n) n.focus({preventScroll:true}); break; }
    case "step": case "sstep": i.blur(); break;                               // saved when the box loses focus
    case "park": { const t = i.value.trim(); if(!t) break; op("note.add", {i:uid(), t}); i.value = ""; i.placeholder = "Saved in your Notes. Back to it."; setTimeout(()=>{ i.placeholder = "Random thought? Park it here"; }, 2500); i.blur(); break; }
    case "note": { const n = V.notes.find(x=>x.i===f.dataset.i), t = i.value.trim(); closeSheet(); if(!n) break; if(!t) withUndo("note.del", {i:n.i, b:n.t}, "Note deleted"); else if(t!==n.t){ editNote(n, t); draw(); } break; }
    case "link": { const l = readLink(i.value); if(!l){ $("linkMsg").textContent = "That doesn't look like the setup link. Copy it again from Lock In on your computer."; break; } i.blur(); useLink(l); hello = true; lastHtml = ""; closeSheet(); draw(); sync(); break; }
  }
});
// several edits before your computer sees them: each one builds on the last
function editNote(n, t){
  const made = ops.find(o=>o.k0==="note.add" && o.i===n.i && !o.sent && !out.has(o.id)); if(made){ made.t = t; mem.set("ops", ops); return; }
  op("note.edit", {i:n.i, t, b:n.t});
}
document.addEventListener("focusout", (e)=>{
  const f = e.target.closest && e.target.closest('[data-f="step"],[data-f="sstep"]'); if(!f) return;
  const id = f.dataset.t || (sess && sess.i), t = view().tasks.find(x=>x.i===id), v = e.target.value.trim(); if(t && v && v!==(t.p||"")) op("task.step", {i:id, t:v});
});
function moveMonth(n){ const [y,m] = calMonth.split("-").map(Number), d = new Date(y, m-1+n, 1); calMonth = ymd(d).slice(0,7); calDay = calMonth===now().dk.slice(0,7) ? now().dk : calMonth+"-01"; draw(); }
let sx = null, sy = 0;                                                       // swipe the calendar to change months
document.addEventListener("touchstart", e=>{ sx = e.target.closest("#calCard") ? e.touches[0].clientX : null; sy = e.touches[0].clientY; }, {passive:true});
document.addEventListener("touchend", e=>{ if(sx==null) return; const dx = e.changedTouches[0].clientX - sx, dy = e.changedTouches[0].clientY - sy; sx = null; if(Math.abs(dx) > 60 && Math.abs(dx) > Math.abs(dy)*2) moveMonth(dx < 0 ? 1 : -1); }, {passive:true});
document.addEventListener("keydown", e=>{ if(e.key==="Escape") closeSheet(); });
document.addEventListener("focusin", e=>{ document.body.classList.toggle("typing", !!e.target.matches("input,textarea")); });
document.addEventListener("focusout", ()=>setTimeout(()=>{ const a = document.activeElement; if(!(a && a.matches && a.matches("input,textarea"))){ document.body.classList.remove("typing"); } }, 50));
// keep the sheet above the keyboard
if(window.visualViewport){ const kb = ()=> document.documentElement.style.setProperty("--kb", Math.max(0, Math.round(innerHeight - visualViewport.height - visualViewport.offsetTop)) + "px"); visualViewport.addEventListener("resize", kb); visualViewport.addEventListener("scroll", kb); }

// ----- go -----
hello = mem.get("here", false); takeHash(); look(); draw(); drawSess(); sync();
if(navigator.storage && navigator.storage.persist) navigator.storage.persist().catch(()=>{});
addEventListener("hashchange", ()=>{ takeHash(); lastHtml = ""; refresh(); sync(); });
document.addEventListener("visibilitychange", ()=>{ if(!document.hidden){ refresh(); tickSess(); sync(); } else flush(); });
addEventListener("online", sync); addEventListener("offline", ()=>{ status = "off"; paintStat(); });
matchMedia("(prefers-color-scheme: light)").addEventListener("change", look);
setInterval(tickSess, 500);
setInterval(()=>{ if(!document.hidden && !typing()) draw(); }, 15e3);
setInterval(sync, 45e3);
if("serviceWorker" in navigator) navigator.serviceWorker.register("sw.js").catch(()=>{});
})();
