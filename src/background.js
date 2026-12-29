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
let closeBrokenMem = false;                               // remembered here too, so most new tabs skip the storage read
async function closeWorks(){ if(closeBrokenMem) return false; try{ return !(closeBrokenMem = !!(await chrome.storage.session.get("closeBroken")).closeBroken); }catch(e){ return true; } }
function closeBroke(){ closeBrokenMem = true; try{ chrome.storage.session.set({closeBroken: true}); }catch(e){} }
async function swap(tab){
  if(handled.has(tab.id)) return;
  handled.add(tab.id); swapping++;
  try{
    const born = Date.now();
    // all at once, so a new tab shows up sooner. settleClosed is for ⌘⇧T (see "Reopened tabs" below).
    const [works, q] = await Promise.all([closeWorks(), tabsCall("query", {windowId: tab.windowId}), settleClosed(born)]);
    const back = fresh.has(tab.id) ? null : reopenKind(born);
    if(back==="real") return;                            // Opera is bringing a closed page back into this tab: leave it alone
    if(back==="junk" && await skipReopened(tab.id, true)) return;   // a closed new tab came back: bring back the real page instead
    if(works){
      if(q.ok && q.ok.length > 1){                       // never close the window's only tab (that closes the window)
        const rm = await tabsCall("remove", tab.id);
        if(!rm.err || /no tab/i.test(rm.err)){
          const c = await openPage({url: PAGE, windowId: tab.windowId, index: tab.index, active: true});
          if(c.ok){ markFresh(c.ok.id); markSwapped(c.ok.id, "M"); }
          return;
        }
        closeBroke();
      }
    }
    // load Lock In right in this tab
    markFresh(tab.id); markSwapped(tab.id, works ? "I1" : "I");   // I1: closing just broke on this tab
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

// ===== Typing goes to Lock In's search bar, not the address bar =====
// Opera can leave the cursor in the address bar on a new tab, so what you type lands up there. If a tab we just
// swapped in says it didn't get the cursor, we open another fresh Lock In next to it in the background, switch to
// it (switching tabs gives the page the cursor), and close the old one. They look the same, so you barely see it.
// Once per new tab, only for the tab you're looking at in the window you're using. If Opera won't close the old
// tab, we stop trying until it restarts, so you never pile up extra tabs.
const swapped = new Map();                                // tab id -> how it got here ("M" closed+opened, "I" loaded in place, "R" refocused)
function markSwapped(id, how){ swapped.set(id, how); setTimeout(()=>swapped.delete(id), 20e3); }
let refocusBrokenMem = false;
chrome.runtime.onMessage.addListener((msg, sender, reply)=>{
  if(!(msg && sender.tab)) return;
  const tab = sender.tab;
  if(msg.type!=="needFocus") return;
  const how = swapped.get(tab.id);
  if(!how || how==="R" || !tab.active || refocusBrokenMem){ reply({moved:false, why: !how ? "notswapped" : how==="R" ? "again" : !tab.active ? "bg" : "broken"}); return; }
  swapped.delete(tab.id);
  (async ()=>{
    try{ if((await chrome.storage.session.get("refocusBroken")).refocusBroken){ refocusBrokenMem = true; return "broken"; } }catch(e){}
    const w = await new Promise(res=>{ try{ chrome.windows.get(tab.windowId, x=>{ void chrome.runtime.lastError; res(x); }); }catch(e){ res(null); } });
    if(!w || !w.focused) return "nowin";                 // you're in another app: nothing is typing into the address bar
    const c = await openPage({url: PAGE, windowId: tab.windowId, index: tab.index + 1, active: false});
    if(!c.ok) return "create:"+c.err;
    markSwapped(c.ok.id, "R");
    await tabsCall("update", c.ok.id, {active: true});
    const rm = await tabsCall("remove", tab.id);
    if(rm.err && !/no tab/i.test(rm.err)){ refocusBrokenMem = true; try{ chrome.storage.session.set({refocusBroken:true}); }catch(e){} return "rm:"+rm.err; }
    return "ok";
  })().then(r=>reply({moved:r==="ok", why:r}), e=>reply({moved:false, why:"err"}));
  return true;
});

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
    if(s.running){ const ms = Math.max(0, s.end-Date.now()), m = Math.ceil((s.tryRem && ms > s.tryRem ? ms - s.tryRem : ms)/60e3); text = m>=60 ? `${Math.floor(m/60)}h${m%60 ? pad2(m%60) : ""}`.slice(0,4) : `${m}m`; }
    else if(s.remaining > 0) text = "II";
  }
  await chrome.action.setBadgeBackgroundColor({color: s && s.running ? "#7c9cff" : "#555b6e"});
  await chrome.action.setBadgeText({text});
  await chrome.action.setTitle({title: s && s.running ? `Locked in · ${text} left` : "Open Lock In"});
}
// ===== Your own block list while a Lock in session runs (Settings → Focus → Block sites during Lock in) =====
// A tab that goes to a site on the list (subdomains too) is sent to blocked.html?site#<the page you wanted>, which
// takes you back when the session ends or you pause. It only uses the "tabs" permission Lock In already has.
let siteHosts = null, siteQ = Promise.resolve();                     // the sites blocked right now (null = not checked yet)
const siteHit = (url, hosts)=>{ let h; try{ const u = new URL(url); if(!/^https?:$/.test(u.protocol)) return false; h = u.hostname; }catch(e){ return false; }
  return hosts.some(x=>h===x || h.endsWith("."+x)); };
const blockTab = (id, url)=> chrome.tabs.update(id, {url: chrome.runtime.getURL("blocked.html?site#"+url)}).catch(()=>{});
function siteSession(){ return siteQ = siteQ.then(siteUpdate).catch(()=>{}); }   // one at a time, always from what's saved
async function siteUpdate(){
  const {session:s, blockList} = await chrome.storage.local.get(["session","blockList"]);
  const was = siteHosts || [];
  siteHosts = s && s.running && s.end > Date.now() && Array.isArray(blockList) ? blockList : [];
  if(siteHosts.some(h=>!was.includes(h))) for(const t of await chrome.tabs.query({})) if(siteHit(t.url, siteHosts)) blockTab(t.id, t.url);   // tabs that were already open
}
const siteCheck = async (id, url)=>{
  if(!url || !/^http/.test(url)) return;
  if(!siteHosts) await siteSession();
  if(siteHosts && siteHosts.length && siteHit(url, siteHosts)) blockTab(id, url);
};
chrome.tabs.onCreated.addListener(t=>siteCheck(t.id, t.pendingUrl || t.url));   // a link opened in a new tab
chrome.tabs.onUpdated.addListener((id, info)=>siteCheck(id, info.url));
chrome.storage.onChanged.addListener((ch, area)=>{ if(area==="local" && ch.blockList) siteSession(); });
chrome.runtime.onInstalled.addListener(()=>{ siteSession(); });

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
  siteSession();
  updateBadge(s);
}
async function sessionDone(){
  const {session:s, focusLog={}, timeSpent={}} = await chrome.storage.local.get(["session","focusLog","timeSpent"]);
  if(!s || !s.running) return;
  if(s.segStart){                                         // count the last stretch toward your Focus stats
    const mins = (s.end - s.segStart)/60e3, k = dayKey(s.end);
    if(mins > 0.05){ const r = focusLog[k] = focusLog[k] || {m:0, s:{}}; r.m += mins; const sj = s.subject || "Other"; r.s[sj] = (r.s[sj]||0) + mins; if(s.task) timeSpent[s.task] = (timeSpent[s.task]||0) + mins; }
  }
  await chrome.storage.local.set({focusLog, timeSpent, session:{...s, running:false, remaining:0, segStart:0}});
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
async function skipReopened(tabId, sure){
  if(skipped.has(tabId) || (fresh.has(tabId) && !sure) || !chrome.sessions) return false;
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
// ===== Reopened tabs (⌘⇧T, or History → Recently closed) =====
// When Opera brings a closed tab back it can first make a plain Speed Dial tab (or a Lock In one, if that's where the
// tab started) and only then load your old page into it. Lock In used to swap that tab right away, which threw away the
// page you were reopening and left you with a new tab. Now every new tab first checks Opera's recently closed list:
// reopening a tab takes it off that list at the same moment the tab appears, and ⌘T never touches the list.
//  - a real page left the list: Opera is reopening it, so Lock In keeps its hands off the tab
//  - a closed new tab / Speed Dial / Lock In left it: it's skipped, and the real page you closed before it comes back
//  - nothing left the list: a normal new tab
const MAX_CLOSED = 25, REOPEN_MS = 300;
const entryId = e=>(e.tab || e.window || {}).sessionId;
const entryReal = e=>e.window ? (e.window.tabs||[]).some(t=>!notReal(t.url)) : !!(e.tab && !notReal(e.tab.url));
function recentlyClosed(){
  if(!chrome.sessions) return Promise.resolve(null);
  return new Promise(res=>{
    let done = false; const t = setTimeout(()=>{ if(!done){ done = true; res(null); } }, 600);
    try{ chrome.sessions.getRecentlyClosed({maxResults:MAX_CLOSED}, x=>{ void chrome.runtime.lastError; if(!done){ done = true; clearTimeout(t); res(x || null); } }); }
    catch(e){ done = true; clearTimeout(t); res(null); }
  });
}
let closedSnap = null, lastBack = {at:0, real:false}, sessPending = 0, sessQ = Promise.resolve();
const sessWaiters = [], keepTabs = new Set();
function sessChanged(){
  const at = Date.now(); sessPending++;
  sessQ = sessQ.then(async ()=>{
    const list = await recentlyClosed();
    if(list && closedSnap){
      const now = new Set(list.map(entryId)), was = closedSnap.map(entryId);
      const added = list.filter(e=>!was.includes(entryId(e))).length;
      // when the list is full, new entries push the oldest ones off the end: those weren't reopened
      const keep = closedSnap.length + added > MAX_CLOSED ? closedSnap.length - added : closedSnap.length;
      const gone = closedSnap.slice(0, Math.max(0, keep)).filter(e=>!now.has(entryId(e)));
      // something left the list = it was reopened. (No change we can see at all: Opera hides its own pages from the
      // list, so that was a Speed Dial coming back.)
      // (Chrome also sends an extra "changed" with nothing different right after a reopen: that must not undo it.)
      if(gone.length) lastBack = {at, real: gone.some(entryReal)};
      else if(!added && at - lastBack.at > REOPEN_MS) lastBack = {at, real:false};
    }
    if(list) closedSnap = list;
  }).catch(()=>{}).finally(()=>{ sessPending--; sessWaiters.splice(0).forEach(f=>f()); });
}
if(!USES_OVERRIDE){                                      // only Opera needs this; the others handle new tabs themselves
  recentlyClosed().then(l=>{ if(l && !closedSnap) closedSnap = l; });
  chrome.sessions?.onChanged.addListener(sessChanged);
}
// let the recently closed list catch up with a tab that just appeared (it's instant when it's ⌘⇧T)
function settleClosed(born){
  return new Promise(res=>{
    const ok = ()=>!sessPending && Math.abs(lastBack.at - born) <= REOPEN_MS;
    if(ok()) return res();
    let over = false;
    const done = ()=>{ clearTimeout(t); res(); };
    const w = ()=>{ if(ok() || (over && !sessPending)) done(); else sessWaiters.push(w); };
    // Keep this wait tiny: the longer a new tab waits to be swapped, the more likely Opera leaves the cursor in the
    // address bar. ⌘⇧T's change to the list shows up 1–3 ms after the tab.
    const t = setTimeout(()=>{ over = true; if(!sessPending) res(); }, Math.max(0, born + 15 - Date.now()));   // if the list is mid-check, wait for it
    sessWaiters.push(w);
  });
}
const reopenKind = born=>Math.abs(lastBack.at - born) <= REOPEN_MS ? (lastBack.real ? "real" : "junk") : null;
// a Lock In tab we didn't open ourselves
chrome.tabs.onCreated.addListener(t=>{
  const u = t.pendingUrl || t.url || "";
  if(USES_OVERRIDE || !u.startsWith(PAGE) || swapping || openingPage || fresh.has(t.id)) return;
  const born = Date.now();
  settleClosed(born).then(()=>{
    const back = reopenKind(born);
    if(back==="junk") skipReopened(t.id, true);
    else if(back==="real"){ keepTabs.add(t.id); setTimeout(()=>keepTabs.delete(t.id), 10e3); }   // Opera is loading your old page into it
  });
});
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
  if(keepTabs.has(sender.tab.id) || !sender.tab.active){ reply({skipped:false}); return; }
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
