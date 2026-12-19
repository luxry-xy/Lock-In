// Settings layout: tabs across the top, and every setting in its own card with a small picture of what it
// changes. It rearranges the settings that are already in newtab.html the first time Settings opens, so
// every button keeps its id and handler, and nothing extra runs while a new tab is loading.
const SettingsUI = (()=>{
  const SITE = "https://luxry-xy.github.io/Lock-In/";
  const TABS = [["look","Look"],["layout","Layout"],["planner","Planner"],["focus","Focus"],["sync","Sync"],["more","More"]];
  // match = how the section's heading starts in newtab.html
  const SPEC = [
    {match:"Light or dark", key:"mode", tab:"look", title:"Light or dark",
      desc:"A light or dark Lock In, or follow your computer's setting. Each mode keeps its own colors."},
    {match:"Colors", key:"accent", tab:"look", title:"Accent color",
      desc:"The color of buttons, checkmarks and highlights all over Lock In."},
    {key:"hole", tab:"look", title:"Black hole or neutron star",
      desc:"The animation under Notes. Pick a black hole or a neutron star, recolor it, turn it off, or swap in any scene you want.",
      guide:"guide.html#scene", guideText:"How to make your own scene"},
    {key:"colors", tab:"look", title:"Fine-tune colors",
      desc:"Change the text, clock, background and card colors one at a time."},
    {match:"Background", key:"background", tab:"look", title:"Background",
      desc:"What's behind everything: the art, plain dark, or a picture of your own."},
    {match:"Fonts", key:"fonts", tab:"look", title:"Fonts", badge:"New",
      desc:"Pick a font for headings, subheadings and everything else. Choose a ready-made one, type any Google Font or a font on your computer, or upload a font file."},
    {match:"Layout", key:"layout", tab:"layout", title:"Move things around",
      desc:"Drag a section to move it to another column. Switch one off to hide it. The arrow on a section hides parts of it, or adds your own tabs to Tasks.", guide:"guide.html#layout"},
    {match:"Got home", key:"home", tab:"planner", title:"Got home at"},
    {match:"Classes", key:"classes", tab:"planner", title:"Classes"},
    {match:"Block types", key:"blocks", tab:"planner", title:"Block types"},
    {match:"Quick add", key:"quickadd", tab:"focus", title:"Quick add",
      desc:"Add a task from any website without opening a new tab.", guide:"guide.html#quickadd"},
    {match:"During Lock in", key:"lockin", tab:"focus", title:"Block sites during Lock in",
      desc:"Turns on your BlockSite extension only while a focus session is running, then off again.", guide:"guide.html#blocksite"},
    {match:"Search", key:"search", tab:"focus", title:"Search",
      desc:"Google suggestions while you type, and the searches Lock In remembers."},
    {match:"To-do calendar", key:"todo", tab:"sync", title:"To-do calendar",
      desc:"Your Coming up list comes from a Google calendar named To-do. Paste its secret link once and it stays in sync.",
      guide:"guide.html#todo", steps:true},
    {key:"gsync", tab:"sync", title:"Google sync", badge:"Optional",
      desc:"Tasks you add here show up in Google Calendar, checking them off syncs back, and your Google Tasks show up here. Tick the box to also get an Inbox card for your email.",
      guide:"guide.html#sync"},
    {key:"files", tab:"sync", title:"Study files", badge:"New",
      desc:"Plans from a Claude chat (or anywhere) show up in Lock In by themselves: pick the folder they're saved in, or drop a file on the page.", guide:"guide.html#files"},
    {match:"Backup", key:"backup", tab:"sync", title:"Backup",
      desc:"A copy of your schedule and everything else, so you never have to rebuild it from scratch."},
    {match:"Other calendars", key:"calendars", tab:"sync", title:"Other calendars", badge:"Optional",
      desc:"Show today's events from other calendars, like school or sports, in your task list. One iCal link per line.",
      guide:"guide.html#calendars"},
  ];
  const $ = (id)=>document.getElementById(id);
  let built = false, current = null;

  function marker(key){ const h = document.createElement("h3"); h.dataset.key = key; return h; }
  function specFor(h){
    if(h.dataset.key) return SPEC.find(s=>s.key===h.dataset.key);
    const t = h.textContent.trim();
    return SPEC.find(s=>s.match && t.startsWith(s.match)) || {key:"x", tab:"more", title:(h.firstChild && h.firstChild.textContent || t).trim()};
  }

  function build(){
    if(built) return; built = true;
    const modal = document.querySelector("#settings .modal");
    modal.classList.add("set-modal");
    // split the big Colors section into its parts, and give Google sync its own card
    const holeTop = $("spacePick") || $("holeSeg"); if(holeTop) holeTop.before(marker("hole"));
    if($("themeGrid")) $("themeGrid").before(marker("colors"));
    const gs = $("tasksUrl") && $("tasksUrl").closest("details");
    if(gs) gs.before(marker("gsync"));
    if($("filesSetup")) $("filesSetup").before(marker("files"));

    // header: title, tour buttons, close; then tabs
    const head = document.createElement("div"); head.className = "set-top";
    const closeX = $("closeSettingsX"), guideBtn = $("guideBtn");     // grab these before they're moved
    const titleRow = closeX.parentElement;
    head.appendChild(titleRow);
    const help = guideBtn && guideBtn.parentElement;
    if(help){ help.classList.add("set-help"); titleRow.appendChild(help); }
    titleRow.appendChild(closeX);                         // ✕ always on the far right
    if($("closeSettings")) $("closeSettings").hidden = true;            // the ✕ does this now
    const nav = document.createElement("div"); nav.className = "set-tabs"; nav.setAttribute("role", "tablist");
    head.appendChild(nav);
    const panels = document.createElement("div"); panels.className = "set-panels";
    const panel = {};
    TABS.forEach(([k])=>{ const p = document.createElement("div"); p.className = "set-panel"; p.dataset.tab = k; panel[k] = p; panels.appendChild(p); });

    // the Save & sync row belongs with the sync settings
    const saveRow = $("saveSettings").parentElement, msg = $("settingsMsg"), ver = $("verLabel");
    // walk the old flat list and cut it into cards at each heading
    let card = null, body = null;
    const kids = [...modal.children];
    for(const el of kids){
      if(el===head || el===saveRow || el===msg || el===ver) continue;
      if(el.tagName==="H3"){
        const s = specFor(el);
        card = document.createElement("section"); card.className = "set-card"; card.dataset.key = s.key;
        if(el.id) card.id = el.id;                                      // e.g. "catsSec", used to jump straight there
        const art = (typeof LOCKIN_ART!=="undefined" && LOCKIN_ART[s.key]) || "";
        card.innerHTML = `<div class="set-head">${art ? `<div class="set-art">${art}</div>` : ""}<div class="set-info">
          <h3>${s.title}${s.badge ? ` <span class="set-badge">${s.badge}</span>` : ""}</h3>
          ${s.desc ? `<p class="set-desc">${s.desc}</p>` : ""}
          ${s.guide ? `<a class="set-guide" href="${SITE}${s.guide}" target="_blank" rel="noopener">${s.guideText || "Step-by-step guide"} <span aria-hidden="true">↗</span></a>` : ""}
        </div></div><div class="set-body"></div>`;
        card._spec = s; body = card.querySelector(".set-body");
        panel[s.tab].appendChild(card);
        el.remove();
        continue;
      }
      if(body) body.appendChild(el);
    }
    panel.sync.appendChild(saveRow); saveRow.appendChild(msg);          // the result shows right next to the button, not hidden at the bottom
    saveRow.classList.add("set-save");

    // tidy each card
    panels.querySelectorAll(".set-card").forEach(c=>{
      const s = c._spec, b = c.querySelector(".set-body");
      // headings without their own description use the gray line under them
      const first = b.firstElementChild;
      if(!s.desc && first && first.matches("div.small.muted") && !first.querySelector("input,button,select")){
        const p = document.createElement("p"); p.className = "set-desc"; p.innerHTML = first.innerHTML;
        c.querySelector(".set-info h3").after(p); first.remove();
      }
      // labels the card title already says
      b.querySelectorAll(":scope > div.small.muted").forEach(d=>{ if(d.textContent.trim()==="Accent") d.remove(); });
      const hl = b.querySelector("#holeSeg > span.small.muted"); if(hl && hl.textContent.trim()==="Black hole") hl.remove();
      // long setup steps: the guide link is the main way, the steps stay here folded up
      if(s.steps){ b.querySelectorAll(":scope > ol.steps").forEach(ol=>{
        const d = document.createElement("details"); d.className = "set-steps";
        d.innerHTML = `<summary>Show the steps here</summary>`; ol.before(d); d.appendChild(ol); }); }
      if(s.key==="gsync"){
        const d = b.querySelector("details"); if(d){
          d.classList.add("set-steps"); d.classList.remove("backup");
          const sm = d.querySelector("summary"); if(sm) sm.textContent = "Show the steps here";
          const url = d.querySelector("#tasksUrl"); if(url) b.prepend(url);
        }
      }
      // say what goes in each link box
      [["todoUrl","Paste your To-do calendar's secret iCal address"],["tasksUrl","Paste your Web app URL (ends in /exec)"],["icalUrls","Paste one iCal link per line"]].forEach(([id, text])=>{
        const inp = b.querySelector("#"+id); if(!inp || inp.previousElementSibling && inp.previousElementSibling.classList.contains("set-label")) return;
        const l = document.createElement("label"); l.className = "set-label"; l.htmlFor = id; l.textContent = text; inp.before(l);
      });
      if(!b.children.length) b.remove();
    });

    // tabs (only ones that have something in them)
    TABS.forEach(([k, label])=>{
      if(!panel[k].children.length){ panel[k].remove(); return; }
      const t = document.createElement("button");
      t.className = "set-tab"; t.type = "button"; t.dataset.tab = k; t.textContent = label; t.setAttribute("role", "tab");
      t.onclick = ()=>show(k);
      nav.appendChild(t);
    });
    nav.addEventListener("keydown", e=>{
      if(e.key!=="ArrowRight" && e.key!=="ArrowLeft") return;
      const ts = [...nav.children], i = ts.findIndex(t=>t.dataset.tab===current);
      const n = ts[(i + (e.key==="ArrowRight" ? 1 : ts.length-1)) % ts.length]; show(n.dataset.tab); n.focus();
    });
    modal.prepend(head);
    modal.appendChild(panels);
    if(ver){ ver.classList.add("set-ver"); modal.appendChild(ver); }
    let saved = null; try{ saved = localStorage.getItem("lockin-settab"); }catch(e){}
    show(panels.querySelector(`.set-panel[data-tab="${saved}"]`) ? saved : "look", true);
  }

  function show(k, quiet){
    current = k;
    document.querySelectorAll("#settings .set-tab").forEach(t=>{ const on = t.dataset.tab===k; t.classList.toggle("on", on); t.setAttribute("aria-selected", on); });
    document.querySelectorAll("#settings .set-panel").forEach(p=>{
      const on = p.dataset.tab===k;
      if(on && !p.classList.contains("on") && !quiet){ p.classList.remove("set-in"); void p.offsetWidth; p.classList.add("set-in"); }
      p.classList.toggle("on", on);
    });
    const ps = document.querySelector("#settings .set-panels"); if(ps && !quiet) ps.scrollTop = 0;
    try{ localStorage.setItem("lockin-settab", k); }catch(e){}
  }
  // open the tab that holds an element (for links that jump to one setting)
  function reveal(el){ build(); const p = el && el.closest(".set-panel"); if(p) show(p.dataset.tab); }

  return {build, show, reveal};
})();
