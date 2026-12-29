// What a site on your block list turns into during a Lock in session. blocked.html?site#<the page you wanted>
// It takes you back to that page once it's allowed again: the session stopped, or you took the site off your list.
let back = null;
try{ const u = new URL(location.hash.slice(1)); if(/^https?:$/.test(u.protocol)) back = u; }catch(e){}
if(back) document.querySelector("h1").textContent = `${back.hostname.replace(/^www\./, "")} is blocked while you're locked in.`;
const check = ()=> chrome.storage.local.get(["session","blockList"], ({session:s, blockList:l})=>{
  const on = s && s.running && s.end > Date.now() && back && (l||[]).some(x=>back.hostname===x || back.hostname.endsWith("."+x));
  if(!on && back) setTimeout(()=>location.replace(back.href), 400);        // a moment for the block to lift
});
check();
chrome.storage.onChanged.addListener((ch, area)=>{ if(area==="local" && (ch.session || ch.blockList)) check(); });
