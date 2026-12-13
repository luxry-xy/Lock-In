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
  try{ chrome.storage.local.get("accent", v=>accent(v.accent)); }catch(e){ accent(); }
})();
