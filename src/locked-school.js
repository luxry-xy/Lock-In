// ===== Locked → questions from class =====
// On Locked's home: write 3 to 5 questions after class, answer them the next day, and redo the week's misses from Friday on.
// Also the if-then plan (L.prefs.ifthen: [{if, then}]), with short help for being behind and using AI, from the same guide.
// The questions are normal cards: one item in "Your stuff" per class (mat.cq = the class), due the next day. Loaded before locked.js.
const ASK_IC = '<path d="M20 11.500a7.500 7.500 0 0 1-11 6.600L4 19.500l1.400-4.600A7.500 7.500 0 1 1 20 11.500z"/><path d="M12.500 8.500v6M9.500 11.500h6"/>';
const plural = (n, w)=> `${n} ${w}${n===1 ? "" : "s"}`;

// ----- questions from class -----
const cqMats = ()=> L.mats.filter(m=>m.cq);
function cqDue(){
  const dk = today();
  return cqMats().flatMap(m=>(m.items||[]).filter(i=>{ const p = L.prog[i.id]; return p && p.due <= dk; }).map(i=>({id:i.id, cls:m.cq})));
}
// everything missed in the last week: your own cards and the ones from class pages
function weekMisses(){
  const from = addDays(today(), -6);
  return poolItems(Object.keys(L.prog).filter(id=>{ const p = L.prog[id]; return p && p.miss && p.last >= from; }));
}
// card ids → the cards, wherever they live (used by runQuiz when a step brings its own list)
function poolItems(ids){
  const want = new Set(ids), out = [], topics = new Map();
  for(const m of L.mats) for(const it of m.items||[]) if(want.has(it.id)) out.push({...it, mat:m.id, ccls:m.cq || "", topicName:m.cq || ((m.topics||[])[it.topic]||{}).t || m.title});
  for(const id of want){ const p = /^(c[0-9a-z]+):(.+):[0-9a-z]+$/.exec(id); if(p) topics.set(p[1]+":"+p[2], {h:p[1], n:p[2]}); }
  if(topics.size) for(const c of Object.values(COURSES)){
    const h = "c" + hashS(c.name);
    for(const t of topics.values()){ if(t.h!==h) continue; const f = findTopic(c, t.n); if(f) out.push(...itemsOfTopic(c, f.tp).filter(i=>want.has(i.id))); }
  }
  return out;
}
function startPool(tech, items){
  if(!items.length) return;
  const cls = [...new Set(items.map(i=>i.cls || i.ccls || "Mixed"))];
  SCOPE = {cls:cls.length===1 ? cls[0] : "Mixed", topics:[]};
  startSession([{tech, min:Math.max(5, Math.min(30, items.length*2)), pool:items.map(i=>i.id)}]);
}
async function saveQuestions(cls, rows){
  let m = L.mats.find(m=>m.cq===cls && !m.test);
  if(!m){ m = {id:uid(), test:"", cq:cls, title:`${cls}: questions from class`, kind:"text", text:"", topics:[{t:cls, text:"", terms:[]}], items:[], at:Date.now()}; L.mats.push(m); }
  const due = addDays(today(), 1);
  for(const r of rows){ const it = {id:uid(), type:r.a ? "card" : "q", q:r.q, a:r.a, topic:0}; m.items.push(it); L.prog[it.id] = {box:0, due, right:0, wrong:0}; }
  m.text = m.items.map(i=>i.a ? `Q: ${i.q}\nA: ${i.a}` : i.q).join("\n").slice(0, 60000); m.topics[0].text = m.text;
  await saveL();
}
function openQuestions(){
  const list = allClasses(), t = test(), guess = t && classForTest(t) || L.prefs.cqLast;
  let cls = list.includes(guess) ? guess : list[0] || "";
  const PH = ["Why did…?", "How is … different from …?", "What would happen if…?", "What are the steps to…?", "What's an example of…?"];
  const row = (i)=> `<div class="cq-row"><span class="pn">${i+1}</span><div class="grow"><input class="in cq-q" maxlength="300" placeholder="${PH[i]}" aria-label="Question ${i+1}"><input class="in cq-a" maxlength="600" placeholder="Short answer" aria-label="Answer ${i+1}"></div></div>`;
  const s = sheet(`${sheetHead("After class", "What did you learn today?")}
    <div class="small muted">Write 3 to 5 questions about it. Locked asks you tomorrow, when you've started to forget. That's when it helps the most.</div>
    ${list.length ? `<div class="row cq-cls">${list.map(n=>`<button class="ghost mini ${n===cls?"on":""}" data-c="${esc(n)}">${esc(n)}</button>`).join("")}</div>` : `<input class="in" id="cqCls" maxlength="60" placeholder="Which class? (e.g. Biology)">`}
    <div id="cqRows">${[0,1,2].map(row).join("")}</div>
    <div class="sh-f"><button class="ghost mini" id="cqMore">${I(IC2.plus,13)} Another question</button><span class="grow"></span><button class="primary" id="cqSave">Ask me tomorrow</button></div>
    <div class="small muted">No answer yet? Leave it blank and check your notes tomorrow. Ones with an answer also come back in Lock In as flashcards.</div>`);
  s.querySelector(".cq-q").focus();
  s.addEventListener("click", async e=>{
    const c = e.target.closest("[data-c]"); if(c){ cls = c.dataset.c; s.querySelectorAll("[data-c]").forEach(b=>b.classList.toggle("on", b===c)); return; }
    if(e.target.closest("#cqMore")){ const n = s.querySelectorAll(".cq-row").length; s.querySelector("#cqRows").insertAdjacentHTML("beforeend", row(n)); if(n >= 4) s.querySelector("#cqMore").hidden = true; s.querySelectorAll(".cq-q")[n].focus(); return; }
    if(e.target.closest("#cqSave")){
      const own = s.querySelector("#cqCls"); if(own){ cls = own.value.trim(); if(!cls) return own.focus(); }
      const rows = [...s.querySelectorAll(".cq-row")].map(r=>({q:r.querySelector(".cq-q").value.trim(), a:r.querySelector(".cq-a").value.trim()})).filter(r=>r.q);
      if(!rows.length) return s.querySelector(".cq-q").focus();
      e.target.closest("#cqSave").disabled = true;
      L.prefs.cqLast = cls; await saveQuestions(cls, rows); closeSheet(); renderHome(); toast(`Saved. Locked asks you ${rows.length===1 ? "that one" : `those ${rows.length}`} tomorrow.`);
    }
  });
}
function renderClassQs(){
  const box = $("schHome"); if(!box) return;
  const due = cqDue(), [y,m,d] = today().split("-").map(Number), wd = new Date(y, m-1, d).getDay();
  const miss = wd===0 || wd>=5 ? weekMisses() : [], left = cqMats().flatMap(x=>x.items||[]).filter(i=>((L.prog[i.id]||{}).due||"") > today()).length;
  const names = [...new Set(due.map(x=>x.cls))], weekend = wd===0 || wd===6;
  const row = (ic, title, sub, btn)=> `<div class="sch-row"><span class="pic">${I(ic,18)}</span><div class="grow"><b>${title}</b><div class="small muted">${sub}</div></div>${btn}</div>`;
  box.innerHTML = (due.length ? row(IC.recall, `Answer ${plural(due.length, "question")} you wrote`, `${esc(names.slice(0,3).join(", "))}. No notes first, then check.`, `<button class="primary mini" data-sch="ask">${I(IC.play,13)} Quiz me</button>`) : "")
    + (miss.length ? row(IC.mistakes, `Redo what you missed this week`, `${plural(miss.length, "question")}. Try each one again without looking at the answer.`, `<button class="${due.length ? "ghost" : "primary"} mini" data-sch="redo">${I(IC.play,13)} Redo them</button>`) : "")
    + row(ASK_IC, weekend ? "Anything from this week still fuzzy?" : "Had class today?", `Write 3 to 5 questions about it and Locked asks you tomorrow.${left ? ` ${left} waiting for later.` : ""}`, `<button class="ghost mini" data-sch="write">Write questions</button>`)
    + (()=>{ const p = L.prefs.ifthen || []; return row(IC.move, p.length ? `If ${esc(p[0].if)}` : "Something keeps pulling you away?", p.length ? `Then ${esc(p[0].then)}${p.length > 1 ? ` · ${p.length - 1} more` : ""}` : "Decide now what you'll do when it happens, so you don't need willpower.", `<button class="ghost mini" data-sch="habits">${p.length ? "My plans" : "Make a plan"}</button>`); })();
}
// If-then plans: pick one that fits or write your own
const IFTHEN = [
  {if:"I get home and want to scroll", then:"I eat a snack, put my phone in the kitchen and work for 25 minutes."},
  {if:"I don't know how to start", then:"I write only the first line or solve only the first problem."},
  {if:"I miss a day", then:"I do ten minutes the next day at the usual time."},
  {if:"friends want to hang out before a test", then:"I study first and meet them after."},
];
function openHabits(){
  const plans = ()=> (L.prefs.ifthen = L.prefs.ifthen || []), has = (x)=> plans().some(p=>p.if===x.if);
  const s = sheet(`${sheetHead("Work habits", "If this happens, then I do this")}
    <div class="small muted">Discipline is mostly setting things up so you need less willpower. One plan for the thing that distracts you most is enough.</div>
    <div id="ifList"></div>
    <div class="if-new"><input class="in" id="ifA" maxlength="120" placeholder="If I…" aria-label="If this happens"><input class="in" id="ifB" maxlength="200" placeholder="Then I…" aria-label="Then I do this"><button class="primary mini" id="ifAdd">Save</button></div>
    <div class="tips"><details><summary>I'm already behind</summary><div class="know"><ol><li>List everything you owe, with its due date and how much it counts.</li><li>Do what's due soonest and worth the most first.</li><li>Email the teacher early. Say what you're missing and when you'll turn it in.</li><li>Pause one optional thing until you've caught up.</li></ol></div></details>
    <details><summary>Making it easier to start</summary><div class="know"><ul><li><b>Fix the room, not yourself.</b> Leave your work open on the desk so you see it first, and keep distractions out of sight.</li><li><b>Make your phone boring.</b> Use an app limiter like ScreenZen, a gray screen and Do Not Disturb. For hard work, turn it off and leave it in another room.</li><li><b>Give every task a time.</b> List them the night before and write how long each should take.</li><li><b>Stop in the middle.</b> It's easier to pick up something you've already started.</li><li><b>Know your teachers early.</b> If you'll need an extension, ask before it's late.</li></ul></div></details>
    <details><summary>Three ways to test yourself</summary><div class="know"><ul><li><b>Blur test:</b> study 20 to 30 minutes, hide your notes and write down everything you remember. Fill the gaps in another color, then try again later that day.</li><li><b>20-5:</b> 20 minutes on one clear goal, then 5 minutes recalling it with everything closed. Repeat.</li><li><b>5-3-1 before a test:</b> 5 days before, write every formula, definition and process on a blank page. 3 days before, turn each line into a question and mark your misses in red. 1 day before, take a timed mock test made from missed homework, the textbook and your red ones.</li></ul></div></details>
    <details><summary>Studying for five APs in less time</summary><div class="know"><p>From mitchell, a high schooler with five APs who aims for under an hour a day.</p><ul><li>Quiz yourself instead of rereading, and ask why each rule works.</li><li>Split two hours over several days instead of one night.</li><li>Use small gaps, like five minutes before class or ten on the bus.</li><li>Practice with questions harder than the test.</li><li>Do your last review somewhere silent, with a timer.</li><li>Add two or three old problems every time. He got an 89 because he hadn't gone back to older units.</li><li>Write your own flashcards. They usually beat ready-made ones.</li></ul><p>An hour isn't enough for everyone. Start with one focused hour, and add time if your practice tests say you need it.</p></div></details>
    <details><summary>Using AI without hurting your learning</summary><div class="know"><p>In a study of about 1,000 high school math students, the ones with an open chatbot did 48% better on practice but 17% worse on the later exam. One that gave hints avoided most of that.</p><ul><li>Try the problem yourself first.</li><li>Ask for a hint, a quiz or a second explanation, not the answer.</li><li>Then redo it with everything closed.</li><li>Follow each teacher's rules on AI.</li></ul></div></details>
    <details><summary>Five habits that help</summary><div class="know"><ol><li><b>Set up your space first.</b> Phone in another room, extra tabs closed.</li><li><b>Plan for what will go wrong.</b> That's what the if-then plan is.</li><li><b>Notice the feeling.</b> Putting things off is often a way to avoid boredom or worry. Name it, then do one small piece.</li><li><b>Forgive a bad day.</b> Students who did put it off less the next time.</li><li><b>Give it time.</b> A new habit takes about two months for most people, not 21 days.</li></ol></div></details></div>
    <div class="small muted">Some stress is normal. If it lasts a long time or changes how you sleep or eat, talk to an adult you trust. In the U.S. you can call or text 988 any time.</div>`);
  const draw = ()=> s.querySelector("#ifList").innerHTML = plans().map((p,i)=>`<div class="mom"><span class="grow"><b>If</b> ${esc(p.if)}, <b>then</b> ${esc(p.then)}</span><button class="icon" data-rm="${i}" title="Remove">${I(IC.x,14)}</button></div>`).join("")
    + (IFTHEN.some(x=>!has(x)) ? `<div class="ql sch-l">Ones to copy</div>` + IFTHEN.map((x,i)=>has(x) ? "" : `<button class="ghost if-pick" data-pick="${i}">${I(IC2.plus,13)}<span class="grow">If ${esc(x.if)}, then ${esc(x.then)}</span></button>`).join("") : "");
  const keep = async ()=>{ draw(); renderClassQs(); await saveL(); };
  draw();
  s.addEventListener("keydown", e=>{ if(e.key==="Enter" && e.target.id==="ifB"){ e.preventDefault(); s.querySelector("#ifAdd").click(); } });
  s.addEventListener("click", e=>{
    let b; if(b = e.target.closest("[data-pick]")){ plans().push({...IFTHEN[+b.dataset.pick]}); return keep(); }
    if(b = e.target.closest("[data-rm]")){ plans().splice(+b.dataset.rm, 1); return keep(); }
    if(e.target.closest("#ifAdd")){ const A = s.querySelector("#ifA"), B = s.querySelector("#ifB"), a = A.value.trim().replace(/^if\s+/i, ""), t = B.value.trim().replace(/^then\s+/i, "");
      if(!a) return A.focus(); if(!t) return B.focus(); plans().push({if:a, then:t}); A.value = B.value = ""; keep(); }
  });
}
function wireClassQs(){
  $("schHome").addEventListener("click", e=>{ const b = e.target.closest("[data-sch]"); if(!b) return;
    if(b.dataset.sch==="write") return openQuestions();
    if(b.dataset.sch==="habits") return openHabits();
    if(b.dataset.sch==="ask") return startPool("recall", cqDue());
    startPool("mistakes", weekMisses()); });
}
