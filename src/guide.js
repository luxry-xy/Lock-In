// "Show me around": a guided tour of Lock In, one thing at a time.
// A spotlight glides from feature to feature with a little bounce, the card slides along with it, and at the
// end it opens Settings and flips through each tab. Next / Back, the arrow keys, the dots, or a click anywhere
// moves it along; Esc stops it. Steps whose part of the page isn't there (or is turned off) are skipped.
const Guide = (()=>{
  const isMac = /Mac/i.test(navigator.platform);
  const STEPS = [
    {sel:"#search", icon:"🔍", title:"Search from here", text:"Your cursor is already in this box every time you open a tab, so just start typing. Your past searches show up as you type.", top:true},
    {sel:"#clock", icon:"🕒", title:"Your clock", text:"Scroll down from here to see the rest of Lock In: your tasks, schedule and calendar.", top:true},
    {sel:"#nowCard", icon:"📍", title:"Right now", text:"What you should be doing at this moment, based on your schedule, and what's next."},
    {sel:"#weekCard", icon:"📅", title:"This week", text:"How busy each of the next 7 days is. Busy days stand out, and clicking a day jumps to it on the calendar."},
    {sel:"#taskForm", icon:"✏️", title:"Add a task", text:"Type it and press Add. Put a time on the end, like \"math hw 5-6\", and it goes on your schedule too."},
    {sel:"#taskList li", icon:"✅", title:"Your tasks", text:"Check things off as you finish. Hover a task for the 🕒 (give it a time) and ↻ (remind me to review it in 1, 3 and 7 days)."},
    {sel:"[data-tab='sugg']", icon:"💡", title:"Suggestions", text:"Everything due in the next 10 days, a 5-day plan before each test, and big projects broken into steps. One click adds them to today."},
    {sel:".sched-card", icon:"🗓️", title:"Your schedule", text:"Today's plan, hour by hour. Click Edit to change it for today, every week, or all days."},
    {sel:"#homeWrap", icon:"🏠", title:"Got home late?", text:"Slide this and everything after your usual time shifts to match."},
    {sel:"#lockBtn", icon:"🔒", title:"Lock in", text:"A focus timer from 5 minutes to 5 hours. Start it, then work in other tabs: the toolbar icon counts down and you get a notification when it's done."},
    {sel:"#sleepBtn", icon:"🌙", title:"End of the day", text:"Tap this before bed: check off what you finished, move the rest to tomorrow, and log your bedtime."},
    {sel:".notes-card", icon:"📝", title:"Notes", text:"Quick things you don't want to forget. Each note is its own entry. Click one to edit it."},
    {sel:".skills-card", icon:"🎯", title:"Skills to work on", text:"Things you want to get better at. Tick \"Practiced today\" to build a streak."},
    {sel:".focus-card", icon:"📊", title:"Focus stats", text:"How long you actually focused today and this week, your streak, and time per class."},
    {sel:"#calGrid", icon:"🗓", title:"Your calendar", text:"Everything due this month at a glance. Click a day to see it, or add something due right below."},
    {sel:"#orbitCard", icon:"🕳️", title:"The black hole", text:"Just for fun. Click it! You can switch it to a neutron star, recolor it, turn it off, or swap in your own animated scene."},
    {sel:"#settingsBtn", icon:"⚙️", title:"Settings", text:"Everything you can change lives in here. Let's take a quick peek inside →"},
    // inside Settings: one stop per tab
    {settings:"look", icon:"🎨", title:"Look", text:"Your accent color, the black hole (or your own scene), text and card colors, and the background. Each card has a little picture of what it changes."},
    {settings:"planner", icon:"🧭", title:"Planner", text:"Your classes and which ones are big, the block types in your schedule, and the Got home at slider."},
    {settings:"focus", icon:"🎧", title:"Focus", text:`Quick add (press ${isMac ? "⌘B" : "Ctrl+B"} on any website to add a task), blocking distracting sites during Lock in, and search.`},
    {settings:"sync", icon:"🔗", title:"Sync", text:"Connect your To-do calendar and Google. Anything that takes more than a click has a Step-by-step guide button that walks you through it."},
    {sel:"#guideBtn", icon:"🎉", title:"You're all set", text:"That's the whole tour. Replay it from here anytime. Now go lock in."},
  ];
  let i = 0, list = [], root, spot, tip, dots, busy = false, openedSettings = false;

  const visible = (el)=>{ if(!el) return false; const r = el.getBoundingClientRect(), cs = getComputedStyle(el); return r.width > 0 && r.height > 0 && cs.display!=="none" && cs.visibility!=="hidden"; };
  const settingsEl = ()=> document.getElementById("settings");
  const sel = (s)=> s.settings ? "#settings .set-panels" : s.sel;
  const target = ()=> document.querySelector(sel(list[i]));
  const wait = (ms)=> new Promise(r=>setTimeout(r, ms));
  // slide the Settings window over so the tour card fits beside it
  function aside(on){
    const m = document.querySelector("#settings .modal"); if(!m) return false;
    if(!on){ m.style.transform = ""; return false; }
    const need = (tip ? tip.offsetWidth : 340) + 44, free = (innerWidth - m.offsetWidth)/2;
    const shift = Math.max(0, Math.min(need - free, free - 12));
    const was = m.style.transform;
    m.style.transform = shift ? `translateX(${-shift}px)` : "";
    return was !== m.style.transform;
  }

  function build(){
    root = document.createElement("div"); root.className = "guide"; root.setAttribute("role","dialog"); root.setAttribute("aria-label","Lock In tour");
    root.innerHTML = `<div class="g-block"></div><div class="g-spot"></div>
      <div class="g-tip"><div class="g-arrow"></div>
        <div class="g-dots" role="tablist"></div>
        <div class="g-body"><div class="g-head"><span class="g-icon"></span><div><div class="g-step"></div><h3 class="g-title"></h3></div></div>
        <p class="g-text"></p></div>
        <div class="g-nav"><button class="ghost mini g-skip">End tour</button><span style="flex:1"></span>
          <button class="ghost mini g-back">←</button><button class="primary mini g-next">Next →</button></div></div>`;
    document.body.appendChild(root);
    spot = root.querySelector(".g-spot"); tip = root.querySelector(".g-tip"); dots = root.querySelector(".g-dots");
    dots.innerHTML = list.map((s, k)=>`<button class="g-dot" data-k="${k}" aria-label="Step ${k+1}: ${s.title}" title="${s.title}"></button>`).join("");
    dots.onclick = (e)=>{ const d = e.target.closest(".g-dot"); if(d) jump(+d.dataset.k); };
    root.querySelector(".g-next").onclick = ()=>go(1);
    root.querySelector(".g-back").onclick = ()=>go(-1);
    root.querySelector(".g-skip").onclick = ()=>end(false);
    root.querySelector(".g-block").onclick = ()=>go(1);           // click anywhere to keep going
    document.addEventListener("keydown", onKey, true);
    window.addEventListener("resize", onResize);
  }
  function onResize(){ if(list[i] && list[i].settings) aside(true); place(); }
  function onKey(e){
    if(!root) return;
    if(e.key==="Escape"){ e.preventDefault(); e.stopPropagation(); end(false); }
    else if(e.key==="ArrowRight" || e.key==="Enter" || e.key===" "){ e.preventDefault(); e.stopPropagation(); go(1); }
    else if(e.key==="ArrowLeft"){ e.preventDefault(); e.stopPropagation(); go(-1); }
  }

  // spotlight the target, then put the card beside it with the arrow pointing at it
  function place(){
    if(!root) return;
    const el = target(); if(!el) return;
    const r = el.getBoundingClientRect(), pad = 8, vw = innerWidth, vh = innerHeight;
    Object.assign(spot.style, {left:(r.left-pad)+"px", top:(r.top-pad)+"px", width:(r.width+pad*2)+"px", height:(r.height+pad*2)+"px"});
    const tw = tip.offsetWidth, th = tip.offsetHeight, gap = 20;
    const fits = {below: r.bottom + gap + th < vh, above: r.top - gap - th > 0, right: r.right + gap + tw < vw, left: r.left - gap - tw > 0};
    const side = list[i].settings ? (fits.right ? "right" : fits.left ? "left" : "inside")
      : fits.below ? "below" : fits.above ? "above" : fits.right ? "right" : fits.left ? "left" : "inside";
    let x, y;
    if(side==="below" || side==="above"){
      x = Math.min(vw - tw - 12, Math.max(12, r.left + r.width/2 - tw/2));
      y = side==="below" ? r.bottom + gap : r.top - gap - th;
    } else if(side==="inside"){                                     // no room beside it: float over the bottom of it
      x = Math.min(vw - tw - 12, Math.max(12, r.left + r.width/2 - tw/2)); y = Math.min(vh - th - 16, r.bottom - th - 16);
    } else {
      x = side==="right" ? r.right + gap : r.left - gap - tw;
      y = Math.min(vh - th - 12, Math.max(12, r.top + Math.min(r.height/2, 140) - th/2));
    }
    tip.style.left = x+"px"; tip.style.top = y+"px"; tip.dataset.side = side;
    const arrow = tip.querySelector(".g-arrow");
    if(side==="below" || side==="above") arrow.style.left = Math.min(tw-22, Math.max(14, r.left + r.width/2 - x - 8))+"px", arrow.style.top = "";
    else arrow.style.top = Math.min(th-22, Math.max(14, r.top + Math.min(r.height/2, 140) - y - 8))+"px", arrow.style.left = "";
  }

  async function show(dir){
    busy = true;
    const s = list[i];
    tip.classList.add("g-moving"); tip.dataset.dir = dir < 0 ? "back" : "fwd";
    // Settings opens for the Settings stops, and closes again when you go back out of them
    const ov = settingsEl();
    if(s.settings || s.sel==="#guideBtn"){
      if(ov && ov.classList.contains("hidden") && typeof openSettings==="function"){ openSettings(); openedSettings = true; await wait(120); }
      if(typeof SettingsUI!=="undefined") SettingsUI.show(s.settings || "look");
      document.querySelectorAll("#settings .set-tab").forEach(t=>t.classList.toggle("g-ping", !!s.settings && t.dataset.tab===s.settings));
      if(aside(!!s.settings)) await wait(260);
    } else {
      aside(false);
      if(openedSettings && ov && !ov.classList.contains("hidden")){ ov.classList.add("hidden"); openedSettings = false; }
      if(!s.top && typeof reveal==="function") reveal();
      if(s.sel==="[data-tab='sugg']" && typeof showTab==="function") showTab("tasks");
      const el = target();
      el.scrollIntoView({behavior:"smooth", block: s.top ? "start" : "center"});
      if(s.top) window.scrollTo({top:0, behavior:"smooth"});
    }
    await wait(260);
    // swap the words while the card is mid-glide
    tip.querySelector(".g-icon").textContent = s.icon || "";
    tip.querySelector(".g-step").textContent = s.settings ? `Settings · ${i+1} of ${list.length}` : `${i+1} of ${list.length}`;
    tip.querySelector(".g-title").textContent = s.title;
    tip.querySelector(".g-text").textContent = s.text;
    tip.querySelector(".g-back").style.visibility = i ? "visible" : "hidden";
    tip.querySelector(".g-next").textContent = i===list.length-1 ? "Done ✓" : "Next →";
    dots.querySelectorAll(".g-dot").forEach((d, k)=>{ d.classList.toggle("on", k===i); d.classList.toggle("done", k<i); });
    place();
    spot.classList.remove("g-pop"); void spot.offsetWidth; spot.classList.add("g-pop");   // a little ripple when it lands
    requestAnimationFrame(()=>{ tip.classList.remove("g-moving"); setTimeout(()=>{ busy = false; }, 120); });
    setTimeout(place, 560);                                          // line up again once anything sliding has settled
  }
  function go(d){
    if(busy) return;
    if(i + d >= list.length) return end(true);
    if(i + d < 0) return;
    i += d; show(d);
  }
  function jump(k){ if(busy || k===i) return; const d = k > i ? 1 : -1; i = k; show(d); }

  // a quick burst of confetti in your colors when you finish
  function confetti(){
    if(matchMedia("(prefers-reduced-motion: reduce)").matches) return;
    const box = document.createElement("div"); box.className = "g-confetti";
    const cs = getComputedStyle(document.documentElement);
    const cols = [cs.getPropertyValue("--accent"), cs.getPropertyValue("--text"), "#ffd166", "#5ee0a8", "#f78fb3"].map(c=>c.trim()).filter(Boolean);
    for(let k=0; k<48; k++){
      const p = document.createElement("i");
      p.style.cssText = `left:${50 + (Math.random()-.5)*30}%;background:${cols[k % cols.length]};--dx:${(Math.random()-.5)*640}px;--dy:${-200 - Math.random()*320}px;--r:${Math.random()*720-360}deg;animation-delay:${Math.random()*120}ms;${Math.random()<.4?"border-radius:50%;":""}`;
      box.appendChild(p);
    }
    document.body.appendChild(box); setTimeout(()=>box.remove(), 1900);
  }
  function end(finished){
    if(!root) return;
    document.removeEventListener("keydown", onKey, true);
    window.removeEventListener("resize", onResize);
    document.querySelectorAll("#settings .g-ping").forEach(t=>t.classList.remove("g-ping"));
    aside(false);
    root.classList.add("g-closing");
    const r = root; root = null; setTimeout(()=>r.remove(), 300);
    if(openedSettings){ const ov = settingsEl(); if(ov) ov.classList.add("hidden"); openedSettings = false; }
    try{ localStorage.setItem("lockin-guided", "1"); }catch(e){}
    if(finished) confetti();
    window.scrollTo({top:0, behavior:"smooth"});
    if(typeof focusSearch==="function") setTimeout(focusSearch, 350);
  }
  function start(){
    if(root) return;
    document.querySelectorAll(".overlay:not(#lockOverlay)").forEach(o=>o.classList.add("hidden"));
    openedSettings = false;
    if(typeof reveal==="function") reveal();
    if(typeof SettingsUI!=="undefined") SettingsUI.build();         // so the Settings tabs exist to visit
    list = STEPS.filter(s=>{
      if(s.settings) return !!document.querySelector(`#settings .set-tab[data-tab="${s.settings}"]`);
      if(s.sel==="#guideBtn") return !!document.getElementById("guideBtn") && typeof SettingsUI!=="undefined";
      return visible(document.querySelector(s.sel)) || (s.sel==="[data-tab='sugg']" && document.querySelector(s.sel));
    });
    if(!list.length) return;
    i = 0; build(); tip.classList.add("g-moving"); show(1);
  }
  return { start, end };
})();
