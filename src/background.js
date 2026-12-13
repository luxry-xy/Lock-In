// Chrome, Brave, Edge and Firefox load Lock In as the new tab page themselves (chrome_url_overrides in manifest.json).
// Opera doesn't support that, so its build has no override and we swap new tabs for Lock In here (see swap() below).
const USES_OVERRIDE = !!(chrome.runtime.getManifest().chrome_url_overrides || {}).newtab;
const PAGE = chrome.runtime.getURL("newtab.html");
const NEW_TAB = [/^chrome:\/\/startpageshared/i, /^opera:\/\/startpage/i, /^chrome:\/\/startpage/i,
                 /^chrome:\/\/newtab/i, /^chrome-search:\/\/local-ntp/i, /^opera:\/\/newtab/i];
const isNewTab = (u)=> !!u && NEW_TAB.some(r=>r.test(u));
const handled = new Set();
// Tabs Lock In swapped in itself (for Opera's Speed Dial) are brand new, never "reopened" ones.
// Opera can hand those a copy of sessionStorage, which made them look reopened (see the reopened-tab code below).
const fresh = new Set();
function markFresh(id){ if(id==null) return; fresh.add(id); setTimeout(()=>fresh.delete(id), 30e3); }

// Opera's promise versions of the tab functions can hang forever (never finish, never fail), so use the older
// callback style, and give up on any single call after a moment so nothing can get stuck.
function tabsCall(fn, ...args){
  return new Promise(res=>{
    let done = false;
    const t = setTimeout(()=>{ if(!done){ done = true; res({err:"timeout"}); } }, 1500);
    try{
      chrome.tabs[fn](...args, r=>{
        if(done) return; done = true; clearTimeout(t);
        const e = chrome.runtime.lastError; res(e ? {err: e.message || "error"} : {ok: r});
      });
    }catch(e){ if(!done){ done = true; clearTimeout(t); res({err: String(e && e.message || e)}); } }
  });
}
// Every Lock In tab we open ourselves goes through here, so it's never mistaken for one brought back with ⌘⇧T.
let openingPage = 0;
async function openPage(opts){
  openingPage++;
  try{ const c = await tabsCall("create", opts); if(c.ok) markFresh(c.ok.id); return c; }
  finally{ setTimeout(()=>openingPage--, 1500); }
}
let swapping = 0;
const wait = ms=>new Promise(r=>setTimeout(r, ms));
// Best case: close Opera's Speed Dial tab and open Lock In as a fresh tab, so the search bar gets the cursor.
// But Opera sometimes won't let extensions close tabs (the request just hangs). When that happens we load Lock In
// right inside the Speed Dial tab instead (one tab, but the cursor stays in the address bar), and remember that
// until Opera restarts so new tabs don't have to wait for a close that never comes.
async function closeWorks(){ try{ return !(await chrome.storage.session.get("closeBroken")).closeBroken; }catch(e){ return true; } }
function closeBroke(){ try{ chrome.storage.session.set({closeBroken: true}); }catch(e){} }
async function swap(tab){
  if(handled.has(tab.id)) return;
  handled.add(tab.id); swapping++;
  try{
    if(await closeWorks()){
      const q = await tabsCall("query", {windowId: tab.windowId});
      if(q.ok && q.ok.length > 1){                       // never close the window's only tab (that closes the window)
        const rm = await tabsCall("remove", tab.id);
        if(!rm.err || /no tab/i.test(rm.err)){
          const c = await openPage({url: PAGE, windowId: tab.windowId, index: tab.index, active: true});
          if(c.ok) markFresh(c.ok.id);
          return;
        }
        closeBroke();
      }
    }
    // load Lock In right in this tab
    markFresh(tab.id);
    const r = await tabsCall("update", tab.id, {url: PAGE});
    if(r.err && r.err!=="timeout"){
      const c = await openPage({url: PAGE, windowId: tab.windowId, index: tab.index + 1, active: true});
      if(c.ok) markFresh(c.ok.id);
    }
  } finally {
    swapping--;
    setTimeout(()=>handled.delete(tab.id), 8000);
  }
}

if(!USES_OVERRIDE){
  chrome.tabs.onCreated.addListener(tab=>{ if(isNewTab(tab.pendingUrl || tab.url)) swap(tab); });
  chrome.tabs.onUpdated.addListener((id, info, tab)=>{ if(info.url && isNewTab(info.url)) swap(tab); });
}
chrome.action.onClicked.addListener(()=> openPage({url: PAGE}));

// After a self-update (see app.js), reopen Lock In so the new tab you just opened doesn't vanish.
chrome.runtime.onInstalled.addListener(async (d)=>{
  if(d.reason !== "update") return;
  const {reopenAfterUpdate} = await chrome.storage.local.get("reopenAfterUpdate");
  if(reopenAfterUpdate){ await chrome.storage.local.remove("reopenAfterUpdate"); openPage({url: PAGE}); }
});

// ===== BlockSite during Lock in =====
// Lock In turns your BlockSite extension ON when a focus session starts and back OFF when it ends
// (Exit, the timer running out, or the session's end time if you close the tab).
// It only turns it off again if Lock In was the one that turned it on.
const findBlockSite = async ()=> !chrome.management ? null : (await chrome.management.getAll())
  .find(x=>x.type==="extension" && x.id!==chrome.runtime.id && /block\s*site/i.test(x.name)) || null;

async function focusStart(endsAt){
  const b = await findBlockSite();
  if(!b) return {ok:false, reason:"missing"};
  if(!b.enabled){
    await chrome.management.setEnabled(b.id, true);
    await chrome.storage.local.set({blockSiteBy: b.id});
  }
  chrome.alarms.create("focusEnd", {when: Math.max(Date.now()+1000, endsAt)});
  return {ok:true, name:b.name};
}
async function focusStop(){
  chrome.alarms.clear("focusEnd");
  const {blockSiteBy} = await chrome.storage.local.get("blockSiteBy");
  if(blockSiteBy){
    try{ await chrome.management.setEnabled(blockSiteBy, false); }catch(e){}
    await chrome.storage.local.remove("blockSiteBy");
  }
  return {ok:true};
}
chrome.alarms.onAlarm.addListener(a=>{ if(a.name==="focusEnd") focusStop(); });
chrome.runtime.onMessage.addListener((msg, _s, reply)=>{
  if(msg && msg.type==="focusStart"){ focusStart(msg.endsAt).then(reply, e=>reply({ok:false, reason:String(e)})); return true; }
  if(msg && msg.type==="focusStop"){ focusStop().then(reply, e=>reply({ok:false, reason:String(e)})); return true; }
  if(msg && msg.type==="findBlockSite"){ findBlockSite().then(b=>reply(b ? {found:true, name:b.name, enabled:b.enabled} : {found:false}), ()=>reply({found:false})); return true; }
});

// ===== Quick capture: ⌘B (Mac) / Ctrl+B (Windows) adds a task from any page =====
// A small box drops in at the top of the page you're on. Type, press Enter, done.
// On pages extensions can't touch (browser pages, the store), a tiny window opens instead.
async function queueCapture(text){
  text = String(text||"").trim(); if(!text) return {ok:false};
  const {captureQueue=[]} = await chrome.storage.local.get("captureQueue");
  captureQueue.push({id:"c"+Date.now().toString(36)+Math.random().toString(36).slice(2,6), text, at:Date.now()});
  await chrome.storage.local.set({captureQueue});
  return {ok:true};
}
// Quick add: a floating glass bar (quickbar.js) over the page you're on. On Lock In's own tab the page shows it;
// on pages extensions can't touch (browser settings, the web store) it opens in a small window instead.
async function quickAccent(){ try{ const {accent} = await chrome.storage.local.get("accent"); return /^#[0-9a-f]{6}$/i.test(accent||"") ? accent : "#7c9cff"; }catch(e){ return "#7c9cff"; } }
chrome.commands.onCommand.addListener(async (cmd)=>{
  if(cmd!=="quick-capture") return;
  const [tab] = await chrome.tabs.query({active:true, currentWindow:true});
  const accent = await quickAccent();
  if(tab && (tab.url||"").startsWith(PAGE)){
    chrome.tabs.sendMessage(tab.id, {type:"quickBar"}).catch(()=>{});
    return;
  }
  try{
    if(!tab || !/^https?:|^file:/.test(tab.url||"")) throw new Error("can't run here");
    await chrome.scripting.executeScript({target:{tabId:tab.id}, files:["quickbar.js"]});
    await chrome.scripting.executeScript({target:{tabId:tab.id}, func:(a)=>window.__lockinQuickBar({accent:a}), args:[accent]});
  }catch(e){
    // a page we can't draw on: a small window with just the bar in it
    const w = 700, h = 96;
    let left, top;
    try{ const win = await chrome.windows.getCurrent(); left = Math.round(win.left + (win.width - w)/2); top = Math.round(win.top + win.height*0.16); }catch(_){}
    chrome.windows.create({url: chrome.runtime.getURL("capture.html"), type:"popup", width:w, height:h, left, top, focused:true});
  }
});
chrome.runtime.onMessage.addListener((msg, _s, reply)=>{
  if(msg && msg.type==="capture"){ queueCapture(msg.text).then(reply); return true; }
});

// ===== Lock in session (runs here so it keeps going while you work in other tabs) =====
// The page saves the session to storage; we keep the toolbar badge, the end alarm and BlockSite in step with it.
const pad2 = (n)=> String(n).padStart(2,"0");
const dayKey = (ms)=>{ const d = new Date(ms - 4*3600e3); return `${d.getFullYear()}-${pad2(d.getMonth()+1)}-${pad2(d.getDate())}`; };   // Lock In days start at 4 am
async function updateBadge(s){
  let text = "";
  if(s && s.used){
    if(s.running){ const m = Math.ceil(Math.max(0, s.end-Date.now())/60e3); text = m>=60 ? `${Math.floor(m/60)}h${m%60 ? pad2(m%60) : ""}`.slice(0,4) : `${m}m`; }
    else if(s.remaining > 0) text = "II";
  }
  await chrome.action.setBadgeBackgroundColor({color: s && s.running ? "#7c9cff" : "#555b6e"});
  await chrome.action.setBadgeText({text});
  await chrome.action.setTitle({title: s && s.running ? `Locked in · ${text} left` : "Open Lock In"});
}
async function sessionChanged(s){
  const {blockSite} = await chrome.storage.local.get("blockSite");
  if(s && s.running){
    chrome.alarms.create("sessionEnd", {when: Math.max(Date.now()+500, s.end)});
    chrome.alarms.create("badgeTick", {periodInMinutes: 1});
    if(blockSite) focusStart(s.end);
  } else {
    chrome.alarms.clear("sessionEnd"); chrome.alarms.clear("badgeTick");
    if(blockSite) focusStop();
  }
  updateBadge(s);
}
async function sessionDone(){
  const {session:s, focusLog={}} = await chrome.storage.local.get(["session","focusLog"]);
  if(!s || !s.running) return;
  if(s.segStart){                                         // count the last stretch toward your Focus stats
    const mins = (s.end - s.segStart)/60e3, k = dayKey(s.end);
    if(mins > 0.05){ const r = focusLog[k] = focusLog[k] || {m:0, s:{}}; r.m += mins; const sj = s.subject || "Other"; r.s[sj] = (r.s[sj]||0) + mins; }
  }
  await chrome.storage.local.set({focusLog, session:{...s, running:false, remaining:0, segStart:0}});
  try{ chrome.notifications.create("sessionDone", {type:"basic", iconUrl:"icon128.png", title:"Session done", message:"Nice work. Take a 5–10 minute break, then lock in again.", priority:2}); }catch(e){}
}
chrome.alarms.onAlarm.addListener(async a=>{
  if(a.name==="sessionEnd") sessionDone();
  if(a.name==="badgeTick"){ const {session} = await chrome.storage.local.get("session"); updateBadge(session); }
});
chrome.storage.onChanged.addListener((ch, area)=>{ if(area==="local" && ch.session) sessionChanged(ch.session.newValue); });
chrome.notifications?.onClicked.addListener(()=> openPage({url: PAGE}));
chrome.runtime.onStartup.addListener(async ()=>{ const {session} = await chrome.storage.local.get("session"); sessionChanged(session); });

// A reopened Lock In tab (⌘⇧T) closes itself and brings back the tab you closed before it, like a
// normal new tab would. Not in the first 20 seconds after the browser starts (that's "continue where you left off"),
// and only for the tab you're looking at.
chrome.runtime.onStartup.addListener(()=>{ try{ chrome.storage.session.set({startedAt:Date.now()}); }catch(e){} });
// ===== ⌘⇧T: a closed Lock In tab should act like a normal new tab, which browsers never bring back =====
// So when one comes back, we bring back the site closed before it and close the Lock In tab, which never draws
// anything (it stays blank while it asks), so you only see the site come back.
const swBorn = Date.now();
let startupAt = 0;
chrome.runtime.onStartup.addListener(()=>{ startupAt = Date.now(); });
const skipped = new Set();
async function browserJustStarted(){
  if(Date.now() - startupAt < 20e3) return true;                      // tabs being restored as the browser opens
  const {startedAt} = chrome.storage.session ? await chrome.storage.session.get("startedAt").catch(()=>({})) : {};
  if(startedAt) return Date.now() - startedAt < 20e3;
  return Date.now() - swBorn < 3e3;                                     // not sure yet: play it safe
}
// not something ⌘⇧T should bring back: Lock In itself, a Speed Dial / start page, or a browser page
const notReal = url=>!url || isNewTab(url) || url.startsWith(PAGE) || /^(about:blank|chrome:\/\/|opera:\/\/|edge:\/\/|brave:\/\/|vivaldi:\/\/)/i.test(url);
async function skipReopened(tabId){
  if(skipped.has(tabId) || fresh.has(tabId) || !chrome.sessions) return false;
  if(await browserJustStarted()) return false;
  const list = await new Promise(res=>{
    let done = false; const t = setTimeout(()=>{ if(!done){ done = true; res([]); } }, 1200);
    try{ chrome.sessions.getRecentlyClosed({maxResults:25}, x=>{ if(!done){ done = true; clearTimeout(t); res(x || []); } }); }catch(e){ res([]); }
  });
  // the first real thing you closed, going back past any Lock In tabs / Speed Dials (which a normal new tab wouldn't leave behind)
  const hit = list.find(e=>e.window ? (e.window.tabs||[]).some(t=>!notReal(t.url)) : e.tab && !notReal(e.tab.url));
  const id = hit ? (hit.tab || hit.window).sessionId : null;
  // nothing to bring back: close this tab anyway (⌘⇧T does nothing, like with a normal new tab),
  // unless it's the only tab in its window (closing it would close the window)
  if(!id){
    const me = await tabsCall("get", tabId); if(!me.ok) return false;
    const q = await tabsCall("query", {windowId: me.ok.windowId});
    if(!q.ok || q.ok.length < 2) return false;
  }
  if(skipped.has(tabId)) return true;
  skipped.add(tabId); setTimeout(()=>skipped.delete(tabId), 10e3);
  if(id){ try{ chrome.sessions.restore(id, ()=>void chrome.runtime.lastError); }catch(e){} }
  tabsCall("remove", tabId);
  return true;
}
// Lock In tabs we open ourselves are brand new, never "brought back"
chrome.tabs.onCreated.addListener(t=>{
  const u = t.pendingUrl || t.url || "";
  if(u.startsWith(PAGE) && (swapping || openingPage)) markFresh(t.id);
});
// The page tells us it was brought back (only a reopened tab keeps its old sessionStorage), before it draws
// anything; it stays blank while it waits for our answer.
// A Lock In tab that was loaded inside the Speed Dial tab has one extra history entry, so from inside the page
// "reopened" and "came back from a site with Back" look the same. We can tell: a reopen takes a Lock In tab out
// of the recently closed list, so we notice when that count drops.
const isLockInEntry = e=>!!(e.tab && (e.tab.url||"").startsWith(PAGE));
async function closedLockInCount(){
  try{ const l = await chrome.sessions.getRecentlyClosed({maxResults:25}); return l.filter(isLockInEntry).length; }catch(e){ return 0; }
}
chrome.sessions?.onChanged.addListener(async ()=>{
  const n = await closedLockInCount();
  const {lockInClosed=0} = await chrome.storage.session.get("lockInClosed").catch(()=>({}));
  const upd = {lockInClosed:n};
  if(n < lockInClosed) upd.lockInRestoredAt = Date.now();
  chrome.storage.session.set(upd).catch(()=>{});
});
chrome.runtime.onMessage.addListener((msg, sender, reply)=>{
  if(!(msg && msg.type==="reopenedNewTab" && sender.tab)) return;
  if(skipped.has(sender.tab.id)){ reply({skipped:true}); return; }
  if(!sender.tab.active){ reply({skipped:false}); return; }
  (async ()=>{
    if((msg.hl||1) > 1){                                 // extra history: only if a Lock In tab was just brought back
      const {lockInRestoredAt=0} = await chrome.storage.session.get("lockInRestoredAt").catch(()=>({}));
      if(Date.now() - lockInRestoredAt > 4000) return false;
    }
    return skipReopened(sender.tab.id);
  })().then(ok=>reply({skipped:!!ok}), ()=>reply({skipped:false}));
  return true;
});


// ===== Reminders: a pop-up at the time you picked =====
function remOccurs(r, dk){
  if(!r.date || dk < r.date) return false;
  if(r.repeat==="daily") return true;
  const [y,m,d] = dk.split("-").map(Number), dow = new Date(y,m-1,d).getDay();
  if(r.repeat==="weekdays") return dow>=1 && dow<=5;
  if(r.repeat==="weekly"){ const [a,b,c] = r.date.split("-").map(Number); return new Date(a,b-1,c).getDay()===dow; }
  return dk===r.date;
}
const ymdB = d=>`${d.getFullYear()}-${String(d.getMonth()+1).padStart(2,"0")}-${String(d.getDate()).padStart(2,"0")}`;
async function scheduleReminders(){
  try{
    const {reminders=[]} = await chrome.storage.local.get("reminders");
    const all = await chrome.alarms.getAll();
    for(const a of all) if(a.name.startsWith("rem:")) await chrome.alarms.clear(a.name);
    const now = Date.now();
    for(let i=0;i<2;i++){
      const day = new Date(); day.setHours(0,0,0,0); day.setDate(day.getDate()+i); const dk = ymdB(day);
      for(const r of reminders){
        if(!remOccurs(r, dk) || (r.doneDays||[]).includes(dk)) continue;
        if(r.repeat==="allday"){                              // all day: a nudge about every hour, 8 am (or its time) to 10 pm
          const [h0,m0] = (r.time || "08:00").split(":").map(Number);
          for(let h=h0; h<=22; h++){ const when = new Date(day); when.setHours(h, h===h0 ? m0 : 0, 0, 0);
            if(when.getTime() > now) chrome.alarms.create(`rem:${r.id}:${dk}:${h}`, {when: when.getTime()}); }
          continue;
        }
        if(!r.time) continue;
        const [h,m] = r.time.split(":").map(Number);
        const when = new Date(day); when.setHours(h, m, 0, 0);
        if(when.getTime() > now) chrome.alarms.create(`rem:${r.id}:${dk}`, {when: when.getTime()});
      }
    }
    chrome.alarms.create("remRefresh", {periodInMinutes: 60});
  }catch(e){}
}
chrome.alarms.onAlarm.addListener(async a=>{
  if(a.name==="remRefresh") return scheduleReminders();
  if(!a.name.startsWith("rem:")) return;
  const [, id, dk] = a.name.split(":");
  const {reminders=[]} = await chrome.storage.local.get("reminders");
  const r = reminders.find(x=>x.id===id);
  if(!r || (r.doneDays||[]).includes(dk)) return;
  const allDay = r.repeat==="allday", nid = allDay ? `rem:${id}:${dk}` : a.name;
  try{ if(allDay) chrome.notifications.clear(nid);
    chrome.notifications.create(nid, {type:"basic", iconUrl:"icon128.png", title: allDay ? "Still to do today" : "Reminder", message:r.text + (allDay ? "\nCheck it off in Lock In to stop these." : ""), priority:2}); }catch(e){}
});
chrome.storage.onChanged.addListener((ch, area)=>{ if(area==="local" && ch.reminders) scheduleReminders(); });
chrome.runtime.onStartup.addListener(scheduleReminders);
chrome.runtime.onInstalled.addListener(scheduleReminders);
