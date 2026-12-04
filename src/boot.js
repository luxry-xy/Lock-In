// Loads first (before the stylesheet) so nothing makes it wait. It watches the page being built and puts
// the cursor in the search bar the moment the search bar exists — you can type before anything else is ready.
// It also draws the clock and applies your colors as soon as those exist.
(function(){
  let focused = false, clocked = false;
  const go = ()=>{
    if(!focused){ const s = document.getElementById("search"); if(s){ s.focus({preventScroll:true}); focused = true; } }
    if(!clocked && window.ClockFace){
      const c = document.getElementById("clock");
      if(c){
        const now = new Date(), txt = `${now.getHours()%12 || 12}:${String(now.getMinutes()).padStart(2,"0")}`;
        c.dataset.t = txt; c.innerHTML = ClockFace.svg(txt) + `<span class="ampm">${now.getHours()<12?"AM":"PM"}</span>`;
        clocked = true;
      }
    }
    if(focused && clocked) mo.disconnect();
  };
  const mo = new MutationObserver(go);
  mo.observe(document.documentElement, {childList:true, subtree:true});
  go();
  try{
    const th = JSON.parse(localStorage.getItem("lockin-theme")||"{}"), r = document.documentElement.style;
    for(const k of ["text","muted","clock","bg","card"]) if(th[k]) r.setProperty("--"+k, th[k]);
    if(th.bg) r.background = th.bg;
    if(localStorage.getItem("lockin-bg")==="blank") document.documentElement.classList.add("no-art-early");   // no flash of art when it's off
  }catch(e){}
  if(document.readyState==="loading") document.addEventListener("DOMContentLoaded", ()=>{ go(); mo.disconnect(); }, {once:true});
  else { go(); mo.disconnect(); }
})();
