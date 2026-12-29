// Locked uses the same colors as Lock In: light/dark and theme colors from the copy Lock In keeps in localStorage
// (same extension = same storage), so the first frame is already right. The accent color comes from chrome.storage.
(function(){
  const root = document.documentElement, r = root.style;
  const lum = (hex)=>{ const n = parseInt(String(hex).slice(1),16); return (0.299*(n>>16&255)+0.587*(n>>8&255)+0.114*(n&255))/255; };
  const DARK = {text:"#e8eaf0", muted:"#8b91a1", bg:"#0f1115", card:"#171a21"}, LIGHT = {text:"#1b1e25", muted:"#5f6674", bg:"#f3f4f7", card:"#ffffff"};
  function apply(th){
    th = th || {};
    const mode = th._mode || (lum(th.bg||"#0f1115") > .6 ? "light" : "dark");
    const t = {...(mode==="light" ? LIGHT : DARK), ...th};
    for(const k of ["text","muted","bg","card"]) r.setProperty("--"+k, t[k]);
    r.setProperty("--line", `color-mix(in srgb, ${t.text} ${mode==="light" ? 13 : 11}%, ${t.card})`);
    r.background = t.bg;
    root.classList.toggle("light", lum(t.bg) > .6);
  }
  function accent(c){
    if(!/^#[0-9a-f]{6}$/i.test(c||"")) c = "#7c9cff";
    let shown = c;
    if(root.classList.contains("light") && lum(c) > .62){
      const n = parseInt(c.slice(1),16), k = Math.max(.35, 1 - (lum(c) - .38)*1.15);
      shown = "#" + [n>>16&255, n>>8&255, n&255].map(v=>Math.round(v*k*.62).toString(16).padStart(2,"0")).join("");
    }
    r.setProperty("--accent", shown);
    r.setProperty("--on-accent", lum(shown) > .55 ? "#0b0d12" : "#ffffff");
  }
  try{ apply(JSON.parse(localStorage.getItem("lockin-theme")||"{}")); }catch(e){ apply({}); }
  window.LockedTheme = {apply, accent, refresh(){ try{ apply(JSON.parse(localStorage.getItem("lockin-theme")||"{}")); }catch(e){} }};
  // Default or Advanced mode, the same switch as Lock In (see LockInMode in boot.js). locked.css hides the extras in Default.
  const simple = ()=>{ try{ return localStorage.getItem("lockin-mode")!=="advanced"; }catch(e){ return true; } };
  const markMode = ()=> root.classList.toggle("simple", simple());
  markMode();
  addEventListener("storage", e=>{ if(e.key==="lockin-mode") markMode(); });
  // the tab icon: Locked's padlock in the same color as Lock In's star (Settings → Colors → Tab icon).
  // Lock In keeps that color in localStorage, so it's right from the start and changes live while Locked is open.
  const HEX = /^#[0-9a-f]{6}$/i;
  function icon(c){
    const l = document.querySelector('link[rel="icon"]'); if(!l || !HEX.test(c||"")) return;
    const svg = `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 24 24" fill="none" stroke="${c}" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><rect x="4.5" y="10.5" width="15" height="10" rx="2.5"/><path d="M8 10.5V7.5a4 4 0 0 1 8 0v3"/><path d="M12 14.5v2.5"/></svg>`;
    l.href = "data:image/svg+xml," + encodeURIComponent(svg);
  }
  let fav = null; try{ fav = localStorage.getItem("lockin-fav"); }catch(e){}
  icon(fav);
  addEventListener("storage", e=>{ if(e.key==="lockin-fav") icon(e.newValue); });
  try{
    chrome.storage.local.get(["accent","favColor"], v=>{
      accent(v.accent);
      if(!HEX.test(fav||"")) icon(HEX.test(v.favColor||"") ? v.favColor : v.accent);   // no saved color yet
    });
  }catch(e){ accent(); }
})();
