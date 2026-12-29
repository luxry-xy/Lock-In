// Settings layout: tabs across the top, and every setting in its own card with a small picture of what it
// changes. It rearranges the settings that are already in newtab.html the first time Settings opens, so
// every button keeps its id and handler, and nothing extra runs while a new tab is loading.
const SettingsUI = (()=>{
  const SITE = "https://luxry-xy.github.io/Lock-In/";
  const TABS = [["look","Look"],["layout","Layout"],["planner","Planner"],["focus","Focus"],["sync","Sync"],["more","More"]];
  // match = how the section's heading starts in newtab.html. basic = shows in Default mode too (the rest is Advanced only)
  const SPEC = [
    {match:"Light or dark", key:"mode", basic:true, tab:"look", title:"Light or dark",
      desc:"A light or dark Lock In, or follow your computer's setting. Each mode keeps its own colors."},
    {match:"Colors", key:"accent", basic:true, tab:"look", title:"Accent color",
      desc:"The color of buttons, checkmarks and highlights all over Lock In."},
    {key:"hole", tab:"look", title:"Black hole or neutron star",
      desc:"The animation under Notes. Pick a black hole or a neutron star, recolor it, turn it off, or swap in any scene you want.",
      guide:"guide.html#scene", guideText:"How to make your own scene"},
    {key:"colors", tab:"look", title:"Fine-tune colors",
      desc:"Change the text, clock, background and card colors one at a time."},
    {match:"Background", key:"background", basic:true, tab:"look", title:"Background",
      desc:"What's behind everything: the art, plain dark, or a picture of your own."},
    {match:"Fonts", key:"fonts", tab:"look", title:"Fonts", badge:"New",
      desc:"Pick a font for headings, subheadings and everything else. Choose a ready-made one, type any Google Font or a font on your computer, or upload a font file."},
    {match:"Layout", key:"layout", tab:"layout", title:"Move things around",
      desc:"Drag a section to move it to another column. Switch one off to hide it. The arrow on a section hides parts of it, or adds your own tabs to Tasks.", guide:"guide.html#layout"},
    {match:"Got home", key:"home", tab:"planner", title:"Got home at"},
    {match:"Bedtime", key:"balance", basic:true, tab:"planner", title:"Bedtime and balance", badge:"New",
      desc:"Lock In plans your work to be done before you wind down for bed, keeps your free time free, and only plans as much as you can finish in a day. When there's more than that, the stuff that isn't due yet moves to a lighter day. If you keep ending up with leftovers or late nights, it plans a little less."},
    {match:"Spaced review", key:"spaced", tab:"planner", title:"Spaced review", badge:"New",
      desc:"Stuff you studied comes back for short reviews, further apart each time, so it sticks for the final instead of fading in a week."},
    {match:"Mistake log", key:"mistakes", tab:"planner", title:"Mistake log", badge:"New",
      desc:"In Locked, write down what you missed on a test or homework and why. It comes back for short reviews until you've got it, so you study your weak spots."},
    {match:"Honest time guesses", key:"guesses", tab:"planner", title:"Honest time guesses", badge:"New",
      desc:"Lock In compares how long you planned with how long it really took. If a class always runs over, new tasks for it get more time."},
    {match:"Weekly recap", key:"recap", tab:"planner", title:"Weekly recap", badge:"New",
      desc:"A short card at the top of your planner once a week: what you finished, what kept getting pushed, and what's coming up."},
    {match:"School breaks", key:"schoolbreaks", tab:"planner", title:"School breaks", badge:"New",
      desc:"Set the dates once. Classes come off your schedule for those days, a light plan goes on, and everything's back by itself after."},
    {match:"Auto-schedule tasks", key:"autosched", basic:true, tab:"planner", title:"Auto-schedule tasks", badge:"New",
      desc:"Every task you add gets a real time in today's schedule, in the next open spot that fits."},
    {match:"Breaks and check-ins", key:"breaks", tab:"planner", title:"Breaks and check-ins", badge:"New",
      desc:"Your schedule gets short breaks instead of being jam-packed, and when a study block ends, Lock In checks in for 2 minutes before it moves on."},
    {match:"Checklist blocks", key:"routines", tab:"planner", title:"Checklist blocks", badge:"New",
      desc:"One block in your schedule for a few small things you do every day, like reading, exercise and packing your bag. Click the block to check each one off. It starts fresh every day."},
    {match:"Classes", key:"classes", basic:true, tab:"planner", title:"Classes"},
    {match:"Block types", key:"blocks", tab:"planner", title:"Block types"},
    {match:"Easy start", key:"easy", basic:true, tab:"focus", title:"Easy start", badge:"New",
      desc:"For when you can't get going. Every task gets a tiny first step and a button that only asks for 5 minutes. After that you can stop or keep going."},
    {match:"Quick add", key:"quickadd", basic:true, tab:"focus", title:"Quick add",
      desc:"Add a task from any website without opening a new tab.", guide:"guide.html#quickadd"},
    {match:"During Lock in", key:"lockin", basic:true, tab:"focus", title:"Block sites during Lock in",
      desc:"Add the sites that distract you. They're blocked while a focus session runs and come back when it ends or you pause. If you use the BlockSite extension, Lock In can switch it on and off too.", guide:"guide.html#blocksite"},
    {match:"Fade into space", key:"lockart", tab:"focus", title:"Fade into space", badge:"New",
      desc:"When you press Start, the timer fades away over 2 seconds into the black hole or neutron star, full screen. Press Esc or Back to timer to see the clock again. Pausing brings it back too."},
    {match:"Search", key:"search", basic:true, tab:"focus", title:"Search",
      desc:"Google suggestions while you type, and the searches Lock In remembers."},
    {match:"To-do calendar", key:"todo", tab:"sync", title:"To-do calendar",
      desc:"Your Coming up list comes from a Google calendar named To-do. Paste its secret link once and it stays in sync.",
      guide:"guide.html#todo", steps:true},
    {key:"gsync", basic:true, tab:"sync", title:"Google sync", badge:"Optional",
      desc:"What's due goes into Google Tasks (Google Calendar shows it under Tasks), and it works both ways: change something in Google Tasks and Lock In follows. Tick the boxes for your schedule, email and Canvas.",
      guide:"guide.html#sync"},
    {key:"phone", basic:true, tab:"sync", title:"Lock In on your phone", badge:"New",
      desc:"Your tasks, schedule, calendar, tests and notes as an app on your Home Screen. Check something off on your phone and it's checked off here too.", guide:"guide.html#phone"},
    {key:"files", tab:"sync", title:"Study files", badge:"New",
      desc:"Plans from a Claude chat (or anywhere) show up in Lock In by themselves: pick the folder they're saved in, or drop a file on the page.", guide:"guide.html#files"},
    {match:"Backup", key:"backup", basic:true, tab:"sync", title:"Backup",
      desc:"A copy of your schedule and everything else, so you never have to rebuild it from scratch."},
    {match:"Other calendars", key:"calendars", tab:"sync", title:"Other calendars", badge:"Optional",
      desc:"Show today's events from other calendars, like school or sports, in your task list. One iCal link per line.",
      guide:"guide.html#calendars"},
  ];
  // Advanced things that keep running while Default hides their settings, so Default can say so
  const RUNNING = {home:()=>state.homeOn, spaced:()=>state.srOn!==false, mistakes:()=>state.missOn!==false && (state.mistakes||[]).length, guesses:()=>state.guessOn!==false, breaks:()=>state.autoBreaks!==false,
    schoolbreaks:()=>(state.schoolBreaks||[]).some(b=>b.from && b.to), lockart:()=>state.lockArt!==false};
  // other words people type for a setting, so search finds it without the exact name
  const WORDS = {mode:"dark mode light mode theme night day appearance", accent:"theme highlight colour", hole:"space scene animation wallpaper", colors:"theme colour text clock cards", background:"wallpaper art image photo picture",
    fonts:"typeface text style letters google fonts", layout:"rearrange reorder move hide show sections columns cards widgets", home:"after school arrive slider", balance:"sleep wind down daily limit cap workload too much work", spaced:"repetition flashcards memory studying",
    mistakes:"wrong answers errors missed", guesses:"estimate how long duration", recap:"summary review of the week", schoolbreaks:"vacation holiday winter spring summer no school", autosched:"automatic plan time tasks schedule",
    breaks:"rest pause check in", routines:"daily routine habits workout list", classes:"subjects courses school semester keywords class colors", blocks:"schedule types homework flex", easy:"procrastination start 5 minutes first step", quickadd:"shortcut keyboard hotkey add task",
    lockin:"blocksite blocker distractions websites focus session", lockart:"full screen timer animation black hole neutron star", search:"google suggestions history clear",
    todo:"ical coming up google calendar", gsync:"google tasks calendar script email gmail canvas connect", phone:"iphone mobile app qr code android", files:"folder claude markdown upload import",
    backup:"save restore export import download google drive", calendars:"ical events school sports google calendar"};
  const PLAIN = new Set(["on","off","custom","cancel","use it","show","color"]);      // names that say nothing on their own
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
    if($("phoneSetup")) $("phoneSetup").before(marker("phone"));
    if($("filesSetup")) $("filesSetup").before(marker("files"));

    // header: title, tour buttons, close; then tabs
    const head = document.createElement("div"); head.className = "set-top";
    const closeX = $("closeSettingsX"), guideBtn = $("guideBtn");     // grab these before they're moved
    const titleRow = closeX.parentElement;
    head.appendChild(titleRow);
    const help = guideBtn && guideBtn.parentElement;
    if(help){ help.classList.add("set-help"); titleRow.appendChild(help); }
    titleRow.appendChild(closeX);                         // ✕ always on the far right
    titleRow.insertBefore(searchBox(), help || closeX);     // on the right: just the icon until you press it
    if($("closeSettings")) $("closeSettings").hidden = true;            // the ✕ does this now
    const nav = document.createElement("div"); nav.className = "set-tabs"; nav.setAttribute("role", "tablist");
    const md = document.createElement("div"); md.className = "row-c seg set-mode"; md.setAttribute("role", "group"); md.setAttribute("aria-label", "Default or Advanced");
    md.innerHTML = `<button type="button" class="ghost mini" data-uimode="default">Default</button><button type="button" class="ghost mini" data-uimode="advanced">Advanced</button><span class="small muted" id="setModeNote" role="status"></span>`;
    modal.addEventListener("click", e=>{ const b = e.target.closest("[data-uimode]"); if(b) modeNote(b.dataset.uimode==="default"); });
    head.appendChild(md);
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
        card = document.createElement("section"); card.className = "set-card" + (s.basic ? "" : " adv"); card.dataset.key = s.key;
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
      if(!panel[k].querySelector(".set-card:not(.adv)")) t.classList.add("adv");       // nothing basic in it: an Advanced tab
      nav.appendChild(t);
    });
    nav.addEventListener("keydown", e=>{
      if(e.key!=="ArrowRight" && e.key!=="ArrowLeft") return;
      const ts = [...nav.children].filter(t=>t.offsetParent), i = ts.findIndex(t=>t.dataset.tab===current);
      const n = ts[(i + (e.key==="ArrowRight" ? 1 : ts.length-1)) % ts.length]; show(n.dataset.tab); n.focus();
    });
    modal.prepend(head);
    modal.appendChild(panels);
    const found = document.createElement("div"); found.id = "setFound"; found.className = "set-found"; found.setAttribute("role", "listbox"); found.setAttribute("aria-label", "Settings found"); found.hidden = true;
    found.addEventListener("click", e=>{ const b = e.target.closest(".set-hit"); if(b) pick(+b.dataset.i); });
    modal.appendChild(found);
    new MutationObserver(()=>{ if($("settings").classList.contains("hidden")) clearSearch(); }).observe($("settings"), {attributes:true, attributeFilter:["class"]});   // starts empty next time
    if(ver){ ver.classList.add("set-ver"); modal.appendChild(ver); }
    let saved = null; try{ saved = localStorage.getItem("lockin-settab"); }catch(e){}
    show(panels.querySelector(`.set-panel[data-tab="${saved}"]`) ? saved : "look", true);
  }

  // what the mode you just pressed means: shows for a moment, then fades out
  let noteFade = null;
  function modeNote(simple){
    const n = $("setModeNote"); n.textContent = simple ? "Just the basics. Everything you set up in Advanced is kept." : "Every feature and setting.";
    if(noteFade) noteFade.cancel();
    noteFade = n.animate([{opacity:0}, {opacity:1, offset:.05}, {opacity:1, offset:.8}, {opacity:0}], {duration:3500, easing:"ease"});
  }
  // Default / Advanced: light up the switch, and in Default list what each tab has more of (and what's still running)
  function mode(){
    if(!built) return;
    const simple = LockInMode.isSimple();
    document.querySelectorAll("#settings .adv-peek").forEach(el=>el.classList.remove("adv-peek"));
    document.querySelectorAll("#settings .set-mode [data-uimode]").forEach(b=>{ const on = (b.dataset.uimode==="default")===simple; b.classList.toggle("on", on); b.setAttribute("aria-pressed", on); });
    document.querySelectorAll("#settings .set-panel").forEach(p=>{
      const old = p.querySelector(".mode-more"); if(old) old.remove(); if(!simple) return;
      const cards = [...p.querySelectorAll(".set-card.adv")].map(c=>c._spec), on = cards.filter(s=>RUNNING[s.key] && RUNNING[s.key]()).map(s=>s.title);
      const names = cards.filter(s=>s.key!=="todo").map(s=>s.title);
      if(p.dataset.tab==="sync"){ names.unshift("Email", "Canvas"); if(state.canvasOn) on.unshift("Canvas"); if(state.mailOn) on.unshift("Email"); }
      if(!names.length) return;
      const d = document.createElement("div"); d.className = "mode-more small muted";
      d.innerHTML = `<div><b>More in Advanced:</b> ${names.join(", ")}.${on.length ? `<br>Still on in the background: ${on.join(", ")}.` : ""}</div><button type="button" class="ghost mini" data-uimode="advanced">Switch to Advanced</button>`;
      const save = p.querySelector(".set-save"); save ? save.before(d) : p.appendChild(d);
    });
    const t = document.querySelector(`#settings .set-tab[data-tab="${current}"]`);
    if(simple && t && t.classList.contains("adv")) show("look", true);
    if($("setSearch").value) search();                                  // same search, new mode
  }

  // ===== search: finds a setting in any tab, by its name, what it does, or another word for it =====
  let hits = [], at = 0;
  function searchBox(){
    const w = document.createElement("div"); w.className = "set-search";
    w.innerHTML = `<button type="button" id="setSearchGo" class="ghost mini" title="Search settings" aria-label="Search settings" aria-expanded="false"><svg viewBox="0 0 24 24" aria-hidden="true"><circle cx="11" cy="11" r="6.5"/><path d="M16 16l4.5 4.5"/></svg></button>
      <input id="setSearch" type="text" placeholder="Search settings" role="combobox" aria-label="Search settings" aria-controls="setFound" aria-expanded="false" aria-autocomplete="list" autocomplete="off" autocapitalize="off" spellcheck="false">
      <button type="button" id="setSearchX" aria-label="Close search"><svg viewBox="0 0 24 24" aria-hidden="true"><path d="M7 7l10 10M17 7L7 17"/></svg></button>`;
    const inp = w.querySelector("input");
    inp.addEventListener("input", ()=>{ at = 0; search(); });
    inp.addEventListener("keydown", e=>{
      if(e.key==="Escape"){ e.preventDefault(); e.stopPropagation(); clearSearch(); $("setSearchGo").focus(); }      // the first Esc closes the search, the next one closes Settings
      else if(e.key==="Enter" && !e.isComposing){ e.preventDefault(); if(hits.length) pick(at); }
      else if((e.key==="ArrowDown" || e.key==="ArrowUp") && hits.length){ e.preventDefault(); aim((at + (e.key==="ArrowDown" ? 1 : hits.length-1)) % hits.length); }
    });
    w.querySelector("#setSearchGo").onclick = ()=>{ openBar(true); inp.focus(); };
    w.querySelector("#setSearchX").onclick = ()=>{ clearSearch(); $("setSearchGo").focus(); };
    w.addEventListener("focusout", e=>{ if(!inp.value && document.hasFocus() && !w.contains(e.relatedTarget)) openBar(false); });      // clicked away without typing: back to the icon
    return w;
  }
  function openBar(on){ document.querySelector("#settings .set-search").classList.toggle("open", on); $("setSearchGo").setAttribute("aria-expanded", on); }
  const plain = (t)=>String(t).toLowerCase().normalize("NFD").replace(/[\u0300-\u036f]/g, "").replace(/[-’']/g, "").replace(/[^a-z0-9]+/g, " ").trim();
  // the name on a setting, without the gray explanation or a menu's choices
  function nameOf(el){
    const b = el.querySelector("b"); if(b) return b.textContent.trim();
    const c = el.cloneNode(true); c.querySelectorAll("select,input,svg,i,small,.muted,.small,[id$=V]").forEach(x=>x.remove());
    return (c.firstElementChild && !c.firstChild.textContent.trim() ? c.firstElementChild : c).textContent.replace(/^\s*\+\s*/, "").replace(/\s+/g, " ").trim();
  }
  // switched away inside its card right now (Default mode hiding it doesn't count)
  function away(el, card){
    for(let x = el; x && x!==card; x = x.parentElement) if(x.hidden || (!x.classList.contains("adv") && getComputedStyle(x).display==="none")) return true;
    return false;
  }
  // read fresh each time, since lists, layout and switches change while Settings is open
  function index(){
    const out = [], add = (o)=>{ out.push({...o, t:plain(o.title), k:plain(o.words||""), d:plain(o.desc||"")}); };
    add({el:document.querySelector("#settings .set-mode"), title:"Default or Advanced mode", where:"Top of Settings", words:"simple basic everything show all settings"});
    if($("guideBtn")) add({el:$("guideBtn"), title:"Show me around", where:"Top of Settings", words:"tour help tutorial guide how to"});
    document.querySelectorAll("#settings .set-card").forEach(card=>{
      const s = card._spec, tab = (TABS.find(t=>t[0]===s.tab)||[])[1], where = `${tab} › ${s.title}`, seen = new Set([plain(s.title)]), info = card.querySelector(".set-desc");
      add({el:card, card:true, title:s.title, where:tab, words:WORDS[s.key], desc:s.desc || info && info.textContent});
      const part = (el, title, words, more)=>{ const t = plain(title); if(t.length < 3 || PLAIN.has(t) || /^\d+ min$/.test(t) || seen.has(t)) return; seen.add(t); add({el, title, where, words, ...more}); };
      if(card.contains($("favSeg"))) part($("favSeg"), "Tab icon", "favicon browser tab color");
      if(s.key==="layout"){
        card.querySelectorAll(".lay-item").forEach(it=>{
          const k = it.dataset.sec, n = SEC_NAMES[k]; part(it, n, "show hide move section");
          const inside = k==="tasks" ? [["sugg","Suggestions"], ["rem","Reminders"], ...subs().map(x=>["s:"+x.id, x.name])] : LockInLayout.PARTS[k] || [];
          inside.forEach(([key, name])=>add({el:it, title:name, where:`${tab} › ${n}`, words:"show hide", part:[k, key]}));
        });
        part($("layoutReset"), "Reset layout"); return;
      }
      card.querySelectorAll(".set-body :is(label,.seg > span.small.muted,button,summary)").forEach(el=>{ if(!away(el, card)) part(el, nameOf(el)); });
    });
    return out;
  }
  // one letter off, missing, extra or swapped ("calender", "bakcup")
  function near(a, b){
    if(Math.abs(a.length-b.length) > 1) return false;
    let i = 0; while(i < a.length && a[i]===b[i]) i++;
    const x = a.slice(i), y = b.slice(i);
    return x.slice(1)===y.slice(1) || x.slice(1)===y || x===y.slice(1) || (x[0]===y[1] && x[1]===y[0] && x.slice(2)===y.slice(2));
  }
  function score(o, words, q, loose){
    let sum = o.t===q ? 60 : o.t.startsWith(q) ? 30 : (" "+o.t).includes(" "+q) ? 15 : 0;
    if(o.card && plain(o.where)===q) sum += 25;                          // a tab's name: its own cards first
    if(!sum && q.length > 3 && o.t.replace(/ /g, "").includes(q.replace(/ /g, ""))) return 12;      // "blackhole"
    const hit = (text, w)=>text.split(" ").some(x=>loose && w.length > 3 ? near(w, x) || near(w, x.slice(0, w.length)) : x.startsWith(w));
    for(const w of words){
      const n = hit(o.t, w) ? 10 : hit(o.k, w) ? 6 : hit(plain(o.where), w) ? 3 : hit(o.d, w) ? 2 : 0;
      if(!n) return 0; sum += n;
    }
    return sum + (o.card ? 4 : 0);
  }
  function find(q){
    const all = index(), words = q.split(" ");
    const run = (loose)=>all.map(o=>({o, n:score(o, words, q, loose)})).filter(x=>x.n).sort((a,b)=>b.n-a.n).slice(0, 30).map(x=>x.o);
    const r = run(false); return r.length ? r : run(true);
  }
  function search(){
    const inp = $("setSearch"), q = plain(inp.value), box = $("setFound"), on = !!q;
    inp.setAttribute("aria-expanded", on);
    document.querySelector("#settings .modal").classList.toggle("searching", on); box.hidden = !on; box.textContent = "";
    hits = on ? find(q) : [];
    if(!on){ inp.removeAttribute("aria-activedescendant"); return; }
    const simple = LockInMode.isSimple(), mk = (tag, cls, text)=>{ const x = document.createElement(tag); x.className = cls; x.textContent = text; return x; };
    hits.forEach((o, i)=>{
      const b = mk("button", "set-hit", ""), main = mk("span", "sf-main", ""); b.type = "button"; b.id = "setHit"+i; b.dataset.i = i; b.tabIndex = -1; b.setAttribute("role", "option");
      main.append(mk("span", "sf-t", o.title), mk("span", "sf-d", o.card ? o.desc || "" : o.where)); b.append(main);
      if(simple && o.el.closest(".adv")) b.append(mk("span", "sf-adv", "Advanced"));
      if(o.card) b.append(mk("span", "sf-tab", o.where));
      box.append(b);
    });
    if(!hits.length){ const n = mk("div", "sf-none", `Nothing called “${inp.value.trim()}”. Try another word, like “color” or “calendar”.`); n.setAttribute("role", "status"); box.append(n); inp.removeAttribute("aria-activedescendant"); return; }
    aim(Math.min(at, hits.length-1)); if(!at) box.scrollTop = 0;
  }
  function aim(i){
    at = i;
    document.querySelectorAll("#setFound .set-hit").forEach((b, j)=>{ b.classList.toggle("on", j===i); b.setAttribute("aria-selected", j===i); if(j===i) b.scrollIntoView({block:"nearest"}); });
    $("setSearch").setAttribute("aria-activedescendant", "setHit"+i);
  }
  function clearSearch(){ const i = $("setSearch"); if(!i) return; openBar(false); if(!i.value) return; i.value = ""; at = 0; search(); }
  // go to the setting and light it up for a moment. It never presses anything for you
  function pick(i){
    let o = hits[i]; if(!o) return;
    if(!o.el.isConnected) o = index().find(x=>x.title===o.title && x.where===o.where) || o;       // its list was redrawn since
    let el = o.el;
    clearSearch();
    if(el.closest(".set-panel")) reveal(el);
    if(o.part){
      if(!layOpen.has(o.part[0])){ layOpen.add(o.part[0]); renderLayoutEd(); }
      const sw = [...document.querySelectorAll("#layoutEd .lay-parts .lay-sw")].find(x=>(x.dataset.part || x.dataset.tab)===o.part[1]); if(sw) el = sw.closest(".lay-part");
    }
    for(let d = el.closest("details"); d; d = d.parentElement.closest("details")) d.open = true;
    const glow = o.card || o.part ? el : el.closest(".gs-mail-on,.lay-item") || (el.matches(".seg > span") ? el.parentElement : el);
    const to = o.card ? el : el.matches("button,summary") ? el : el.control || glow.querySelector("input,select,button");
    if(o.card) el.tabIndex = -1;
    requestAnimationFrame(()=>{
      if(el.closest(".set-panel")) glow.scrollIntoView({block:o.card ? "start" : "center"});
      if(to) to.focus({preventScroll:true});
      document.querySelectorAll("#settings .set-glow").forEach(x=>x.classList.remove("set-glow"));
      void glow.offsetWidth; glow.classList.add("set-glow"); setTimeout(()=>glow.classList.remove("set-glow"), 1800);
    });
  }
  function show(k, quiet){
    if(!quiet) clearSearch();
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
  // (an Advanced setting shows for that one visit, even in Default)
  function reveal(el){
    build(); const p = el && el.closest(".set-panel"); if(!p) return;
    for(let a = el.closest(".adv"); a && p.contains(a); a = a.parentElement.closest(".adv")) a.classList.add("adv-peek");
    const t = document.querySelector(`#settings .set-tab[data-tab="${p.dataset.tab}"]`); if(t && el.closest(".adv")) t.classList.add("adv-peek");
    show(p.dataset.tab);
  }

  return {build, show, reveal, mode};
})();
