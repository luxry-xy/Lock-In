// ===== Locked: how to do this technique in THIS class =====
// The panel above every session (steps + a filled-in example for your class and topic), sentence starters for blank boxes,
// and two session types: worked examples (guess each step, then a twin problem alone) and guided writing (draw it, examples,
// evidence). The words come from apply.js, which Lock In uses too. Loaded before locked.js.

// which class and topic the current session is about
function howCtx(tech, topic){
  const t = test(), cls = SCOPE ? SCOPE.cls : classForTest(t) || "", key = cls || cur || "_";
  const scope = SCOPE ? (SCOPE.topics||[]).map(n=>{ const f = findTopic(courseOf(cls), n); return f ? f.tp.t : ""; }).filter(Boolean) : [];
  const own = (R && R.how) || {};
  return {tech, cls, kind:SCOPE ? classKind(cls) : kindOf(), key, subj:(L.prefs.applyAs||{})[key], mode:own.mode,
    topic:topic || (scope.length===1 ? scope[0] : ""), name:t ? `${t.name} ${t.topics||""}` : scope.join(" ") || matsFor().map(m=>m.title).join(" ")};
}
const howFor = (tech, topic)=>{ const x = Apply.get(howCtx(tech, topic)); if(x) x.steps = hereSteps(x); return x; };
// Locked already deals the cards and picks the questions, so a few steps say what to do on this screen instead
const CARD_TIP = {calc:"If it's a problem, say the formula and the first step, then solve it on paper.", idea:"Say why, not just the word.", facts:"Say the whole thing. Half an answer counts as Almost.", event:"Add one cause or one effect, even if the card only asks what it is.",
  essay:"Say what it could prove in an essay.", text:"Say what it does to the reader.", gram:"Say it in a whole sentence."};
function hereSteps(x){
  const s = [...x.steps], k = x.tech;
  if(k==="flash") return ["Read the card and say your answer out loud before you flip.", CARD_TIP[x.mode], "Be honest: missed cards come back in a minute, easy ones wait a few days."];
  if(k==="learn") return ["Read the notes below once, slowly. Don't highlight.", `While you read, look for: ${x.starters.slice(0, 3).map(q=>q.replace(/:$/,"").replace(/^./, c=>c.toLowerCase())).join("; ")}.`, "Press Check me and answer before you look back."];
  if(k==="test") s[0] = "Put your notes and phone away. The timer's already going.";
  if(k==="interleave") s[0] = "Locked mixed these up, so the next one could be about anything you added.";
  if(k==="mistakes") s[0] = "These are the ones you missed before. Try each one again without looking.";
  if(k==="practice" && x.mode!=="calc") s[0] = "One question at a time, notes closed. Write an answer before you check.";
  if(k==="recall" && !["calc","event","text"].includes(x.mode)) s[0] = "Close your notes. Answer in the box, on paper or out loud.";
  if(k==="produce") s[0] = "Look at the meaning and say the word or sentence before you flip.";
  return s;
}
const seenKey = (x)=> `${x.tech}.${x.subj}.${x.mode}`;
function howHTML(x, open){
  const modes = Object.keys(Apply.SUBJ[x.subj].modes);
  return `<button type="button" class="how-h" id="howTog" aria-expanded="${open}"><span class="pic">${I(IC2.target,17)}</span><b class="grow">${x.subj==="general" ? "How to do this" : `How to do this in ${esc(x.subjT)}`}</b><span class="small muted">${open ? "Hide" : "Show me"}</span><span class="chev">${I(IC2.chev,16)}</span></button>
    <div class="how-b" ${open ? "" : "hidden"}>
      <div class="how-as"><label class="small muted" for="howSubj">Class</label><select class="in" id="howSubj">${Object.entries(Apply.SUBJ).map(([k,v])=>`<option value="${k}" ${k===x.subj?"selected":""}>${esc(v.t)}</option>`).join("")}</select>
        <span class="small muted">This topic is mostly</span><span class="how-ms" role="group" aria-label="Type of topic">${modes.map(m=>`<button type="button" class="how-m ${m===x.mode?"on":""}" data-hmode="${m}" aria-pressed="${m===x.mode}" title="${esc(Apply.MODES[m].s)}">${esc(Apply.MODES[m].t)}</button>`).join("")}</span></div>
      ${x.better && TECH[x.better.tech] ? `<div class="how-better"><span class="grow"><b>${esc(TECH[x.better.tech].t)} would work better here.</b> ${esc(x.better.why)}</span><button type="button" class="ghost mini" id="howSwap" data-to="${x.better.tech}">Switch</button></div>` : ""}
      <div class="how-two ${x.ex ? "" : "one"}"><ol class="how-steps">${x.steps.map(s=>`<li>${esc(s)}</li>`).join("")}</ol>
      ${x.ex ? `<div class="how-ex"><div class="how-exh">What it looks like${x.ex.from && x.ex.from!==x.subjT ? ` (from ${esc(x.ex.from)})` : ""}</div><div class="small muted how-on">${esc(x.ex.on)}</div>${exLines(x.ex.lines)}</div>` : ""}</div>
    </div>`;
}
const exLines = (ls)=> ls.map(([k,v])=>`<div class="exl ${/^Not this$|^Wrong$|^My (answer|claim)$/.test(k) ? "bad" : /^This$|^Fixed$/.test(k) ? "ok" : ""}"><span>${esc(k)}</span><div>${esc(v)}</div></div>`).join("");
// draw the panel for the step that's running. It starts open the first 2 times you use a technique for this kind of class.
function renderHow(topic, fresh){
  const box = $("how"); if(!box || !R) return;
  const st = R.steps[R.i], x = howFor(st.tech, topic); if(!x){ box.hidden = true; return; }
  const seen = L.prefs.howSeen = L.prefs.howSeen || {}, k = seenKey(x);
  if(fresh){ R.howOpen = (seen[k]||0) < 2; seen[k] = (seen[k]||0) + 1; }
  R.howX = x; box.hidden = false; box.innerHTML = howHTML(x, R.howOpen);
  const sb = document.querySelector("#stage .starters"); if(sb) sb.outerHTML = startersHTML();
  const ta = document.querySelector("#stage textarea[data-ph]"); if(ta) ta.placeholder = phFor(ta.dataset.ph);
  const ak = document.querySelector("#stage [data-ask]"); if(ak) ak.textContent = x.ask;
}
const curTopic = ()=>{ const own = ($("wTopicOwn")||{}).value; if(own && own.trim()) return own.trim(); const s = $("wTopic"); return s && s.value && s.value!=="*" ? s.selectedOptions[0].textContent.replace(/^\d+\.\d+\s+/,"") : R && R.topicNow || ""; };

// ----- sentence starters: tap one and it goes in the box -----
const curHow = ()=> (R && R.howX) || {starters:[], ask:""};
function startersHTML(){
  const s = curHow().starters; if(!s.length) return "";
  return `<div class="starters"><span class="small muted">Not sure what to write? Tap one:</span>${s.map(q=>`<button type="button" class="stq" data-starter="${esc(q)}">${esc(q.replace(/:$/,""))}</button>`).join("")}</div>`;
}
const phFor = (k)=> k==="steps" ? curHow().starters.join("\n") : "";
// what you wrote without the starters, so tapping them doesn't count as knowing it
function mine(txt){ let s = String(txt||""); for(const k in Apply.STARTS) for(const q of Apply.STARTS[k]) s = s.split(q).join(" "); return s; }
function addStarter(b){
  const card = b.closest(".wcard"), ta = card && card.querySelector("textarea"); if(!ta) return;
  const q = b.dataset.starter, v = ta.value.replace(/\s+$/,"");
  if(!v.includes(q)) ta.value = (v ? v + "\n\n" : "") + q + " ";
  ta.focus(); const at = ta.value.indexOf(q) + q.length + 1; const end = ta.value.indexOf("\n", at); ta.setSelectionRange(end<0 ? ta.value.length : end, end<0 ? ta.value.length : end);
  ta.dispatchEvent(new Event("input", {bubbles:true})); b.classList.add("used");
}
function wireHow(){
  const run = $("run");
  run.addEventListener("click", e=>{
    if(!R) return;
    if(e.target.closest("#howTog")){ R.howOpen = !R.howOpen; if(!R.howOpen && R.howX) L.prefs.howSeen[seenKey(R.howX)] = 2; renderHow(curTopic()); $("howTog").focus(); saveL(); return; }
    const m = e.target.closest("[data-hmode]"); if(m){ R.how = {...(R.how||{}), mode:m.dataset.hmode}; renderHow(curTopic()); if(R.steps[R.i].tech==="worked") runWorked(R.steps[R.i]); return; }
    const sw = e.target.closest("#howSwap"); if(sw){ R.steps[R.i] = {...R.steps[R.i], tech:sw.dataset.to}; return runStep(); }
    const q = e.target.closest("[data-starter]"); if(q) addStarter(q);
  });
  run.addEventListener("change", e=>{
    if(!R) return;
    if(e.target.id==="howSubj"){ const k = howCtx(R.steps[R.i].tech).key; L.prefs.applyAs = {...(L.prefs.applyAs||{}), [k]:e.target.value}; R.how = {}; saveL(); renderHow(curTopic()); if(R.steps[R.i].tech==="worked") runWorked(R.steps[R.i]); return; }
    if(e.target.id==="wTopic" || e.target.id==="wTopicOwn") renderHow(curTopic());
  });
}

// ===== worked examples: see a solved problem one step at a time, then do its twin alone =====
function runWorked(st){
  const stage = $("stage"), all = Apply.worked(howCtx("worked", curTopic()));
  stage.onclick = null; R.key = null;
  if(!all.length) return runGuided(st);
  let w = all[0].hit ? all[0] : null, i = 0, phase = "steps";
  const chips = ()=> `<div class="q"><div class="ql">${w ? "Type of problem" : "Pick the one closest to what you're studying"}</div><div class="wk-pick">${all.map((x,j)=>`<button type="button" class="stq ${x===w?"on":""}" data-wk="${j}">${esc(x.t)}</button>`).join("")}<button type="button" class="stq" data-wk="own">My own problem</button></div></div>`;
  const shown = ()=> `<ol class="wk-steps">${w.steps.slice(0, i).map(([d,y])=>`<li><b>${esc(d)}</b><span class="muted small">${esc(y)}</span></li>`).join("")}</ol>`;
  function draw(){
    if(!w){ stage.innerHTML = `<div class="wcard">${chips()}</div>`; return; }
    if(phase==="steps"){
      const left = w.steps.length - i;
      stage.innerHTML = `<div class="wcard">${chips()}<div class="fact"><b>${esc(w.q)}</b></div>${i ? shown() : ""}
        ${left ? `<div class="ql">${i ? "What comes next?" : "What would you do first?"} Guess before you look.</div><textarea class="in" id="wkG" rows="2" placeholder="A rough guess is fine"></textarea>
        <div class="qfoot"><span class="small muted grow">Step ${i+1} of ${w.steps.length}</span><button type="button" class="primary" id="wkNext">Show step ${i+1} <small>⏎</small></button></div>`
        : `<div class="qfoot"><span class="small muted grow">That's the whole thing. Now do one alone while it's fresh.</span><button type="button" class="primary" id="wkTwin">Try the next one alone</button></div>`}</div>`;
      const g = $("wkG"); if(g) g.focus({preventScroll:true}); else $("wkTwin").focus({preventScroll:true});
    } else {
      stage.innerHTML = `<div class="wcard"><div class="ql">Your turn: same steps, no peeking</div><div class="fact"><b>${esc(w.twin)}</b></div>
        <textarea class="in big" id="wkA" rows="6" placeholder="Work it out here or on paper."></textarea><div class="reveal" hidden></div>
        <div class="qfoot"><button type="button" class="ghost mini" id="wkBack">See the steps again</button><span class="grow"></span><button type="button" class="primary" id="wkChk">Check it</button></div></div>`;
      $("wkA").focus({preventScroll:true});
    }
  }
  const step = ()=>{ if(w && phase==="steps" && i < w.steps.length){ i++; if(i===1 && R.howOpen){ R.howOpen = false; renderHow(curTopic()); }      // you've started, so tuck the instructions away
    draw(); } };
  stage.onclick = (e)=>{
    const c = e.target.closest("[data-wk]");
    if(c){ if(c.dataset.wk==="own") return runGuided(st); w = all[+c.dataset.wk]; i = 0; phase = "steps"; return draw(); }
    if(e.target.closest("#wkNext")) return step();
    if(e.target.closest("#wkTwin")){ phase = "twin"; return draw(); }
    if(e.target.closest("#wkBack")){ phase = "steps"; i = w.steps.length; return draw(); }
    if(e.target.closest("#wkChk")){
      const rv = stage.querySelector(".reveal"); rv.hidden = false; rv.innerHTML = `<div class="rv-l">Answer</div><div class="rv-a">${esc(w.a)}</div>`;
      stage.querySelector(".qfoot").innerHTML = `<span class="small muted grow">How did you do?</span><button type="button" class="g g0" data-g="0"><b>Missed it</b></button><button type="button" class="g g2" data-g="2"><b>Got it</b></button>`; return;
    }
    const g = e.target.closest(".g"); if(g){
      R.step.n++; if(g.dataset.g==="2") R.step.right++; else R.step.missed.push(w.twin);
      stage.innerHTML = `<div class="wcard"><b>${g.dataset.g==="2" ? "Nice, you've got the method." : "That's normal the first time."}</b><div class="muted">${g.dataset.g==="2" ? "Find one like it in your homework and do it with nothing open, or try another type." : "Find the first step that went differently, then go through it once more."}</div>
        <div class="qfoot"><button type="button" class="ghost" id="wkAgain">${g.dataset.g==="2" ? "Another type" : "Go through it again"}</button><span class="grow"></span><button type="button" class="primary" id="wkDone">Done</button></div></div>`;
      const got = g.dataset.g==="2"; $("wkAgain").onclick = (ev)=>{ ev.stopPropagation(); if(got) w = null; i = 0; phase = "steps"; draw(); };
      $("wkDone").onclick = (ev)=>{ ev.stopPropagation(); endStep(); };
    }
  };
  // Enter in the guess box shows the step
  stage.onkeydown = (e)=>{ if(e.key==="Enter" && !e.shiftKey && e.target.id==="wkG"){ e.preventDefault(); e.stopPropagation(); step(); } };
  draw();
}

// ===== guided writing: draw it, real examples, evidence bank, or your own worked example =====
const GUIDE = {
  dual:{l:"Draw it on paper first. Then explain your drawing here, one arrow at a time.", ph:"First there's… An arrow goes to… because…"},
  examples:{l:"Write the idea in one line, then two real examples and why each one fits.", ph:"The idea:\nExample 1, and why it fits:\nExample 2, and why it fits:\nSomething that's NOT an example:"},
  evidence:{l:"Pick a theme. List specific facts or quotes, and what each one proves.", ph:"Theme:\nFact or quote 1. This proves…\nFact or quote 2. This proves…"},
  worked:{l:"Get one finished example from your notes, book or homework. Cover it, and uncover one line at a time.", ph:"The question:\nLine 1, and why they did it:\nLine 2, and why they did it:\nNow a similar one, with it covered:"},
};
function runGuided(st){
  const stage = $("stage"), G = GUIDE[st.tech] || GUIDE.examples; stage.onclick = null; stage.onkeydown = null;
  stage.innerHTML = `<div class="wcard">${topicPicker("Pick a topic")}<div class="ql">${G.l}</div>
    <textarea class="in big" id="wText" rows="9" placeholder="${esc(G.ph)}"></textarea>${st.tech==="dual" ? startersHTML() : ""}
    <div class="qfoot"><span class="grow"></span><button type="button" class="primary" id="gCheck">Check it with my notes</button></div></div>`;
  $("wText").focus({preventScroll:true});
  $("gCheck").onclick = ()=>{
    const tp = pickedTopic(), txt = $("wText").value, cov = P.coverage(mine(txt), tp.terms||[]);
    stage.innerHTML = `<div class="wcard"><div class="two"><div><div class="small muted">What you wrote</div><div class="mine">${esc(txt) || "<i>(on paper)</i>"}</div></div><div><div class="small muted">Your notes</div>${notesPanel(tp, cov.miss)}</div></div>
      ${cov.miss.length ? `<div class="ql">Didn't come up</div><div class="chips">${cov.miss.map(x=>`<span class="chip no">${esc(x)}</span>`).join("")}</div>` : ""}
      <div class="qfoot"><span class="small muted grow">Fix anything that's off. Could you do it again tomorrow without notes?</span><button type="button" class="g g0" data-g="0"><b>Not yet</b></button><button type="button" class="g g2" data-g="2"><b>Yes</b></button></div></div>`;
    stage.querySelectorAll(".g").forEach(b=>b.onclick = ()=>{ if(b.dataset.g==="0" && tp.t) R.step.missed = [tp.t]; endStep({n:1, right:b.dataset.g==="2" ? 1 : 0}); });
  };
}
