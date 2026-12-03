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

async function swap(tab){
  if(handled.has(tab.id)) return;
  handled.add(tab.id);
  try{
    await API.tabs.create({url: PAGE, windowId: tab.windowId, index: tab.index, active: true});
    await API.tabs.remove(tab.id);
  }catch(e){
    // fall back to loading Lock In in the same tab
    Promise.resolve(API.tabs.update(tab.id, {url: PAGE})).catch(()=>{});
  }
  setTimeout(()=>handled.delete(tab.id), 5000);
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
