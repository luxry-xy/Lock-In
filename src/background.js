// Chrome, Brave, Edge and Firefox load Lock In as the new tab page themselves (chrome_url_overrides in manifest.json).
// Opera doesn't support that, so its build has no override and we swap new tabs for Lock In here:
// open Lock In as a fresh tab (so the page — and its search bar — gets the keyboard focus) and close Opera's start page.
const USES_OVERRIDE = !!(chrome.runtime.getManifest().chrome_url_overrides || {}).newtab;
const API = globalThis.browser || chrome;   // Firefox has promise-based `browser`; Chromium uses `chrome`
const PAGE = chrome.runtime.getURL("newtab.html");
const NEW_TAB = [/^chrome:\/\/startpageshared/i, /^opera:\/\/startpage/i, /^chrome:\/\/startpage/i,
                 /^chrome:\/\/newtab/i, /^chrome-search:\/\/local-ntp/i, /^opera:\/\/newtab/i];
const isNewTab = (u)=> !!u && NEW_TAB.some(r=>r.test(u));
const handled = new Set();
// Tabs Lock In opened itself (to replace Opera's Speed Dial) are brand new, never "reopened" ones.
// Opera can hand those a copy of sessionStorage, which made them look reopened (see the reopened-tab code below).
const fresh = new Set();
function markFresh(id){ if(id==null) return; fresh.add(id); setTimeout(()=>fresh.delete(id), 30e3); }

// Opera sometimes refuses to close a tab while it's still being set up ("Tabs cannot be edited right now"),
// which left a Speed Dial tab behind next to every Lock In tab. So keep trying for a couple of seconds.
const wait = ms=>new Promise(r=>setTimeout(r, ms));
async function closeTab(id){
  for(const ms of [0, 120, 300, 600, 1000, 1600]){
    if(ms) await wait(ms);
    try{ await API.tabs.remove(id); }
    catch(e){ if(/no tab/i.test(String(e && e.message))) return true; continue; }   // already gone / not allowed yet
    await wait(80);                                     // make sure it really closed (Opera can ignore it)
    const still = await Promise.resolve(API.tabs.get(id)).catch(()=>null);
    if(!still || !isNewTab(still.url || still.pendingUrl)) return true;
  }
  return false;
}
async function swap(tab){
  if(handled.has(tab.id)) return;
  handled.add(tab.id);
  let made = null;
  try{
    made = await API.tabs.create({url: PAGE, windowId: tab.windowId, index: tab.index, active: true});
    markFresh(made && made.id);
  }catch(e){
    // couldn't open a new tab: load Lock In in the same tab instead
    Promise.resolve(API.tabs.update(tab.id, {url: PAGE})).catch(()=>{});
  }
  if(made) await closeTab(tab.id);
  setTimeout(()=>handled.delete(tab.id), 8000);
}
if(!USES_OVERRIDE){
  chrome.tabs.onCreated.addListener(tab=>{ if(isNewTab(tab.pendingUrl || tab.url)) swap(tab); });
  chrome.tabs.onUpdated.addListener((id, info, tab)=>{ if(info.url && isNewTab(info.url)) swap(tab); });
}
chrome.action.onClicked.addListener(()=> chrome.tabs.create({url: PAGE}));

// After a self-update (see app.js), reopen Lock In so the new tab you just opened doesn't vanish.
chrome.runtime.onInstalled.addListener(async (d)=>{
  if(d.reason !== "update") return;
  const {reopenAfterUpdate} = await API.storage.local.get("reopenAfterUpdate");
  if(reopenAfterUpdate){ await API.storage.local.remove("reopenAfterUpdate"); API.tabs.create({url: PAGE}); }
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
function captureBox(){                                   // runs inside the page
  if(document.getElementById("__lockin_cap")) { document.getElementById("__lockin_cap").remove(); return; }
  const host = document.createElement("div"); host.id = "__lockin_cap";
  host.style.cssText = "all:initial;position:fixed;inset:0;z-index:2147483647;";
  const root = host.attachShadow({mode:"closed"});
  root.innerHTML = `<style>
    .bg{position:fixed;inset:0;background:rgba(5,6,9,.35)}
    .box{position:fixed;left:50%;top:14vh;transform:translateX(-50%);width:min(560px,90vw);background:#171a21;border:1px solid #3a4260;
      border-radius:16px;padding:14px 16px 10px;box-shadow:0 24px 70px rgba(0,0,0,.6);font:15px/1.4 -apple-system,BlinkMacSystemFont,"Segoe UI",Inter,sans-serif;color:#e8eaf0}
    .lbl{font-size:11px;letter-spacing:2px;font-weight:700;color:#7c9cff;margin-bottom:8px}
    input{all:unset;box-sizing:border-box;width:100%;font-size:18px;padding:8px 2px;color:#e8eaf0;caret-color:#7c9cff}
    input::placeholder{color:#6b7182}
    .hint{font-size:12px;color:#8b91a1;margin-top:6px}
    .ok{color:#5ee0a8}</style>
    <div class="bg"></div><div class="box"><div class="lbl">LOCK IN · QUICK ADD</div>
    <input placeholder='e.g. "chem lab writeup 7-8" or "study for history quiz"' autocomplete="off" spellcheck="false">
    <div class="hint">Enter to add to today's tasks · Esc to close · add a time like 5-6 to put it on your schedule</div></div>`;
  document.documentElement.appendChild(host);
  const inp = root.querySelector("input"), hint = root.querySelector(".hint");
  const close = ()=> host.remove();
  root.querySelector(".bg").onclick = close;
  inp.addEventListener("keydown", e=>{
    e.stopPropagation();
    if(e.key==="Escape") close();
    if(e.key==="Enter" && inp.value.trim()){
      chrome.runtime.sendMessage({type:"capture", text:inp.value}, ()=>{
        hint.innerHTML = '<span class="ok">Added to Lock In ✓</span>'; inp.disabled = true; setTimeout(close, 700);
      });
    }
  }, true);
  setTimeout(()=>inp.focus(), 0);
}
chrome.commands.onCommand.addListener(async (cmd)=>{
  if(cmd!=="quick-capture") return;
  const [tab] = await chrome.tabs.query({active:true, currentWindow:true});
  try{
    if(!tab || !/^https?:|^file:/.test(tab.url||"")) throw new Error("can't run here");
    await chrome.scripting.executeScript({target:{tabId:tab.id}, func:captureBox});
  }catch(e){
    if(tab && tab.url && tab.url.startsWith(PAGE)){ chrome.tabs.sendMessage(tab.id, {type:"focusTaskBox"}).catch(()=>{}); return; }
    chrome.windows.create({url: chrome.runtime.getURL("capture.html"), type:"popup", width:600, height:170, focused:true});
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
  try{ chrome.notifications.create("sessionDone", {type:"basic", iconUrl:"icon128.png", title:"Session done 🎉", message:"Nice work. Take a 5–10 minute break, then lock in again.", priority:2}); }catch(e){}
}
chrome.alarms.onAlarm.addListener(async a=>{
  if(a.name==="sessionEnd") sessionDone();
  if(a.name==="badgeTick"){ const {session} = await chrome.storage.local.get("session"); updateBadge(session); }
});
chrome.storage.onChanged.addListener((ch, area)=>{ if(area==="local" && ch.session) sessionChanged(ch.session.newValue); });
chrome.notifications?.onClicked.addListener(()=> chrome.tabs.create({url: PAGE}));
chrome.runtime.onStartup.addListener(async ()=>{ const {session} = await chrome.storage.local.get("session"); sessionChanged(session); });

// A reopened Lock In tab (⌘⇧T) closes itself and brings back the tab you closed before it, like a
// normal new tab would. Not in the first 20 seconds after the browser starts (that's "continue where you left off"),
// and only for the tab you're looking at.
chrome.runtime.onStartup.addListener(()=>{ try{ chrome.storage.session.set({startedAt:Date.now()}).catch(()=>{}); }catch(e){} });
chrome.runtime.onMessage.addListener((msg, sender)=>{
  if(!(msg && msg.type==="reopenedNewTab" && sender.tab)) return;
  const tabId = sender.tab.id;
  if(fresh.has(tabId)) return;                          // a tab we just opened ourselves
  (async ()=>{
    const {startedAt=0} = chrome.storage.session ? await chrome.storage.session.get("startedAt").catch(()=>({})) : {};
    if(Date.now() - startedAt < 20e3 || !sender.tab.active || !chrome.sessions) return;
    const [last] = await chrome.sessions.getRecentlyClosed({maxResults:1}).catch(()=>[]);
    // Only bring back a real page. Never a Speed Dial / start page, and never another Lock In tab.
    const url = last && last.tab ? (last.tab.url || "") : "";
    if(!last || !last.tab || isNewTab(url) || url.startsWith(PAGE) || /^(about:blank|chrome:\/\/|opera:\/\/|edge:\/\/)/i.test(url)) return;
    await chrome.sessions.restore().catch(()=>{});
    chrome.tabs.remove(tabId).catch(()=>{});
  })();
});
