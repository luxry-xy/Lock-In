// ===== Locked → Learn the class: everyday studying for a class, no test needed =====
// Pick a class, say which unit you're on in school, and "Keep learning" makes a session that
// 1) teaches the next topics of your unit (read the notes, then check yourself right away), and
// 2) mixes in review from the class's OTHER units (the ones you've learned and the ones before yours),
// so earlier units don't fade. Loaded after locked-classes.js and before locked.js.
// Data: L.learn {class: {topic n: {at: day first learned, rev: day last reviewed, n: times}}}, L.prefs.onUnit {class: unit n}.

const LIC = {
  learn:'<path d="M12 6.5c-1.8-1.3-4.3-2-7.5-2v13c3.2 0 5.7.7 7.5 2 1.8-1.3 4.3-2 7.5-2v-13c-3.2 0-5.7.7-7.5 2z"/><path d="M12 6.5v13"/>',
  mix:'<path d="M4 7h5l6 10h5M4 17h5l6-10h5"/><path d="M18 5l2 2-2 2M18 15l2 2-2 2"/>',
};
const learnOf = (cls)=> ((L.learn = L.learn || {})[cls] = L.learn[cls] || {});
const lastSeen = (r)=> r ? (r.rev && r.rev > r.at ? r.rev : r.at) : "";

// the study items for ONE topic (same ids as courseItems, so flashcard boxes are shared)
function itemsOfTopic(c, tp){
  const mine = (c.notes||[]).filter(n=>n.topic===tp.n).flatMap(n=>n.cards||[]).concat(((c.ai||{})[tp.n]||{}).qa||[]);
  return C.items(tp, mine).map(it=>({...it, id:"c" + hashS(c.name) + ":" + tp.n + ":" + hashS(it.q), mat:"course", topicName:`${tp.n} ${tp.t}`, ctopic:tp.n, ccls:c.name}))
    .filter(x=>x.a && (x.type==="card" || x.type==="cloze"));
}
function classKind(cls){ return (L.prefs.kind||{})["class:"+cls] || (()=>{ for(const [k,rx] of RX_KIND) if(rx.test(cls)) return k; return "general"; })(); }

// which unit you're on: what you picked, else the unit on your next test, else the first unit you haven't finished
function onUnit(cls){
  const c = courseOf(cls); if(!c || !c.units.length) return null;
  const pick = (L.prefs.onUnit||{})[cls]; if(pick!=null && c.units.some(u=>u.n===pick) && !isDone(cls, pick)) return {n:pick, picked:true};
  const t = TESTS.filter(t=>t.days>=0 && classForTest(t)===cls).sort((a,b)=>a.dk<b.dk?-1:1)[0], tu = t ? testUnits(t) : [];
  if(tu.length) return {n:tu[0], from:t.name};
  const lr = learnOf(cls), todo = c.units.filter(u=>!isDone(cls, u.n)), u = todo.find(u=>u.topics.some(tp=>!lr[tp.n])) || todo[todo.length-1] || c.units[c.units.length-1];
  return {n:u.n};
}
// how well a topic is going: 0 not started · 1 learned, needs review · 2 solid
function topicLevel(c, tp){
  const r = learnOf(c.name)[tp.n]; if(!r) return isDone(c.name, +tp.n.split(".")[0]) ? 1 : 0;
  const its = itemsOfTopic(c, tp), dk = today();
  if(its.length){ const box = its.reduce((a,i)=>a+((L.prog[i.id]||{}).box||0),0)/its.length, due = its.some(i=>(L.prog[i.id]||{}).due <= dk);
    return box >= 3 && !due ? 2 : 1; }
  return lastSeen(r) >= addDays(dk, -10) && (r.n||1) >= 2 ? 2 : 1;
}
function classProgress(c){
  const all = c.units.flatMap(u=>u.topics), lr = learnOf(c.name);
  return {all:all.length, learned:c.units.reduce((a, u)=>a + u.topics.filter(tp=>lr[tp.n] || isDone(c.name, u.n)).length, 0), solid:all.filter(tp=>topicLevel(c, tp)===2).length};
}

// what the next session covers: new topics from your unit + review from the others
function learnPlan(cls, min){
  const c = courseOf(cls); if(!c || !c.units.length) return null;
  const on = onUnit(cls), unit = c.units.find(u=>u.n===on.n), lr = learnOf(cls), dk = today();
  const fresh = isDone(cls, unit.n) ? [] : unit.topics.filter(tp=>!lr[tp.n]).slice(0, min >= 40 ? 3 : min <= 15 ? 1 : 2);
  // review: topics you've learned anywhere, plus topics from units before yours (your class already covered them)
  const pool = c.units.flatMap(u=>u.topics.map(tp=>({u, tp}))).filter(({u, tp})=>!fresh.includes(tp) && (lr[tp.n] || (!u.flat && isPast(cls, u.n, on.n))));
  const score = ({u, tp})=>{ const its = itemsOfTopic(c, tp), due = its.filter(i=>{ const p = L.prog[i.id]; return p && p.due <= dk; }).length;
    const seen = lastSeen(lr[tp.n]); return (due ? 100 + due : 0) + (seen ? Math.min(60, -daysTo(seen)) : 40) + (isPast(cls, u.n, on.n) ? 15 : u.n===on.n ? 5 : 0); };   // past units first, so they don't fade
  const ranked = pool.map(x=>({...x, s:score(x)})).sort((a,b)=>b.s-a.s);
  // spread the review over different units (round robin), so it's actually mixed
  const by = new Map(); ranked.forEach(x=>{ if(!by.has(x.u.n)) by.set(x.u.n, []); by.get(x.u.n).push(x); });
  const want = fresh.length ? (min >= 40 ? 5 : min <= 15 ? 2 : 4) : (min >= 40 ? 8 : 6), rev = [];
  while(rev.length < want && [...by.values()].some(a=>a.length)) for(const a of by.values()){ if(a.length && rev.length < want) rev.push(a.shift()); }
  return {c, unit, on, fresh, rev:rev.map(x=>x.tp), revUnits:[...new Set(rev.map(x=>x.u.n))].sort((a,b)=>a-b)};
}
function learnSteps(cls, min){
  const p = learnPlan(cls, min); if(!p) return [];
  const kind = classKind(cls), steps = [];
  if(p.fresh.length) steps.push({tech:"learn", min:min <= 15 && !p.rev.length ? min : Math.max(5, Math.round(min*(p.rev.length ? .55 : .65)/5)*5), scope:p.fresh.map(t=>t.n)});
  const left = min - (steps[0] ? steps[0].min : 0), revT = p.rev.length ? p.rev : p.fresh, ns = revT.map(t=>t.n);
  if(left >= 5 && revT.length){
    const cards = revT.reduce((a,tp)=>a+itemsOfTopic(p.c, tp).length, 0);
    const tech = cards < 3 ? (kind==="writing" ? "outline" : "blurt") : kind==="memory" || kind==="language" ? "flash" : revT.length > 1 ? "interleave" : "recall";
    steps.push({tech, min:left, scope:ns, review:!!p.rev.length});
  }
  return steps;
}
function startLearning(cls, min, steps){
  steps = steps || learnSteps(cls, min); if(!steps.length) return toast("Add this class's curriculum or notes first.");
  SCOPE = {cls, topics:steps[0].scope}; LEARN_MIN = min;
  startSession(steps);
}
// mix of everything you've learned in the class (or every topic, if you haven't started)
function mixAll(cls, min){
  const c = courseOf(cls); if(!c) return;
  const lr = learnOf(cls), on = onUnit(cls), tps = c.units.filter(u=>u.n===on.n || u.flat || isPast(cls, u.n, on.n)).flatMap(u=>u.topics);
  const learned = tps.filter(tp=>lr[tp.n]), use = (learned.length >= 3 ? learned : tps).map(t=>t.n);
  const cards = use.reduce((a,n)=>{ const f = findTopic(c, n); return a + (f ? itemsOfTopic(c, f.tp).length : 0); }, 0);
  startLearning(cls, min, [{tech: cards >= 3 ? "interleave" : "map", min, scope:use, review:true}]);
}
let LEARN_MIN = 25;

// ----- past units: the ones your class already finished, and how fresh each one still is -----
function pastUnits(cls){
  const c = courseOf(cls); if(!c || !c.units.length || c.units[0].flat) return [];
  const on = onUnit(cls), lr = learnOf(cls), dk = today();
  return c.units.filter(u=>isPast(cls, u.n, on.n)).map(u=>{
    const seen = u.topics.map(tp=>lastSeen(lr[tp.n])).filter(Boolean).sort(), last = seen.length ? seen[seen.length-1] : "";
    const oldest = seen.length === u.topics.length ? seen[0] : "";
    const due = u.topics.reduce((a,tp)=>a + itemsOfTopic(c, tp).filter(i=>{ const p = L.prog[i.id]; return p && p.due <= dk; }).length, 0);
    const ago = oldest ? -daysTo(oldest) : null;          // days since the least-recent topic in the unit
    const state = ago==null ? "rusty" : ago > 21 ? "rusty" : ago > 7 || due ? "fading" : "fresh";
    return {u, last, ago, due, state};
  });
}
const PAST_T = {fresh:"fresh", fading:"fading", rusty:"needs a review"};
function reviewPast(cls, min, only){
  const c = courseOf(cls), lr = learnOf(cls), dk = today();
  const units = pastUnits(cls).filter(p=>only==null ? true : p.u.n===only).sort((a,b)=>({rusty:0, fading:1, fresh:2})[a.state] - ({rusty:0, fading:1, fresh:2})[b.state]);
  if(!units.length) return toast("No past units yet. Pick the unit you're on in class first.");
  // in each unit: overdue cards first, then the topics you haven't seen in the longest time
  const by = units.map(p=>p.u.topics.map(tp=>{ const due = itemsOfTopic(c, tp).filter(i=>{ const g = L.prog[i.id]; return g && g.due <= dk; }).length, seen = lastSeen(lr[tp.n]);
    return {tp, s:(due ? 100 + due : 0) + (seen ? Math.min(60, -daysTo(seen)) : 70)}; }).sort((a,b)=>b.s-a.s));
  const want = min >= 40 ? 10 : min <= 15 ? 4 : 7, pick = [];
  while(pick.length < want && by.some(a=>a.length)) for(const a of by){ if(a.length && pick.length < want) pick.push(a.shift().tp); }
  const kind = classKind(cls), cards = pick.reduce((a,tp)=>a + itemsOfTopic(c, tp).length, 0);
  const tech = cards < 3 ? (kind==="writing" ? "outline" : "blurt") : kind==="memory" || kind==="language" ? "flash" : "interleave";
  const steps = cards >= 3 && min >= 25 && tech!=="blurt" ? [{tech, min:Math.round(min*.6/5)*5, scope:pick.map(t=>t.n), review:true}, {tech:"blurt", min:min - Math.round(min*.6/5)*5, scope:pick.map(t=>t.n), review:true}]
    : [{tech, min, scope:pick.map(t=>t.n), review:true}];
  startLearning(cls, min, steps);
}

// called by runStep (locked.js): a step can study its own set of topics
function stepScope(st){ if(SCOPE && st.scope) SCOPE.topics = st.scope; }
// called by endStep (locked.js): remember what you learned or reviewed, so next time picks up where you left off
function learnStepDone(st, res){
  if(!SCOPE || !st || !st.scope || st.tech==="learn" || !res || !(res.n || res.min >= 3)) return;   // skipped right away: doesn't count
  const lr = learnOf(SCOPE.cls), dk = today();
  for(const n of st.scope){ const r = lr[n]; if(r){ r.rev = dk; r.n = (r.n||1) + 1; } else if(st.review) lr[n] = {at:dk, rev:dk, n:1}; }
}

// --- the "learn" step: read a topic's notes, then check yourself on it right away ---
function runLearn(st){
  const stage = $("stage"), c = courseOf(SCOPE.cls), cls = SCOPE.cls;
  const tps = (st.scope||SCOPE.topics).map(n=>findTopic(c, n)).filter(Boolean);
  if(!tps.length){ stage.innerHTML = `<div class="center"><h2>Nothing new here</h2><p class="muted">You've gone through every topic in this unit.</p></div>`; return; }
  let i = -1, qs = [], qi = 0, flipped = false, done = [];
  const head = (f)=> `<div class="prog"><i style="width:${Math.round(i/tps.length*100)}%"></i></div><div class="small muted center-t">Topic ${i+1} of ${tps.length}${f.u.flat ? "" : ` · Unit ${f.u.n}`}</div>`;
  function nextTopic(){
    i++; const f = tps[i]; if(!f) return endStep({n:R.step.n, right:R.step.right, note:`learned ${done.length} topic${done.length===1?"":"s"}`});
    R.phase = "read"; R.topicNow = f.tp.t; renderHow(f.tp.t);
    stage.innerHTML = `${head(f)}<div class="wcard lcard"><div class="kick">${f.tp.whole ? "" : "Topic " + esc(f.tp.n)}</div><h2 class="lt">${esc(f.tp.t)}</h2>
      ${notesHTML(c, f.tp, {short:true})}
      <div class="qfoot"><span class="small muted grow">Read it slowly, once. Then close it and see what stuck.</span><button class="ghost mini" id="lSkip">I already know this</button><button class="primary" id="lGo">Check me <small>⏎</small></button></div></div>`;
  }
  function check(){
    const f = tps[i]; qs = shuffle(itemsOfTopic(c, f.tp)).slice(0, 3); qi = 0;
    if(qs.length) showQ(); else explain();
  }
  function showQ(){
    const f = tps[i], it = qs[qi]; R.phase = "card"; flipped = false;
    stage.innerHTML = `${head(f)}<div class="small muted center-t">Quick check ${qi+1} of ${qs.length} · ${esc(f.tp.t)}</div>
      <div class="flash" id="card" tabindex="0"><div class="f-front">${esc(it.q)}</div><div class="f-back" hidden>${esc(it.a)}</div><div class="f-hint small muted">Say the answer first, then click or press space to flip</div></div>
      <div class="grades" hidden><button class="g g0" data-g="0"><b>Missed</b><small>1</small></button><button class="g g1" data-g="1"><b>Almost</b><small>2</small></button><button class="g g2" data-g="2"><b>Got it</b><small>3</small></button></div>`;
    $("card").focus();
  }
  function flip(){ const cd = $("card"); if(!cd || flipped) return; flipped = true; cd.classList.add("flipped"); cd.querySelector(".f-back").hidden = false; cd.querySelector(".f-hint").hidden = true; stage.querySelector(".grades").hidden = false; }
  function grade(g){
    if(!flipped) return; const it = qs[qi];
    setProg(it, g); R.step.n++; if(g===2) R.step.right++; else if(g===1) R.step.right += .5; else R.step.missed.push(it.q);
    qi++; if(qi < qs.length) showQ(); else learned();
  }
  function explain(){
    const f = tps[i]; R.phase = "explain";
    stage.innerHTML = `${head(f)}<div class="wcard"><div class="ql">Now without looking: explain <b>${esc(f.tp.t)}</b> in your own words</div>
      <textarea class="in big" id="lText" rows="7" placeholder="What is it, why does it matter, and one example. Like you're telling a friend."></textarea>${startersHTML()}
      <div class="qfoot"><span class="grow"></span><button class="primary" id="lExp">Check it</button></div></div>`;
    $("lText").focus();
  }
  function checkExplain(){
    const f = tps[i], txt = $("lText").value, terms = f.tp.terms.concat(f.tp.ex).slice(0, 12), cov = P.coverage(mine(txt), terms);
    R.step.n++; R.step.right += terms.length ? cov.pct : (txt.trim() ? 1 : 0); if(cov.miss.length) R.step.missed.push(...cov.miss.slice(0, 3));
    R.phase = "checked";
    stage.innerHTML = `${head(f)}<div class="wcard"><div class="covhead"><div class="ring" style="--p:${Math.round(cov.pct*100)}"><b>${terms.length ? Math.round(cov.pct*100)+"%" : "–"}</b></div><div class="grow"><b>${terms.length ? `You used ${cov.hit.length} of ${terms.length} key ideas` : "Compare it with the notes"}</b><div class="small muted">${cov.miss.length ? "The ones you left out are worth one more look." : "Nice."}</div></div></div>
      ${cov.miss.length ? `<div class="chips">${cov.miss.map(x=>`<span class="chip no">${esc(x)}</span>`).join("")}</div>` : ""}
      <div class="qfoot"><span class="grow"></span><button class="primary" id="lNext">Next <small>⏎</small></button></div></div>`;
  }
  function learned(skip){
    const f = tps[i], lr = learnOf(cls), dk = today();
    lr[f.tp.n] = lr[f.tp.n] ? {...lr[f.tp.n], rev:dk, n:(lr[f.tp.n].n||1)+1} : {at:dk, n:1, ...(skip ? {knew:1} : {})};
    done.push(f.tp.n); saveL();
    if(R.phase==="explain") return checkExplain();
    nextTopic();
  }
  stage.onclick = (e)=>{
    if(e.target.closest("#lGo")) return check();
    if(e.target.closest("#lSkip")) return learned(true);
    if(e.target.closest("#lExp")) return learned();
    if(e.target.closest("#lNext")) return nextTopic();
    if(e.target.closest("#card")) return flip();
    const g = e.target.closest(".g"); if(g) grade(+g.dataset.g);
  };
  R.key = (e)=>{
    if(R.phase==="read" && e.key==="Enter"){ e.preventDefault(); check(); }
    else if(R.phase==="card"){ if(e.key===" "||e.key==="Enter"){ e.preventDefault(); flip(); } else if(/^[123]$/.test(e.key)) grade(+e.key-1); }
    else if(R.phase==="checked" && e.key==="Enter"){ e.preventDefault(); nextTopic(); }
  };
  nextTopic();
}

// --- the "Learn the class" card on a class page ---
const MINS = [15, 25, 40];
function learnCardHTML(cls){
  const c = courseOf(cls); if(!c || !c.units.length) return "";
  const min = LEARN_MIN, p = learnPlan(cls, min), pr = classProgress(c), flat = c.units[0].flat, lr = learnOf(cls);
  const steps = learnSteps(cls, min), logs = L.log.filter(l=>l.test==="class:"+cls), mins = Math.round(logs.reduce((a,l)=>a+(l.min||0),0));
  const unitSel = flat ? "" : `<label class="lunit"><span class="small muted">In class you're on</span><select class="in" id="lUnit">${c.units.map(u=>`<option value="${u.n}" ${u.n===p.on.n?"selected":""}>Unit ${u.n}${u.t && u.t!==`Unit ${u.n}` ? " · " + esc(u.t.slice(0, 48)) : ""}</option>`).join("")}</select>
    <span class="small muted">${p.on.picked ? "" : p.on.from ? `from ${esc(p.on.from)}` : "Locked's guess. Change it if it's wrong."}</span></label>`;
  const stepLine = (s)=> s.tech==="learn"
    ? `<b>Learn ${s.scope.length} new topic${s.scope.length>1?"s":""}</b><div class="small muted">${p.fresh.map(t=>esc(`${t.whole ? "" : t.n + " "}${t.t}`)).join(" · ")}</div>`
    : `<b>${s.review ? "Review" : "Check yourself"} · ${TECH[s.tech].t}</b><div class="small muted">${s.review ? `${s.scope.length} topic${s.scope.length>1?"s":""} from ${flat ? "earlier" : p.revUnits.length > 1 ? "Units " + p.revUnits.join(", ") : "Unit " + p.revUnits[0]}, mixed in so they don't fade` : "on what you just learned"}</div>`;
  const allDone = !p.fresh.length;
  return `<div class="card-h"><div><div class="kick">Learn the class</div><h2>${flat ? esc(cls) : `Unit ${p.unit.n} · ${esc(p.unit.t)}`}</h2></div>
      <span class="small muted">${pr.learned} of ${pr.all} topics learned${mins ? ` · ${mins} min so far` : ""}</span></div>
    <p class="small muted lead2">Just studying the class, no test. Each session teaches the next topics of your unit, then mixes in review from your other units.</p>
    ${unitSel}
    <div class="plan">
      ${allDone ? `<div class="pstep"><span class="pic">${I(IC.check,18)}</span><div class="grow"><b>You've gone through all of ${flat ? "the topics" : `Unit ${p.unit.n}`}</b><div class="small muted">${!flat && c.units.some(u=>u.n > p.unit.n) ? "When class moves on, switch to the next unit. Until then, this keeps it fresh." : "Now it's all about keeping it fresh."}</div></div>${!flat && c.units.some(u=>u.n > p.unit.n) ? `<button class="ghost mini" id="lNextUnit">Next unit</button>` : ""}</div>` : ""}
      ${steps.map((s,i)=>`<div class="pstep"><span class="pn">${i+1}</span><span class="pic">${I(s.tech==="learn" ? LIC.learn : IC[s.tech], 18)}</span><div class="grow">${stepLine(s)}</div><span class="small muted">${s.min} min</span></div>`).join("")}
      <div class="plan-foot"><div class="opts mins lmins">${MINS.map(n=>`<button class="opt ${n===min?"on":""}" data-lmin="${n}"><b>${n} min</b></button>`).join("")}</div><span class="grow"></span>
        <button class="ghost mini" id="lMix" title="A mixed quiz over every unit you've done">${I(LIC.mix,14)} Mix all units</button><button class="primary" id="lStart">${I(IC.play,14)} Keep learning</button></div>
    </div>
    ${(()=>{ const pu = pastUnits(cls); if(!pu.length) return "";
      return `<div class="lpast"><div class="grow"><b>Past units</b><div class="small muted">Stuff from units you already finished comes back in every session. Review them on their own anytime.</div>
        <div class="lpchips">${pu.map(x=>`<button class="lpc ${x.state}" data-past="${x.u.n}" title="Review just Unit ${x.u.n}${x.due ? ` · ${x.due} cards due` : ""}"><i></i>Unit ${x.u.n} · ${PAST_T[x.state]}${x.ago!=null && x.state!=="fresh" ? ` (${x.ago}d)` : ""}</button>`).join("")}</div></div>
        <button class="ghost mini" id="lPast">${I(IC.mistakes,14)} Review past units</button></div>`; })()}
    ${flat ? "" : `<div class="lunits">${c.units.map(u=>{ const n = u.topics.length, l = isDone(cls, u.n) ? n : u.topics.filter(tp=>lr[tp.n]).length, s = u.topics.filter(tp=>topicLevel(c, tp)===2).length;
      return `<button class="lu ${u.n===p.on.n?"on":""}" data-lu="${u.n}" title="Unit ${u.n}: ${esc(u.t)} · ${l} of ${n} learned, ${s} solid"><span>${u.n}</span><span class="bar"><i class="l" style="width:${Math.round(l/n*100)}%"></i><i class="s" style="width:${Math.round(s/n*100)}%"></i></span></button>`; }).join("")}
      <span class="small muted lkey"><i class="l"></i>learned <i class="s"></i>solid</span></div>`}`;
}
// clicks inside the card (wired from locked-classes.js, since the class page is redrawn often)
function learnClick(e, cls){
  if(!e.target.closest("#cLearn")) return false;
  const m = e.target.closest("[data-lmin]"); if(m){ LEARN_MIN = +m.dataset.lmin; rerenderLearn(); return true; }
  if(e.target.closest("#lStart")){ startLearning(cls, LEARN_MIN); return true; }
  if(e.target.closest("#lMix")){ mixAll(cls, LEARN_MIN); return true; }
  if(e.target.closest("#lPast")){ reviewPast(cls, LEARN_MIN); return true; }
  const pc = e.target.closest("[data-past]"); if(pc){ reviewPast(cls, LEARN_MIN, +pc.dataset.past); return true; }
  const lu = e.target.closest("[data-lu]"); if(lu){ setOnUnit(cls, +lu.dataset.lu); return true; }
  if(e.target.closest("#lNextUnit")){ const c = courseOf(cls), on = onUnit(cls).n, nx = c.units.find(u=>u.n > on); if(nx) setOnUnit(cls, nx.n); }
  return true;
}
async function setOnUnit(cls, n){ L.prefs.onUnit = {...(L.prefs.onUnit||{}), [cls]:n}; await saveL(); rerenderLearn(); }
function rerenderLearn(){ if(VIEW==="classes" && OPEN_CLASS){ const b = $("cLearn"); if(b) b.innerHTML = learnCardHTML(OPEN_CLASS); } else renderLearnHome(); }

// --- on Locked's home when you're "Just studying": your classes, ready to keep learning ---
function renderLearnHome(){
  const box = $("learnCard"); if(!box) return;
  const list = allClasses().filter(n=>{ const c = courseOf(n); return c && c.units && c.units.length; });
  if(test() || SCOPE || !list.length){ box.hidden = true; return; }
  box.hidden = false;
  box.innerHTML = `<div class="card-h"><div><div class="kick">Learn your classes</div><h2>Keep learning, no test needed</h2></div><button class="ghost mini" id="lAllCls">${I(IC2.cap,14)} All classes</button></div>
    <div class="lcls">${list.map(n=>{ const c = courseOf(n), pr = classProgress(c), on = onUnit(n), u = c.units.find(x=>x.n===on.n);
      return `<div class="lcl" data-c="${esc(n)}"><span class="cc-ic">${I(IC2.book,18)}</span><div class="grow"><b>${esc(n)}</b><div class="small muted">${c.units[0].flat ? "" : `On Unit ${u.n} · `}${pr.learned} of ${pr.all} topics learned${(()=>{ const old = pastUnits(n).filter(x=>x.state!=="fresh"); return old.length ? ` · <span class="lwarn">Unit${old.length>1?"s":""} ${old.map(x=>x.u.n).join(", ")} need${old.length>1?"":"s"} a review</span>` : ""; })()}</div>
        <span class="bar wide"><i style="width:${pr.all ? Math.round(pr.learned/pr.all*100) : 0}%"></i></span></div>
        ${pastUnits(n).length ? `<button class="ghost mini lpastgo" title="Review the units you already finished">Past units</button>` : `<button class="ghost mini lopen">Open</button>`}<button class="primary mini lgo">${I(IC.play,13)} Keep learning</button></div>`; }).join("")}</div>`;
}
function wireLearnHome(){
  const box = $("learnCard"); if(!box) return;
  box.addEventListener("click", e=>{
    if(e.target.closest("#lAllCls")){ OPEN_CLASS = ""; return showView("classes"); }
    const r = e.target.closest(".lcl"); if(!r) return;
    if(e.target.closest(".lgo")) return startLearning(r.dataset.c, LEARN_MIN);
    if(e.target.closest(".lpastgo")) return reviewPast(r.dataset.c, LEARN_MIN);
    openClass(r.dataset.c);
  });
}
