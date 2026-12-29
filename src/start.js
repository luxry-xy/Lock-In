// ===== Easy start (Settings → Focus → Easy start) =====
// Starting is the hard part, so Lock In makes the start small. Everything here is one loop:
//   1. Every task has a tiny first step ("Do just #5"). Right now shows it with one button: Just 5 min.
//   2. That starts a real session, but only 5 minutes of it are asked for. After that it keeps rolling, and stopping
//      counts too. Whatever step you typed last is where the task picks up next time.
//   3. Something that keeps getting pushed doesn't slide again at full size: it comes back as one 15 min starter, first
//      thing in your next open spot. Once you've put 5 min into it, it's a normal task again.
// Loaded right before app.js and uses its helpers. Nothing runs until app.js calls it.
// On a task: step = your next small step ("" = you did the last one and haven't typed another; missing = Lock In's guess),
// dodged = "Didn't start, move it" answers, pushBase/workSeen = how pushed it was, and its minutes, when you last worked on it.
const EASY_DEFAULT = 5, STARTER_LEN = 15, STARTERS = 2, STUCK_AT = 2;
const easyOn = ()=> state.easyOn !== false;
const easyMin = ()=> state.easyMin || EASY_DEFAULT;

// ----- the first step -----
const STEP_BY_TECH = {flash:"Get through 5 cards", recall:"Close your notes and write 3 things you remember", blurt:"Close your notes and write 3 things you remember",
  practice:"Do one problem, even slowly", interleave:"Do one problem, even slowly", mistakes:"Redo one thing you missed", essay:"Write one messy thesis sentence", outline:"Write the 3 main points as bullets",
  feynman:"Explain one idea out loud like you're teaching it", teach:"Explain one idea out loud like you're teaching it", learn:"Read one topic and say it back in your own words"};
function firstStep(t){
  const s = String(t.text||""), has = rx=> rx.test(s);
  if(/^[rfm]\|/.test(t.recoUid||"")) return String(t.recoUid).startsWith("m|") ? STEP_BY_TECH.mistakes : String(t.recoUid).startsWith("f|") ? STEP_BY_TECH.flash : STEP_BY_TECH.recall;
  if(t.prepTech){ const x = taskHow(t); if(x && x.tiny) return x.tiny; if(STEP_BY_TECH[t.prepTech]) return STEP_BY_TECH[t.prepTech]; }      // a first step for this class (apply.js), once it has loaded
  const num = s.match(/#\s*(\d{1,3})\b/) || s.match(/\b(?:problems?|questions?|qs?|exercises?)\.?\s*(\d{1,3})\b/i);
  if(num) return `Do just #${num[1]}`;
  const pg = s.match(/\b(?:pages?|pgs?|pp?)\.?\s*(\d{1,4})\b/i);
  if(has(/\b(read|reading|chapter|textbook|novel|book)\b/i) || pg) return pg ? `Read just page ${pg[1]}` : "Read just the first page";
  if(has(/\b(email|e-mail|reply|text|message)\b/i)) return "Write the first line";
  if(has(/\b(lab)\b/i)) return "Open it and fill in the title and purpose";
  if(has(/\b(dbq|leq|saq|essay|paper|thesis|draft|write|writing|report|paragraph)\b/i)) return "Write one messy sentence";
  if(has(/\b(slides?|presentation|poster|deck|powerpoint)\b/i)) return "Make the title slide and list 3 slide ideas";
  if(has(/\b(flash ?cards?|quizlet|knowt|vocab)\b/i)) return STEP_BY_TECH.flash;
  if(has(/\b(study|review|test|quiz|exam|final|midterm)\b/i)) return STEP_BY_TECH.recall;
  if(has(/\b(project|build|design|research|plan)\b/i)) return "Open it and list the next 3 things to do";
  if(has(/\b(sign|print|submit|turn in|form|call)\b/i)) return "Get it out and open in front of you";
  if(has(/\b(hw|homework|worksheet|ws|packet|problem|problems|practice|math|calc|algebra|geometry)\b/i)) return "Get it out and do just the first one";
  return "Open it and do the smallest piece";
}
const stepOf = t=> !t ? "" : t.step!=null ? t.step : firstStep(t);

// ----- keeps getting pushed → a short starter instead of the whole thing again -----
const dodges = (t, dk)=> slipsOf(t, dk) + (t.dodged||0);
const isStuck = (t, dk)=> easyOn() && !t.done && !t.timeSet && !t.fixedTime && !/^[rfm]\|/.test(t.recoUid||"") && dodges(t, dk || logical().dk) - (t.pushBase||0) >= STUCK_AT;
// put 5+ min into it since last time? then it's moving again (the background script and Locked add minutes too)
function easySettle(){
  const dk = logical().dk; let n = 0;
  for(const t of state.tasks){ const m = (state.timeSpent||{})[t.id]; if(!m || t.done || m - (t.workSeen||0) < 5) continue; t.workSeen = m; t.pushBase = dodges(t, dk); n++; }
  return n;
}
// today's starters: the ones pushed most, 2 a day tops. Due tomorrow = it needs its full time, so it isn't one.
function starterIds(dk){
  if(!easyOn()) return new Set();
  return new Set(state.tasks.filter(t=>t.date<=dk && isStuck(t, dk) && slackOf(t, dk) > 0 && (t.est||30) > STARTER_LEN)
    .sort((a,b)=>(dodges(b,dk)-(b.pushBase||0)) - (dodges(a,dk)-(a.pushBase||0)) || weightOf(b)-weightOf(a)).slice(0, STARTERS).map(t=>t.id));
}
// after the starter: what's left of the task, not the whole thing again
const restLen = t=> Math.max(STARTER_LEN, Math.round(((t.est||30) - ((state.timeSpent||{})[t.id]||0))/5)*5);

// ----- the Right now card -----
// what "Just 5 min" would start: what's on the schedule now, else the next task. Not at school, on a break, or wound down for the night.
function easyTask(cur){
  const {dk, mins} = logical();
  if(!easyOn() || timer.running) return null;
  if(cur) return isStudyBlk(cur) ? topTask() : null;
  if(mins < (homeFloor(dk) ?? 0)) return null;
  if(!balanceOn()) return openTasks()[0] || null;
  const p = todayPlan(); if(p.late) return (p.must[0]||{}).t || null;
  return p.keep.map(x=>x.t).sort((a,b)=>(a.from??9999)-(b.from??9999))[0] || null;
}
function renderEasy(cur, hide){
  const el = $("nowStart"); if(!el) return;
  if(el.contains(document.activeElement) && document.activeElement.matches("input")) return;      // typing a step
  const t = hide ? null : easyTask(cur), s = stepOf(t), key = t ? [t.id, s, easyMin()].join("|") : "";
  if(el.dataset.k===key) return;
  el.dataset.k = key; el.dataset.id = t ? t.id : "";
  el.innerHTML = !t ? "" : `<div class="ns-step"><span class="muted small">${t.step ? "Pick up here" : t.step==="" ? "Next small step" : "First step"}</span><input value="${esc(s)}" placeholder="What's the next small thing?" aria-label="First step" title="Click to change it" maxlength="120" autocomplete="off" spellcheck="false"></div>
    <button class="primary" title="Only ${easyMin()} minutes. After that you can stop or keep going">${ic("play")} Just ${easyMin()} min</button>`;
}
async function setStep(t, v){ v = String(v||"").replace(/\s+/g, " ").trim(); if(!t || v===stepOf(t)) return; if(v) t.step = v; else if(t.step==null || !t.stepsDone) delete t.step; else t.step = ""; await save("tasks"); }
function wireEasy(){
  const box = $("nowStart"), task = ()=> state.tasks.find(x=>x.id===box.dataset.id);
  box.addEventListener("keydown", e=>{ if(e.target.matches("input") && (e.key==="Enter" || e.key==="Escape")){ e.preventDefault(); if(e.key==="Escape"){ e.stopPropagation(); e.target.value = stepOf(task()); } e.target.blur(); } });
  box.addEventListener("focusout", async e=>{ if(!e.target.matches("input")) return; const to = e.relatedTarget; await setStep(task(), e.target.value); if(!(to && box.contains(to))) { box.dataset.k = "~"; renderNow(); } });
  box.addEventListener("click", async e=>{ if(!e.target.closest("button")) return; const t = task(), i = box.querySelector("input"); if(i) setStep(t, i.value); easyStart(t); });

  // Lock in screen: the step (tick it, type the next one), a place to park thoughts, and Stop here
  const st = $("lockStep");
  st.querySelector("button").onclick = async ()=>{
    const t = lockTaskNow(), i = st.querySelector("input"); if(!t || !i.value.trim()) return i.focus();
    t.step = ""; t.stepsDone = (t.stepsDone||0) + 1; await save("tasks");
    st.classList.add("ticked"); setTimeout(()=>{ st.classList.remove("ticked"); lockExtras(true); i.focus(); }, 350);
  };
  st.querySelector("input").addEventListener("change", async e=>{ await setStep(lockTaskNow(), e.target.value); lockExtras(true); });
  for(const i of [st.querySelector("input"), $("lockPark")]) i.addEventListener("keydown", e=>{ e.stopPropagation(); if(e.key==="Escape") i.blur(); else if(e.key==="Enter" && i!==$("lockPark")){ e.preventDefault(); i.blur(); } });
  $("lockPark").addEventListener("keydown", async e=>{
    if(e.key!=="Enter") return; e.preventDefault(); const v = e.target.value.trim(); if(!v) return;
    state.noteList = [{id:Math.random().toString(36).slice(2), text:v, at:Date.now()}, ...(state.noteList||[])];
    e.target.value = ""; e.target.placeholder = "Saved in your Notes. Back to it."; setTimeout(()=>{ e.target.placeholder = PARK_HINT; }, 2500);
    await save("noteList"); renderNotes();
  });
  $("lockTry").addEventListener("click", e=>{ if(e.target.closest("button")) easyStop(); });
}
const PARK_HINT = "Random thought? Type it here, deal with it later";

// ----- the session -----
// what this session is for: the task you started it on, until it's done (else whatever's on the schedule now)
const lockTaskNow = ()=> (timer.pick && timer.task && state.tasks.find(x=>x.id===timer.task && !x.done)) || topTask();
// timer.tryRem: the time left on the real session when the first 5 min are up. Counting from what's left keeps it right through pauses.
const trying = ()=> !!timer.tryRem && timer.used && timeLeft() > timer.tryRem;
const shownLeft = ()=> trying() ? timeLeft() - timer.tryRem : timeLeft();
function easyStart(t){
  if(!t) return;
  if(t.prepFor) return openLocked({test:t.prepFor, tech:t.prepTech, task:t.id, easy:easyMin()});   // study sessions happen in Locked, 5 min first there too
  commitFocus();
  const all = Math.max(state.focusMin||25, easyMin() + 10)*60e3;
  timer = {remaining:all, end:Date.now()+all, running:true, used:true, segStart:Date.now(), subject:t.subject||"Other", task:t.id, pick:true, tryRem:all - easyMin()*60e3};
  saveSession(); openLock(); artEnter(); renderNow();
}
async function easyStop(){
  commitFocus(); const t = lockTaskNow(), m = Math.max(1, Math.round((state.timeSpent||{})[t && t.id] || 0));
  await endSession(); if(easySettle()) await save("tasks"); renderAll();
  toast("That counts", t ? `You've put ${m} min into ${esc(t.text)}.${stepOf(t) && t.step ? ` Next time: ${esc(t.step)}.` : ""}` : "Starting is the hard part.");
}
// everything under the task on the Lock in screen; called every second while it's open
function lockExtras(force){
  const st = $("lockStep"), t = lockTaskNow(), on = easyOn(), i = st.querySelector("input");
  st.classList.toggle("hidden", !on || !t); $("lockPark").classList.toggle("hidden", !on || !timer.running);
  if(t && (force || document.activeElement!==i) && i.value!==stepOf(t)) i.value = stepOf(t);
  i.placeholder = "Next small step (optional)";
  const tr = trying(), past = !!timer.tryRem && timer.used && !tr && timeLeft() > 0, key = !on ? "" : tr ? "try" : past ? "past" : "";
  $("lockOverlay").classList.toggle("trying", tr);
  if($("lockTry").dataset.k!==key){ $("lockTry").dataset.k = key;
    $("lockTry").innerHTML = key==="try" ? "That's all you have to do. After this, stopping is fine." : key==="past" ? `You started, that was the hard part. Keep going, or <button type="button">stop here</button>. Both count.` : ""; }
  const as = $("artStep"); if(as){ const s = past ? "Keep going, or stop. Both count" : t && on ? stepOf(t) : ""; if(as.textContent!==s) as.textContent = s; }
}

// ----- Settings → Focus → Easy start -----
function applyEasySettings(){
  if(!$("easySeg")) return;
  document.querySelectorAll("#easySeg [data-v]").forEach(b=>b.classList.toggle("on", (b.dataset.v==="on") === easyOn()));
  document.querySelectorAll("#easyLen [data-m]").forEach(b=>b.classList.toggle("on", +b.dataset.m === easyMin()));
  $("easyLen").style.display = easyOn() ? "" : "none";
  $("easyNote").textContent = easyOn() ? `If something gets pushed ${STUCK_AT} times, it comes back as a ${STARTER_LEN} min starter instead of the whole thing. After you've put 5 min into it, it goes back to normal.` : "Off: no first steps, and pushed tasks keep their full length.";
}
document.addEventListener("click", async e=>{
  const v = e.target.closest && e.target.closest("#easySeg [data-v], #easyLen [data-m]"); if(!v) return;
  if(v.dataset.v){ state.easyOn = v.dataset.v==="on"; await save("easyOn"); } else { state.easyMin = +v.dataset.m; await save("easyMin"); }
  applyEasySettings(); renderAll();
});
