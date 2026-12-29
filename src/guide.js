// "Show me around": a guided tour of Lock In, in short chapters.
// A spotlight glides from feature to feature with a little bounce, the card slides along with it, and some steps
// open the thing they talk about (the time row on a task, Reminders, a day on the calendar, Test prep / Projects)
// so you see it working. At the end it opens Settings and flips through each tab, then puts everything back.
// Next / Back, the arrow keys, the dots, or a click anywhere moves it along; Esc stops it.
// Steps whose part of the page isn't there (switched off in Settings, or not in this version) are skipped.
const Guide = (()=>{
  const isMac = /Mac/i.test(navigator.platform);
  const simple = ()=> !!(window.LockInMode && LockInMode.isSimple());      // Default mode: only tour what's showing
  const call = (fn)=>{ try{ fn(); }catch(e){} };
  // thin line icons, same style as the rest of Lock In
  const I = {
    hi:'<path d="M12 3.5l1.9 5.1 5.1 1.9-5.1 1.9L12 17.5l-1.9-5.1L5 10.5l5.1-1.9z"/><path d="M18.5 16.5l.7 1.8 1.8.7-1.8.7-.7 1.8-.7-1.8-1.8-.7 1.8-.7z"/>',
    search:'<circle cx="11" cy="11" r="6.5"/><path d="M16 16l4 4"/>',
    clock:'<circle cx="12" cy="12" r="8.5"/><path d="M12 7.5V12l3 2"/>',
    pin:'<path d="M9 3.5h6l-1 6 3 3H7l3-3z"/><path d="M12 12.5v8"/>',
    week:'<rect x="3.5" y="6" width="17" height="12" rx="3"/><path d="M8 6v12M12 6v12M16 6v12"/>',
    pen:'<path d="M4 20h4L19 9l-4-4L4 16z"/><path d="M13.5 6.5l4 4"/>',
    check:'<rect x="4" y="4" width="16" height="16" rx="4"/><path d="M8.5 12.2l2.4 2.4 4.6-5"/>',
    bulb:'<path d="M9 17h6M10 20.5h4"/><path d="M12 3.5a6 6 0 0 0-3.5 10.9c.6.5 1 1.2 1 2.1h5c0-.9.4-1.6 1-2.1A6 6 0 0 0 12 3.5z"/>',
    bell:'<path d="M6 16v-5a6 6 0 0 1 12 0v5l1.5 2h-15z"/><path d="M10 20.5a2 2 0 0 0 4 0"/>',
    list:'<path d="M9 6.5h11M9 12h11M9 17.5h11"/><circle cx="4.8" cy="6.5" r="1"/><circle cx="4.8" cy="12" r="1"/><circle cx="4.8" cy="17.5" r="1"/>',
    home:'<path d="M4 11l8-6.5 8 6.5"/><path d="M6 9.5V20h12V9.5"/><path d="M10 20v-5h4v5"/>',
    moon:'<path d="M20 14.5A8 8 0 1 1 9.5 4a6.5 6.5 0 0 0 10.5 10.5z"/>',
    cal:'<rect x="4" y="5" width="16" height="15" rx="3"/><path d="M4 10h16M9 3v4M15 3v4"/>',
    eye:'<path d="M2.5 12s3.5-6.5 9.5-6.5S21.5 12 21.5 12 18 18.5 12 18.5 2.5 12 2.5 12z"/><circle cx="12" cy="12" r="2.8"/>',
    book:'<path d="M5 4.5h9.5A3.5 3.5 0 0 1 18 8v11.5H8.5A3.5 3.5 0 0 1 5 16z"/><path d="M5 16a3 3 0 0 1 3-3h10"/>',
    flag:'<path d="M5.5 21V4"/><path d="M5.5 4.5h11l-2 4 2 4h-11"/>',
    lock:'<rect x="5" y="11" width="14" height="9.5" rx="2.5"/><path d="M8 11V8a4 4 0 0 1 8 0v3"/>',
    chart:'<path d="M4 20h16"/><path d="M7 16v-4M12 16V7M17 16v-7"/>',
    target:'<circle cx="12" cy="12" r="8.5"/><circle cx="12" cy="12" r="4.5"/><circle cx="12" cy="12" r=".8"/>',
    note:'<path d="M6 3.5h8l4 4v13H6z"/><path d="M14 3.5v4h4M9 12h6M9 16h4"/>',
    orbit:'<circle cx="12" cy="12" r="3.2"/><ellipse cx="12" cy="12" rx="9.5" ry="4" transform="rotate(-20 12 12)"/>',
    gear:'<path d="M4 7h9M17 7h3M4 17h3M11 17h9"/><circle cx="15" cy="7" r="2"/><circle cx="9" cy="17" r="2"/>',
    palette:'<path d="M12 3.5a8.5 8.5 0 1 0 0 17c1.2 0 1.8-.8 1.8-1.7 0-1.3-1-1.6-1-2.8 0-1 .8-1.8 1.8-1.8h2.2a3.7 3.7 0 0 0 3.7-3.7C20.5 6.6 16.7 3.5 12 3.5z"/><circle cx="7.5" cy="11" r="1"/><circle cx="10" cy="7.2" r="1"/><circle cx="14.5" cy="7.2" r="1"/>',
    layout:'<rect x="3.5" y="4" width="17" height="16" rx="3"/><path d="M3.5 9h17M10 9v11"/>',
    compass:'<circle cx="12" cy="12" r="8.5"/><path d="M15.5 8.5l-2 5-5 2 2-5z"/>',
    focus:'<path d="M4.5 14v-2a7.5 7.5 0 0 1 15 0v2"/><rect x="3.5" y="13.5" width="4" height="6" rx="1.5"/><rect x="16.5" y="13.5" width="4" height="6" rx="1.5"/>',
    link:'<path d="M10 14a4 4 0 0 0 5.7 0l3-3a4 4 0 0 0-5.7-5.7l-1 1"/><path d="M14 10a4 4 0 0 0-5.7 0l-3 3a4 4 0 0 0 5.7 5.7l1-1"/>',
    done:'<circle cx="12" cy="12" r="8.5"/><path d="M8.3 12.3l2.5 2.5 5-5.2"/>',
  };
  const icon = (k)=> I[k] ? `<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">${I[k]}</svg>` : "";
  const STEPS = [
    {center:true, chap:"Welcome", icon:"hi", title:"Welcome to Lock In", text:"A quick tour of everything, about 2 minutes. Use → and ← (or the buttons), and Esc to stop anytime. You can replay it from Settings."},

    {chap:"The basics", sel:"#search", top:true, icon:"search", title:"Search from here", text:"Your cursor is already in this box every time you open a tab, so just start typing. Searches you've made before show up as you type."},
    {chap:"The basics", sel:"#clock", top:true, icon:"clock", title:"Scroll for the rest", text:"The top stays calm on purpose. Scroll down for your tasks, schedule, calendar and focus tools."},

    {chap:"Today", sel:"#nowCard", icon:"pin", title:"Right now", text:"What you should be doing at this moment, based on your schedule, plus what's next."},
    {chap:"Today", sel:"#weekCard", icon:"week", title:"This week", text:"How busy each of the next 7 days is. The busier a day, the more its outline glows, so crunch days stand out."},
    {chap:"Today", sel:"#taskForm", icon:"pen", title:"Add a task", text:()=> document.getElementById("taskEnd")
        ? "Type it and press Add. Write a time like \"math hw 5-6\" and the start and end fill in by themselves. While you type, you can also pick a class, set times, and add a description."
        : "Type it and press Add. Put a time on the end, like \"math hw 5-6\", and it goes on your schedule too.",
      run(){ call(()=>openTaskMore(true)); }, undo(){ call(()=>openTaskMore(false)); }},
    {chap:"Today", sel:"#taskList li", icon:"check", title:"Your tasks", text:()=> document.querySelector("#taskList .tgroup")
        ? "Check things off as you finish. Tasks are grouped by class, each with its own color, and tapping a class folds it up. Prefer one list? Tap \"Show by time\". \"More\" opens the whole description, the clock gives a task a time, and ↻ reminds you to review it in 1, 3 and 7 days."
        : "Check things off as you finish. Hover a task for the clock (give it a time) and ↻ (remind me to review it, with longer and longer gaps)."},
    {chap:"Today", sel:"#tasksCard, [data-tab='sugg']", icon:"bulb", title:"Suggestions", text:"Everything due in the next 10 days, steps for tests and projects, and reviews that are due. One click adds any of them to today, or the clock puts it in a free spot.",
      run(){ call(()=>showTab("sugg")); }, skip:()=>!document.querySelector("#taskTabs [data-tab='sugg']:not(.sec-off)")},
    {chap:"Today", sel:"#tasksCard, [data-tab='rem']", icon:"bell", title:"Reminders", text:()=> document.querySelector("#remRepeat option[value=allday]")
        ? "Little things to remember: all day (a nudge about every hour until you check it off), every day, weekdays, or every week. Today's sit at the top of your schedule."
        : "Little things to remember: once, every day, weekdays, or every week. Add a time to get a pop-up then. Today's sit at the top of your schedule.",
      run(){ call(()=>showTab("rem")); }, skip:()=>!document.querySelector("#taskTabs [data-tab='rem']:not(.sec-off)")},
    {chap:"Today", sel:"#taskTabs", fn:"renderSubs", icon:"list", title:"Make your own tabs", text:"Want a spot for errands, club stuff or a reading list? Go to Settings → Layout, tap the little arrow on Tasks, and press + New subsection. It shows up as a tab right here with its own quick checklist. Rename, reorder or delete it from the same place.",
      run(){ call(()=>showTab("tasks")); }},

    {chap:"Your day", sel:".sched-card", icon:"list", title:"Your schedule", text:"Today's plan, hour by hour, with your tasks and reminders mixed in. Click the pencil by the title to change today, every week, the weekend, or all days.",
      run(){ call(()=>showTab("tasks")); }},
    {chap:"Your day", sel:".sched-card", fn:"moveSched", icon:"pen", title:"Drag to move things", text:"Grab any row and drop it on another one. Drop on the top half and it starts when that row starts; drop on the bottom half and it starts when that row ends. Anything it bumps into slides later and keeps its length. Changed your mind? Hit Undo in the pop-up."},
    {chap:"Your day", sel:".sched-card", fn:"adaptClassBlocks", icon:"compass", title:"It adjusts itself", text:"Your schedule bends to your day. A class with nothing due gets a shorter block. If you put a study session for one class during another class's time, that class's block moves to the closest open spot. On a really busy day, skill practice slides to the end. A small note under a block tells you when it moved and why."},
    {chap:"Your day", sel:"#homeWrap", top:true, icon:"home", title:"Got home late?", text:"Slide this and everything after your usual time shifts to match. (Turn it on or off in Settings → Planner.)"},
    {chap:"Your day", sel:"#sleepBtn", icon:"moon", title:"End of the day", text:"Tap this before bed: check off what you finished, move the rest to tomorrow, and log your bedtime."},

    {chap:"Planning ahead", sel:"#calGrid", icon:"cal", title:"Coming up", text:"Everything due this month. Drag anything to another day, or drag its right edge to stretch it over several days. Scroll over the calendar to change months."},
    {chap:"Planning ahead", sel:"#calModes", icon:"week", title:"Day, Week, Month or Year", text:"Switch how much you see. Week shows 7 columns, Day shows a timeline from morning to midnight, and Year shows all 12 months at once (tap a day to jump into it, or a month name to open that month). The arrows move one day, week, month or year at a time, and you can still drag things around in every view."},
    {chap:"Planning ahead", sel:".day-peek", icon:"eye", title:"Peek at any day", text:"Click a day to see what's on it, including study sessions, and add something due that day right from here.",
      run(){ call(()=>openDayPeek(ymd(logical().date))); }, undo(){ call(()=>closeTaskPop(true)); }, need:"#calGrid", fn:"openDayPeek"},
    {chap:"Planning ahead", sel:"#prepBox", fn:"renderPrep", need:"#calCard", icon:"book", title:"Test prep", text:()=> typeof openPlanEditor==="function"
        ? "Tests coming up land here (add one with + Add a test, or it comes in from your calendar). Press Plan study and Lock In builds a study plan and puts every session on your schedule. Planned tests show their study days as little pills."
        : "Tests coming up land here. Plan study lets you pick the days, the techniques (15 that research backs up, like active recall and the Feynman technique), how long, and what time. The sessions go straight onto your schedule.",
      run(){ call(()=>{ if(Guide._tab==null) Guide._tab = state.prepTab; state.prepTab = "tests"; renderPrep(); }); }},
    {chap:"Planning ahead", sel:"#prepBox", fn:"openPlanEditor", need:"#calCard", icon:"compass", title:"How the plan works", text:"In the plan, pick the type of class (math is different from history or Spanish) and Lock In picks the right techniques for it. Every plan goes in 4 parts: Learn it, Practice it, Get better, Test yourself. \"Learn first\" saves the first day or two for actually learning new stuff, and \"Why this plan\" explains the research behind it. Not sure what a technique is? Tap \"What do these techniques mean?\"."},
    {chap:"Planning ahead", sel:"#prepBox", fn:"openPlanEditor", need:"#calCard", icon:"target", title:"Make it fit your time", text:"\"Make my study schedule\" spreads your sessions out before the test and picks a technique for each one. Use − and + next to the total (or pick a number) and every session grows or shrinks to match. Tap \"Need to learn\" on any session that should be learning time instead. Add or remove a session and the rest rebalance, but the ones you changed yourself stay put."},
    {chap:"Planning ahead", sel:"#prepBox", fn:"openPlanEditor", need:"#calCard", icon:"week", title:"Move study sessions", text:"In the plan, drag a session by its dotted grip (or focus it and use the arrow keys) to swap what you study on which day. You can also drag a study-day pill from this list onto any day in the calendar. It won't let you move one into the past or onto test day."},
    {chap:"Planning ahead", sel:"#prepBox", fn:"openLocked", need:"#calCard", icon:"lock", title:"Locked: your study room", text:"Open Locked (or the lock on a test) for a distraction-free study tab. Drop in worksheets, notes, slides or a Quizlet export and it makes flashcards, questions and fill-in-the-blanks, then walks you through a timed session with the technique for that day. Studying from Today's tasks? The lock icon on a session opens it straight away."},
    {chap:"Planning ahead", sel:"#prepBox", fn:"openLocked", need:"#calCard", icon:"note", title:"Notes for the whole year", text:"In Locked, open Classes and drop in a class's curriculum once: a course and exam description, a syllabus or a course outline, plus your own notes. Locked splits it into units and topics with what you need to know, key terms and what's NOT on the test. When a test like \"Unit 3 test\" shows up, this list says \"Unit 3 notes ready\" and Locked already has them."},
    {chap:"Planning ahead", sel:"#prepBox", fn:"renderPrep", need:"#calCard", skip:()=>!document.querySelector('#prepBox [data-pt="proj"]'), icon:"flag", title:"Projects", text:"For big things due weeks away. Break them into steps with their own deadlines, add a checklist and notes under any step, and let Lock In put work sessions on your schedule each week. Clubs from your study folder get their own Clubs tab here too.",
      run(){ call(()=>{ if(Guide._tab==null) Guide._tab = state.prepTab; state.prepTab = "proj"; renderPrep(); }); }},

    {chap:"Focus", sel:"#lockBtn", top:true, icon:"lock", title:"Lock in", text:"A focus timer from 5 minutes to 5 hours. Start it, then work in other tabs: the toolbar icon counts down and you get a notification when it's done."},
    {chap:"Focus", sel:".focus-card", icon:"chart", title:"Focus stats", text:"How long you actually focused today and this week, your streak, and time per class."},
    {chap:"Focus", sel:".skills-card", icon:"target", title:"Skills to work on", text:"Things you want to get better at. Tick \"Practiced today\" to build a streak."},
    {chap:"Focus", sel:".notes-card", icon:"note", title:"Notes", text:()=> typeof StudyFiles!=="undefined"
        ? "Quick things you don't want to forget. Press Enter for a new bullet, and Enter twice to save the note. Files from your study folder (like a plan you made with an AI chat) show up here too, with checklists you can tick."
        : "Quick things you don't want to forget. Press Enter for a new bullet, and Enter twice to save the note."},
    {chap:"Focus", sel:"#mailCard", fn:"renderMail", icon:"bell", title:"Inbox", text:()=> state.mailOn
        ? "Your recent emails, sorted into groups like Finance, Scholarships & college and School, with amounts and deadlines pulled out. Tap a group to open it."
        : "Optional. Tick \"Also check my email\" in Settings → Sync → Google sync and this sorts your recent emails into groups like Finance and Scholarships & college, with amounts and deadlines pulled out. It only reads, never sends or deletes."},
    {chap:"Focus", sel:"#orbitCard", icon:"orbit", title:"The space scene", text:"Just for fun. Click it for a burst. In Settings you can switch it to a neutron star, recolor it, swap in your own animated scene, or turn it off."},

    {chap:"Make it yours", sel:"#settingsBtn", top:true, icon:"gear", title:"Settings", text:()=> simple() ? "This is Default mode: just the basics. Want projects, email, more ways to customize? Switch to Advanced at the top in here. Let's take a quick peek inside →" : "Everything you can change lives in here. Too much on the page? Switch to Default at the top for just the basics. Let's take a quick peek inside →"},
    {chap:"Make it yours", settings:"look", icon:"palette", title:"Look", text:()=> simple() ? "Light or dark, your accent color, and the background." : "Light or dark, your accent color" + (document.getElementById("favSeg") ? ", the color of the tab icon" : "") + ", the space scene (or your own), text and card colors, and the background."},
    {chap:"Make it yours", settings:"layout", icon:"layout", title:"Layout", text:"Drag sections into any column and switch off the ones you don't use. The little arrow on a section opens its parts: hide the 7-day chart in Focus, the Tests or Projects tab in Coming up, or make your own tabs inside Tasks. Changes show right away."},
    {chap:"Make it yours", settings:"planner", icon:"compass", title:"Planner", text:()=> simple() ? "Your classes, your bedtime, and whether new tasks get a time by themselves." : "Your classes and which ones are big, the block types in your schedule, and the Got home at slider."},
    {chap:"Make it yours", settings:"focus", icon:"focus", title:"Focus", text:`Quick add (press ${isMac ? "⌘B" : "Ctrl+B"} on any website to add a task), blocking distracting sites during Lock in, and search.`},
    {chap:"Make it yours", settings:"sync", icon:"link", title:"Sync", text:()=> document.getElementById("filesSetup")
        ? "Connect Google (tick the box to also get the Inbox), your backups, and Study files: pick a folder and plans saved there show up in Lock In by themselves. Each one has a step-by-step guide button. Switch a file off in that list (or remove it from its note) and whatever it added goes away too, but anything you already finished stays."
        : "Connect Google, and your backups. Anything that takes more than a click has a step-by-step guide button."},
    {chap:"You're set", sel:"#guideBtn", icon:"done", title:"That's everything", text:"Replay the tour from here anytime. Now go lock in."},
  ];
  let i = 0, list = [], root, spot, tip, dots, busy = false, openedSettings = false, undoFn = null, startTab = null;

  const visible = (el)=>{ if(!el) return false; const r = el.getBoundingClientRect(), cs = getComputedStyle(el); return r.width > 0 && r.height > 0 && cs.display!=="none" && cs.visibility!=="hidden"; };
  const settingsEl = ()=> document.getElementById("settings");
  const sel = (s)=> s.settings ? "#settings .set-panels" : s.sel;
  const textOf = (s)=> typeof s.text==="function" ? s.text() : s.text;
  const target = ()=> list[i].center ? null : document.querySelector(sel(list[i]));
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
    dots.innerHTML = list.map((s, k)=>`<button class="g-dot ${s.chap!==(list[k-1]||{}).chap ? "g-new" : ""}" data-k="${k}" aria-label="Step ${k+1}: ${s.title}" title="${s.chap}: ${s.title}"></button>`).join("");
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
    if(list[i].center){                                     // welcome: everything dimmed, card in the middle
      const tw = tip.offsetWidth, th = tip.offsetHeight;
      Object.assign(spot.style, {left:innerWidth/2+"px", top:innerHeight/2+"px", width:"0px", height:"0px"});
      tip.style.left = (innerWidth-tw)/2+"px"; tip.style.top = (innerHeight-th)/2+"px"; tip.dataset.side = "center"; return;
    }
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
    if(undoFn){ undoFn(); undoFn = null; }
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
      if(!s.top && !s.center && typeof reveal==="function") reveal();
      if(s.run){ s.run(); undoFn = s.undo || null; await wait(40); }
      const el = target();
      if(el){ el.scrollIntoView({behavior:"smooth", block: s.top ? "start" : "center"}); if(s.top) window.scrollTo({top:0, behavior:"smooth"}); }
    }
    await wait(260);
    // swap the words while the card is mid-glide
    if(s.sel===".day-peek" && typeof placeTaskPop==="function"){ const p = document.querySelector(".day-peek"); if(p) call(()=>placeTaskPop(p)); }   // after scrolling
    tip.querySelector(".g-icon").innerHTML = icon(s.icon);
    tip.querySelector(".g-step").textContent = s.center ? "" : `${s.chap} · ${i} of ${list.length-1}`;
    tip.querySelector(".g-title").textContent = s.title;
    tip.querySelector(".g-text").textContent = textOf(s);
    tip.querySelector(".g-back").style.visibility = i ? "visible" : "hidden";
    tip.querySelector(".g-next").textContent = i===0 ? "Start the tour →" : i===list.length-1 ? "Done ✓" : "Next →";
    tip.classList.toggle("g-center", !!s.center);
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
    if(undoFn){ undoFn(); undoFn = null; }
    call(()=>{ if(Guide._tab!=null){ state.prepTab = Guide._tab; Guide._tab = null; renderPrep(); } });
    call(()=>{ if(startTab) showTab(startTab); });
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
    try{ startTab = state.taskTab; }catch(e){}
    list = STEPS.filter(s=>{
      if(s.skip && s.skip()) return false;
      if(s.fn && typeof window[s.fn]!=="function") return false;          // not in this version
      if(s.center) return true;
      if(s.settings) return !!document.querySelector(`#settings .set-tab[data-tab="${s.settings}"]${simple() ? ":not(.adv)" : ""}`);
      if(s.sel==="#guideBtn") return !!document.getElementById("guideBtn") && typeof SettingsUI!=="undefined";
      if(s.need) return visible(document.querySelector(s.need));
      return visible(document.querySelector(s.sel));
    });
    if(!list.length) return;
    i = 0; build(); tip.classList.add("g-moving"); show(1);
  }
  return { start, end, _tab:null };
})();
