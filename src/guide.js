// "Show me around": a guided tour of Lock In, one thing at a time.
// A spotlight glides from feature to feature, an arrow points at it, and a small card explains it.
// Next / Back (or → ←), Esc to stop. Runs after the first setup, and any time from Settings.
// Steps whose part of the page isn't there (or is turned off) are skipped automatically.
const Guide = (()=>{
  const isMac = /Mac/i.test(navigator.platform);
  const STEPS = [
    {sel:"#search", title:"Search from here", text:"Your cursor is already in this box every time you open a tab, so just start typing. Your past searches show up as you type.", top:true},
    {sel:"#clock", title:"Your clock", text:"Scroll down from here to see the rest of Lock In: your tasks, schedule and calendar.", top:true},
    {sel:"#nowCard", title:"Right now", text:"What you should be doing at this moment, based on your schedule, and what's next."},
    {sel:"#weekCard", title:"This week", text:"How busy each of the next 7 days is. Busy days stand out, and clicking a day jumps to it on the calendar."},
    {sel:"#taskForm", title:"Add a task", text:"Type it and press Add. Put a time on the end, like \"math hw 5-6\", and it goes on your schedule too."},
    {sel:"#taskList li", title:"Your tasks", text:"Check things off as you finish. Hover a task for the 🕒 (give it a time) and ↻ (remind me to review it in 1, 3 and 7 days)."},
    {sel:"[data-tab='sugg']", title:"Suggestions", text:"Everything due in the next 10 days, a 5-day plan before each test, and big projects broken into steps. One click adds them to today."},
    {sel:".sched-card", title:"Your schedule", text:"Today's plan, hour by hour. Click Edit to change it for today, every week, or all days."},
    {sel:"#homeWrap", title:"Got home late?", text:"Slide this and everything after your usual time shifts to match. (Turn it on or off in Settings.)"},
    {sel:"#lockBtn", title:"Lock in", text:"A focus timer from 5 minutes to 5 hours. Start it, then work in other tabs: the toolbar icon counts down and you get a notification when it's done."},
    {sel:"#sleepBtn", title:"End of the day", text:"Tap this before bed: check off what you finished, move the rest to tomorrow, and log your bedtime."},
    {sel:".notes-card", title:"Notes", text:"Quick things you don't want to forget. Each note is its own entry. Click one to edit it."},
    {sel:".skills-card", title:"Skills to work on", text:"Things you want to get better at. Tick \"Practiced today\" to build a streak."},
    {sel:".focus-card", title:"Focus stats", text:"How long you actually focused today and this week, your streak, and time per class."},
    {sel:"#calGrid", title:"Your calendar", text:"Everything due this month at a glance. Click a day to see it, or add something due right below."},
    {sel:"#orbitCard", title:"The black hole", text:"Just for fun. In Settings → Colors you can match it to your theme, turn it off, or swap in your own animated scene."},
    {sel:"#settingsBtn", title:"Settings", text:`Colors, background, classes, Google sync and more. You can replay this tour from there anytime. One last tip: press ${isMac ? "⌘B" : "Ctrl+B"} on any website to add a task without leaving the page.`},
  ];
  let i = 0, list = [], root, spot, tip, busy = false;

  const visible = (el)=>{ if(!el) return false; const r = el.getBoundingClientRect(), cs = getComputedStyle(el); return r.width > 0 && r.height > 0 && cs.display!=="none" && cs.visibility!=="hidden"; };
  function build(){
    root = document.createElement("div"); root.className = "guide"; root.setAttribute("role","dialog"); root.setAttribute("aria-label","Lock In tour");
    root.innerHTML = `<div class="g-block"></div><div class="g-spot"></div>
      <div class="g-tip"><div class="g-arrow"></div>
        <div class="g-step"></div><h3 class="g-title"></h3><p class="g-text"></p>
        <div class="g-nav"><button class="ghost mini g-skip">End tour</button><span style="flex:1"></span>
          <button class="ghost mini g-back">← Back</button><button class="primary mini g-next">Next →</button></div></div>`;
    document.body.appendChild(root);
    spot = root.querySelector(".g-spot"); tip = root.querySelector(".g-tip");
    root.querySelector(".g-next").onclick = ()=>go(1);
    root.querySelector(".g-back").onclick = ()=>go(-1);
    root.querySelector(".g-skip").onclick = end;
    root.querySelector(".g-block").onclick = ()=>go(1);
    document.addEventListener("keydown", onKey, true);
    window.addEventListener("resize", place);
  }
  function onKey(e){
    if(!root) return;
    if(e.key==="Escape"){ e.preventDefault(); e.stopPropagation(); end(); }
    else if(e.key==="ArrowRight" || e.key==="Enter"){ e.preventDefault(); e.stopPropagation(); go(1); }
    else if(e.key==="ArrowLeft"){ e.preventDefault(); e.stopPropagation(); go(-1); }
  }
  const target = ()=> document.querySelector(list[i].sel);

  // put the spotlight on the target and the card next to it, with the arrow pointing at the target
  function place(){
    if(!root) return;
    const el = target(); if(!el) return;
    const r = el.getBoundingClientRect(), pad = 8, vw = innerWidth, vh = innerHeight;
    Object.assign(spot.style, {left:(r.left-pad)+"px", top:(r.top-pad)+"px", width:(r.width+pad*2)+"px", height:(r.height+pad*2)+"px"});
    const tw = tip.offsetWidth, th = tip.offsetHeight, gap = 18;
    let side = r.bottom + gap + th < vh ? "below" : r.top - gap - th > 0 ? "above" : (r.right + gap + tw < vw ? "right" : "left");
    let x, y;
    if(side==="below" || side==="above"){
      x = Math.min(vw - tw - 12, Math.max(12, r.left + r.width/2 - tw/2));
      y = side==="below" ? r.bottom + gap : r.top - gap - th;
    } else {
      x = side==="right" ? r.right + gap : r.left - gap - tw;
      y = Math.min(vh - th - 12, Math.max(12, r.top + r.height/2 - th/2));
    }
    tip.style.left = x+"px"; tip.style.top = y+"px"; tip.dataset.side = side;
    const arrow = tip.querySelector(".g-arrow");
    if(side==="below" || side==="above") arrow.style.left = Math.min(tw-22, Math.max(14, r.left + r.width/2 - x - 8))+"px", arrow.style.top = "";
    else arrow.style.top = Math.min(th-22, Math.max(14, r.top + r.height/2 - y - 8))+"px", arrow.style.left = "";
  }
  async function show(){
    busy = true;
    const s = list[i], el = target();
    tip.classList.add("g-out");                                       // fade the card out while the spotlight moves
    if(!s.top && typeof reveal==="function") reveal();
    if(s.sel==="[data-tab='sugg']" && typeof showTab==="function") showTab("tasks");
    el.scrollIntoView({behavior:"smooth", block: s.top ? "start" : "center"});
    if(s.top) window.scrollTo({top:0, behavior:"smooth"});
    await new Promise(r=>setTimeout(r, 380));
    tip.querySelector(".g-step").textContent = `${i+1} of ${list.length}`;
    tip.querySelector(".g-title").textContent = s.title;
    tip.querySelector(".g-text").textContent = s.text;
    tip.querySelector(".g-back").style.visibility = i ? "visible" : "hidden";
    tip.querySelector(".g-next").textContent = i===list.length-1 ? "Done ✓" : "Next →";
    place();
    requestAnimationFrame(()=>{ tip.classList.remove("g-out"); busy = false; });
  }
  function go(d){
    if(busy) return;
    if(i + d >= list.length) return end();
    if(i + d < 0) return;
    i += d; show();
  }
  function end(){
    if(!root) return;
    document.removeEventListener("keydown", onKey, true);
    window.removeEventListener("resize", place);
    root.classList.add("g-closing");
    const r = root; root = null; setTimeout(()=>r.remove(), 300);
    try{ localStorage.setItem("lockin-guided", "1"); }catch(e){}
    window.scrollTo({top:0, behavior:"smooth"});
    if(typeof focusSearch==="function") setTimeout(focusSearch, 350);
  }
  function start(){
    if(root) return;
    document.querySelectorAll(".overlay:not(#lockOverlay)").forEach(o=>o.classList.add("hidden"));
    if(typeof reveal==="function") reveal();
    list = STEPS.filter(s=>visible(document.querySelector(s.sel)) || (s.sel==="[data-tab='sugg']" && document.querySelector(s.sel)));
    if(!list.length) return;
    i = 0; build(); tip.classList.add("g-out"); show();
  }
  return { start, end };
})();
