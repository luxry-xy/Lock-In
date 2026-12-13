// ===== Locked → Classes: your whole-year stuff for each class, turned into "what you need to know" notes =====
// Drop in a class's curriculum once (an AP Course and Exam Description, a syllabus, a course outline) plus any notes.
// Locked splits it into units and topics and writes notes for each one: what you should be able to do, the facts to
// know, key terms (with definitions from your notes), the parts of your notes that go with it, and what's NOT on the test.
// When Lock In has a test for that class ("History Unit 3 test"), the right units are already there: notes, flashcards,
// fill in the blanks and explain-it questions. Loaded before locked.js; everything here runs when it's called.
let COURSES = {};          // chrome.storage "lockedCourses": {class name: course}
let CLASS_LIST = [];       // chrome.storage "lockedClasses": your classes from Lock In [{name, keys}]
let VIEW = "home";         // "home" (a test) or "classes"
let OPEN_CLASS = "";       // the class page that's open ("" = the list)
let SCOPE = null;          // studying from a class page: {cls, topics:[n…]} (instead of a test)
const C = LockedCourse;
const IC2 = {
  book:'<path d="M4.5 5.5A2 2 0 0 1 6.5 3.5H19v15H6.5a2 2 0 0 0-2 2z"/><path d="M4.5 20.5v-15M8.5 8h7M8.5 11.5h5"/>',
  cap:'<path d="M2.5 9L12 4.5 21.5 9 12 13.5z"/><path d="M6.5 11v5c1.5 1.4 3.4 2 5.5 2s4-.6 5.5-2v-5"/>',
  chev:'<path d="M6 9l6 6 6-6"/>', copy:'<rect x="8.5" y="8.5" width="11" height="11" rx="2"/><path d="M15.5 8.5V6a1.5 1.5 0 0 0-1.5-1.5H6A1.5 1.5 0 0 0 4.5 6v8A1.5 1.5 0 0 0 6 15.5h2.5"/>',
  target:'<circle cx="12" cy="12" r="8.5"/><circle cx="12" cy="12" r="4.5"/><circle cx="12" cy="12" r=".8" fill="currentColor"/>', list:'<path d="M9 6h11M9 12h11M9 18h11"/><circle cx="4.5" cy="6" r=".9" fill="currentColor"/><circle cx="4.5" cy="12" r=".9" fill="currentColor"/><circle cx="4.5" cy="18" r=".9" fill="currentColor"/>',
  tag:'<path d="M3.5 12.5V4.5h8l9 9-8 8z"/><circle cx="8" cy="9" r="1.3"/>', no:'<circle cx="12" cy="12" r="8.5"/><path d="M6 6l12 12"/>', pen:'<path d="M4 20h4L19 9l-4-4L4 16z"/>',
  back:'<path d="M15 6l-6 6 6 6"/>', plus:'<path d="M12 5v14M5 12h14"/>', curr:'<path d="M5 4.5h11l3 3v12H5z"/><path d="M8.5 10h7M8.5 13.5h7M8.5 17h4"/>',
};
const courseOf = (cls)=> COURSES[cls] || null;
const hashS = (s)=>{ let h = 0; for(const ch of String(s)) h = (h*31 + ch.charCodeAt(0)) >>> 0; return h.toString(36); };
async function saveCourses(){ await sset({lockedCourses:COURSES}); await writeCourseIdx(); }
// a tiny index Lock In reads, so a test row can say "Unit 3 notes ready" without loading all of this
async function writeCourseIdx(){
  const idx = {};
  for(const [k, c] of Object.entries(COURSES)) if(c.units && c.units.length) idx[k] = {units:c.units.map(u=>({n:u.n, t:u.t})), flat:!!(c.units[0]||{}).flat};
  await sset({lockedCourseIdx:idx});
}

// ----- which class and units a test is for -----
const normName = (s)=> String(s||"").toLowerCase().replace(/[^a-z0-9]/g,"");
function classForTest(t){
  if(!t) return "";
  if(t.cls && t.cls!=="Other") return t.cls;
  const n = normName(t.name);
  for(const c of CLASS_LIST.concat(Object.keys(COURSES).map(name=>({name})))){
    const keys = [c.name, c.name.replace(/^ap\s+/i,""), ...String(c.keys||"").split(",")].map(normName).filter(k=>k.length>=3);
    if(keys.some(k=>n.includes(k))) return c.name;
  }
  return "";
}
function testUnits(t){
  const c = courseOf(classForTest(t)); if(!c) return [];
  const saved = ((L.prefs||{}).units||{})[t.uid]; if(saved) return saved.filter(n=>c.units.some(u=>u.n===n));
  if(c.units.length===1) return [c.units[0].n];
  return C.unitsFor(c, t.name, t.topics);
}
// the topics in play right now: a class page's "study this" (SCOPE), or the units on the test you picked
function liveTopics(tu){
  if(SCOPE){ const c = courseOf(SCOPE.cls); return c ? c.units.flatMap(u=>u.topics.filter(tp=>SCOPE.topics.includes(tp.n)).map(tp=>({c, u, tp}))) : []; }
  const t = test(tu); if(!t) return [];
  const cls = classForTest(t), c = courseOf(cls), ns = testUnits(t); if(!c) return [];
  return c.units.filter(u=>ns.includes(u.n)).flatMap(u=>u.topics.map(tp=>({c, u, tp})));
}
// study items for those topics, with ids that stay the same when the course is rebuilt (so your flashcard boxes stick)
function courseItems(tu, type){
  const out = [];
  for(const {c, tp} of liveTopics(tu)){
    const mine = (c.notes||[]).filter(n=>n.topic===tp.n).flatMap(n=>n.cards||[]).concat(((c.ai||{})[tp.n]||{}).qa||[]);
    for(const it of C.items(tp, mine)){
      const x = {...it, id:"c" + hashS(c.name) + ":" + tp.n + ":" + hashS(it.q), mat:"course", topicName:`${tp.n} ${tp.t}`, ctopic:tp.n, ccls:c.name};
      if(type==="card" && !(x.a && (x.type==="card" || x.type==="cloze"))) continue;
      if(type==="qs" && x.type!=="q") continue;
      out.push(x);
    }
  }
  return out;
}
function courseTopics(tu){
  return liveTopics(tu).map(({c, tp})=>({t:`${tp.n} ${tp.t}`, text:topicNotesText(c, tp), terms:tp.terms.concat(tp.ex).slice(0, 18), key:"c:"+tp.n, mat:"course"}));
}
function courseTopicText(it){ const c = courseOf(it.ccls), tp = c && c.units.flatMap(u=>u.topics).find(t=>t.n===it.ctopic); return tp ? topicNotesText(c, tp) : ""; }

// ----- the notes for one topic -----
function topicNotes(c, tp){
  const notes = (c.notes||[]).filter(n=>n.topic===tp.n), cards = notes.flatMap(n=>n.cards||[]), ai = (c.ai||{})[tp.n] || {};
  const defs = {}; cards.forEach(k=>{ defs[k.q.toLowerCase()] = k.a; });
  const terms = [...new Set(tp.ex.concat(tp.terms))].slice(0, 20).map(t=>({t, d:defs[t.toLowerCase()] || defs[t.toLowerCase().replace(/\s*\(.*\)$/,"")] || ""}));
  cards.forEach(k=>{ if(!terms.some(x=>x.t.toLowerCase()===k.q.toLowerCase()) && k.q.split(" ").length <= 6) terms.push({t:k.q, d:k.a}); });
  return {objs:tp.objs, facts:tp.facts, big:tp.big, skip:tp.skip, terms, mine:notes.flatMap(n=>n.pts.filter(p=>!cards.some(k=>p.toLowerCase().startsWith(k.q.toLowerCase())))).slice(0, 20), ai:ai.pts||[], own:(c.mine||{})[tp.n]||""};
}
function topicNotesText(c, tp){
  const n = topicNotes(c, tp), L2 = [];
  if(n.objs.length) L2.push("Be able to:", ...n.objs.map(x=>"- "+x));
  if(n.facts.length) L2.push("Know this:", ...n.facts.map(x=>"- "+x));
  if(n.ai.length) L2.push("Study notes:", ...n.ai.map(x=>"- "+x));
  if(n.terms.length) L2.push("Key terms:", ...n.terms.map(x=>"- "+x.t + (x.d ? " - "+x.d : "")));
  if(n.mine.length) L2.push("From your notes:", ...n.mine.map(x=>"- "+x));
  if(n.own) L2.push("My notes:", n.own);
  if(n.skip.length) L2.push("Not on the test:", ...n.skip.map(x=>"- "+x));
  return L2.join("\n");
}
// bold the key terms inside a sentence
function boldTerms(s, terms){
  let h = esc(s);
  for(const t of terms.map(x=>x.t||x).filter(t=>t.length>=4).sort((a,b)=>b.length-a.length).slice(0, 14)){
    const rx = new RegExp("(^|[^\\w>])(" + esc(t).replace(/[.*+?^${}()|[\]\\]/g,"\\$&") + ")(?![\\w<])", "i");
    h = h.replace(rx, "$1<b>$2</b>");
  }
  return h;
}
function notesHTML(c, tp, opts){
  const n = topicNotes(c, tp), sec = (ic, title, body, cls)=> body ? `<div class="nsec ${cls||""}"><div class="nh">${I(ic,15)}<span>${title}</span></div>${body}</div>` : "";
  const ul = (a, f)=> a.length ? `<ul>${a.map(x=>`<li>${f ? f(x) : esc(x)}</li>`).join("")}</ul>` : "";
  return `<div class="tnotes">
    ${n.big.length && !(opts||{}).short ? `<p class="big-idea">${esc(n.big[0])}</p>` : ""}
    ${sec(IC2.target, "Be able to", ul(n.objs))}
    ${sec(IC2.list, "Know this", ul(n.facts, x=>boldTerms(x, n.terms)))}
    ${sec(IC.ai, "Study notes", ul(n.ai, x=>boldTerms(x, n.terms)))}
    ${sec(IC2.tag, "Key terms", n.terms.length ? `<div class="terms">${n.terms.map(x=>x.d ? `<div class="term"><b>${esc(x.t)}</b><span>${esc(x.d)}</span></div>` : "").join("")}<div class="chips">${n.terms.filter(x=>!x.d).map(x=>`<span class="chip">${esc(x.t)}</span>`).join("")}</div></div>` : "")}
    ${sec(IC.notes, "From your notes", ul(n.mine))}
    ${(opts||{}).short ? (n.own ? sec(IC2.pen, "My notes", `<div class="own">${esc(n.own)}</div>`) : "") : ""}
    ${sec(IC2.no, "Not on the test", ul(n.skip), "skipped")}
    ${!n.objs.length && !n.facts.length && !n.mine.length && !n.ai.length ? `<div class="small muted">Nothing found for this topic yet. Add your notes for it, or use “Better notes with AI”.</div>` : ""}
  </div>`;
}
function topicMarkdown(c, tp){
  return `## ${tp.n} ${tp.t}\n` + topicNotesText(c, tp).split("\n").map(l=>/:$/.test(l) ? `\n**${l.replace(/:$/,"")}**` : l).join("\n").trim();
}

// ----- the Classes screen -----
function allClasses(){
  const names = CLASS_LIST.filter(c=>c.level!=="club").map(c=>c.name);
  for(const k of Object.keys(COURSES)) if(!names.includes(k)) names.push(k);
  return names;
}
function showView(v){
  VIEW = v; $("home").hidden = v!=="home"; $("classes").hidden = v!=="classes"; $("run").hidden = true;
  $("classesBtn").classList.toggle("on", v==="classes");
  const u = new URL(location.href);
  if(v==="classes"){ u.searchParams.delete("test"); if(OPEN_CLASS) u.searchParams.set("class", OPEN_CLASS); else u.searchParams.delete("class"); }
  else u.searchParams.delete("class");
  history.replaceState(null, "", u);
  if(v==="classes") renderClasses(); else renderHome();
  window.scrollTo(0, 0);
}
function courseLine(c){
  if(!c || !c.units || !c.units.length) return c && c.files && c.files.length ? "Couldn't find units yet" : "Nothing added yet";
  const tps = c.units.reduce((a,u)=>a+u.topics.length, 0);
  return c.units[0].flat ? `${tps} topic${tps>1?"s":""} from your notes` : `${c.units.length} unit${c.units.length>1?"s":""} · ${tps} topic${tps>1?"s":""}`;
}
function renderClasses(){
  renderTests();
  document.title = OPEN_CLASS ? `Locked · ${OPEN_CLASS}` : "Locked · Classes";
  if(OPEN_CLASS) return renderClassPage();
  const names = allClasses();
  $("classes").innerHTML = `<section class="card wide-card"><div class="kick">Classes</div><h1>What you need to know</h1>
      <p class="muted lead">Add a class's stuff for the whole year once: the AP Course and Exam Description (CED), a syllabus or course outline, plus your notes. Locked splits it into units and topics and makes notes for each one. When a test for that class shows up in Lock In, the notes for its units are ready.</p></section>
    <div class="cgrid">${names.map(n=>{ const c = courseOf(n), has = c && c.units && c.units.length;
      return `<button class="ccard ${has?"has":""}" data-c="${esc(n)}"><span class="cc-ic">${I(has ? IC2.book : IC2.cap, 20)}</span><b>${esc(n)}</b><span class="small muted">${courseLine(c)}</span>
        ${has ? `<span class="cc-units">${c.units.slice(0, 12).map(u=>`<i title="${esc(u.t)}">${c.units[0].flat ? "" : u.n}</i>`).join("")}</span>` : `<span class="cc-add">${I(IC2.plus,14)} Add the curriculum</span>`}</button>`; }).join("")}
      <div class="ccard add"><span class="cc-ic">${I(IC2.plus, 20)}</span><b>Another class</b><input class="in" id="newClass" placeholder="Class name (e.g. AP Biology)"></div></div>
    ${names.length ? "" : `<p class="small muted center-t">Your classes come from Lock In (Settings → Classes). You can also add one here.</p>`}`;
}
let openUnits = new Set();
function renderClassPage(){
  const n = OPEN_CLASS, c = courseOf(n) || {name:n, files:[], units:[]}, files = c.files||[];
  const tests = TESTS.filter(t=>t.days>=0 && classForTest(t)===n);
  if(!openUnits.size && c.units.length){ const nu = tests.length ? testUnits(tests[0]) : []; (nu.length ? nu : [c.units[0].n]).forEach(u=>openUnits.add(u)); }
  $("classes").innerHTML = `
    <section class="card wide-card chead"><button class="ghost mini" id="clsBack">${I(IC2.back,14)} All classes</button>
      <div class="kick">Class</div><h1>${esc(n)}</h1><div class="muted">${courseLine(c)}${tests.length ? ` · ${tests.map(t=>{ const us = testUnits(t); return `<button class="link" data-gotest="${esc(t.uid)}">${esc(t.name)}</button>${us.length ? ` <span class="small">(${c.units[0] && c.units[0].flat ? "notes ready" : "Unit " + us.join(", ")})</span>` : ""}`; }).join(", ")}` : ""}</div></section>
    <section class="card" id="cFiles">
      <div class="card-h"><h2>Curriculum and notes</h2><span class="muted small">${files.length ? `${files.length} file${files.length>1?"s":""}` : ""}</span></div>
      <div class="drop" id="cDrop" tabindex="0">${I('<path d="M12 15V4"/><path d="M7.5 8.5L12 4l4.5 4.5"/><path d="M4 15v3a2 2 0 0 0 2 2h12a2 2 0 0 0 2-2v-3"/>', 30)}
        <div><b>Drop the whole year's stuff here</b><div class="muted small">The AP CED, a syllabus or course outline, and your notes · PDF, Word, slides or text · or <button type="button" class="link" id="cPick">pick files</button></div></div>
        <input type="file" id="cFileIn" multiple hidden accept=".pdf,.docx,.pptx,.txt,.md,.html,.htm,.rtf"></div>
      <div class="mat-actions"><button type="button" class="ghost mini" id="cPaste">${I('<path d="M9 4h6v3H9z"/><path d="M9 5.5H6.5A1.5 1.5 0 0 0 5 7v12.5A1.5 1.5 0 0 0 6.5 21h11a1.5 1.5 0 0 0 1.5-1.5V7a1.5 1.5 0 0 0-1.5-1.5H15"/>',15)}Paste notes</button>
        <button type="button" class="ghost mini" id="cFromFiles">${I(IC.notes,15)}From Lock In study files</button></div>
      <div id="cFileList">${files.map(f=>`<div class="mat" data-f="${esc(f.id)}"><span class="mat-ic">${I(f.role==="curr" ? IC2.curr : IC[f.kind]||IC.text, 18)}</span>
        <div class="grow"><b>${esc(f.title)}</b><div class="small muted">${f.role==="curr" ? "Curriculum" : "Notes"}${f.found ? " · "+esc(f.found) : ""}</div></div>
        <button class="ghost mini role" title="Switch between curriculum and notes">${f.role==="curr" ? "Use as notes" : "Use as curriculum"}</button><button class="icon fdel" title="Remove">${I(IC.trash)}</button></div>`).join("")
        || `<div class="empty small muted">The curriculum gives the units and topics (what's on the test). Your notes get matched to the topic they're about. Notes alone work too.</div>`}</div>
    </section>
    <section class="card" id="cHow"><div class="card-h"><h2>How it works</h2></div>
      <ol class="steps small"><li><b>Curriculum:</b> Locked finds every unit and topic, the learning objectives (what you should be able to do), and the essential knowledge (the facts the test is built on).</li>
      <li><b>Your notes:</b> each part goes to the topic it's about, and "term - definition" lines become key terms and flashcards.</li>
      <li><b>Tests:</b> name a test like “${esc(n)} Unit 3 test” in Lock In and those units' notes, flashcards and questions are ready in Locked. Change the units on the test's page.</li>
      <li><b>Optional:</b> “Better notes with AI” writes a prompt for ChatGPT, Claude or Gemini (no account setup here) and reads the answer back in.</li></ol></section>
    <section class="card wide-card" id="cUnits">
      <div class="card-h"><h2>What you need to know</h2>${c.units.length ? `<span class="row"><button class="ghost mini" id="cOpenAll">${c.units.every(u=>openUnits.has(u.n)) ? "Close all" : "Open all"}</button></span>` : ""}</div>
      ${c.units.length ? c.units.map(u=>unitBlock(c, u)).join("") : `<div class="empty small muted">Add the curriculum or your notes above, and the units and topics show up here.</div>`}
    </section>`;
}
function unitBlock(c, u){
  const open = openUnits.has(u.n), flat = u.flat;
  const nObj = u.topics.reduce((a,t)=>a+t.objs.length,0), nFact = u.topics.reduce((a,t)=>a+t.facts.length,0), nNotes = (c.notes||[]).filter(x=>x.unit===u.n && x.topic).length;
  return `<div class="unit ${open?"open":""}" data-u="${u.n}">
    <button class="uhead" title="${open ? "Hide" : "Show"} the topics"><span class="un">${flat ? I(IC2.book,16) : u.n}</span><div class="grow"><b>${flat ? "Topics" : `Unit ${u.n}`}${u.t && !flat && u.t!==`Unit ${u.n}` ? ` · ${esc(u.t)}` : ""}</b>
      <div class="small muted">${u.topics.length} topic${u.topics.length>1?"s":""}${nObj ? ` · ${nObj} goals` : ""}${nFact ? ` · ${nFact} facts` : ""}${nNotes ? ` · your notes matched` : ""}${u.weight ? ` · ${u.weight}% of the exam` : ""}</div></div><span class="chev">${I(IC2.chev,16)}</span></button>
    ${open ? `<div class="utopics">${u.topics.map(tp=>{ const nn = topicNotes(c, tp);
        return `<button class="trow" data-t="${esc(tp.n)}"><span class="tn">${tp.whole ? "" : esc(tp.n)}</span><div class="grow"><b>${esc(tp.t)}</b><div class="small muted">${esc((nn.objs[0] || nn.facts[0] || nn.mine[0] || "").slice(0, 150))}</div></div>
          <span class="tbadges">${nn.mine.length || nn.terms.some(x=>x.d) ? `<i title="Your notes are in here">${I(IC.notes,13)}</i>` : ""}${nn.ai.length ? `<i title="AI notes">${I(IC.ai,13)}</i>` : ""}${nn.own ? `<i title="Your own notes">${I(IC2.pen,13)}</i>` : ""}</span></button>`; }).join("")}
      <div class="ufoot"><button class="ghost mini u-read">${I(IC2.book,14)} Read the unit's notes</button><button class="ghost mini u-study">${I(IC.play,14)} Study this unit</button><button class="ghost mini u-ai">${I(IC.ai,14)} Better notes with AI</button></div></div>` : ""}
  </div>`;
}

// ----- adding files to a class -----
async function addCourseFiles(cls, files){
  for(const f of files){
    toast(`Reading ${esc(f.name)}…`, 20000);
    try{
      const r = await P.readFile(f), title = f.name.replace(/\.[^.]+$/,"");
      if(r.kind==="image" || r.text.replace(/\s/g,"").length < 40){ toast(`Couldn't find text in <b>${esc(f.name)}</b>. If it's a scan, paste the text instead.`); continue; }
      await addCourseText(cls, title, r.text, r.kind, f.name);
    }catch(e){ console.warn(e); toast(`Couldn't read <b>${esc(f.name)}</b>. Try saving it as PDF or pasting the text.`); }
  }
}
async function addCourseText(cls, title, text, kind, fname){
  const c = COURSES[cls] || (COURSES[cls] = {name:cls, files:[], units:[], notes:[], ai:{}, mine:{}, at:Date.now()});
  const id = uid(), role = C.looksLikeCurriculum(text, fname || title) ? "curr" : "notes";
  await idb.put("ct:"+id, text);
  c.files.push({id, title:title.slice(0, 90), kind, role, at:Date.now()});
  await rebuildCourse(c);
  const tps = c.units.reduce((a,u)=>a+u.topics.length, 0), f = c.files[c.files.length-1];
  toast(role==="curr" ? `Read <b>${esc(title)}</b> as the curriculum: ${c.units.length} unit${c.units.length>1?"s":""}, ${tps} topics.` : `Added <b>${esc(title)}</b> as notes${f.found ? ` · ${esc(f.found)}` : ""}.`, 6000);
}
// rebuild a class from its files: curriculum first (units and topics), then match the notes to topics
async function rebuildCourse(c){
  const texts = {}; for(const f of c.files) texts[f.id] = await idb.get("ct:"+f.id) || "";
  const curr = c.files.filter(f=>f.role==="curr"), notes = c.files.filter(f=>f.role!=="curr");
  const units = new Map();
  const merge = (u)=>{ if(!units.has(u.n)) return units.set(u.n, {...u, topics:u.topics.map(t=>({...t}))});
    const m = units.get(u.n); if(!m.t || /^Unit \d+$/.test(m.t)) m.t = u.t; m.weight = m.weight || u.weight;
    for(const t of u.topics){ const o = m.topics.find(x=>x.n===t.n); if(!o) m.topics.push({...t}); else for(const k of ["objs","facts","big","ex","skip","terms"]) o[k] = [...new Set(o[k].concat(t[k]))]; }
    m.topics.sort((a,b)=>+a.n.split(".")[1] - +b.n.split(".")[1]); };
  for(const f of curr){ const p = C.parse(texts[f.id]); p.units.forEach(merge); const tps = p.units.reduce((a,u)=>a+u.topics.length,0); f.found = p.units.length ? (p.units[0].flat ? `${tps} topics` : `${p.units.length} units, ${tps} topics`) : "no units found"; }
  // no curriculum: your notes are the outline
  if(!curr.length) for(const f of notes){ const p = C.parse(texts[f.id]); p.units.forEach(u=>merge(u.flat ? {...u, topics:u.topics.map(t=>({...t, n:`1.${t.n.split(".")[1]}`}))} : u)); }
  c.units = [...units.values()].sort((a,b)=>a.n-b.n);
  // flat (headings only) from several note files: renumber so topics don't collide
  if(c.units.length===1 && c.units[0].flat){ const seen = new Set(); c.units[0].topics = c.units[0].topics.filter(t=>{ const k = t.t.toLowerCase(); if(seen.has(k)) return false; seen.add(k); return true; }).map((t,i)=>({...t, n:`1.${i+1}`})); }
  c.notes = [];
  if(curr.length) for(const f of notes){ const m = C.match(c, texts[f.id], f.title); m.forEach(x=>x.file = f.id); c.notes.push(...m);
    const hit = m.filter(x=>x.topic), ts = new Set(hit.map(x=>x.topic)); f.found = ts.size ? `matched to ${ts.size} topic${ts.size>1?"s":""}` : "didn't match a topic yet"; }
  else notes.forEach(f=>{ f.found = ""; });
  c.at = Date.now();
  await saveCourses();
}

// ----- sheets: one topic's notes, a whole unit, the AI prompt -----
function findTopic(c, n){ for(const u of c.units){ const tp = u.topics.find(t=>t.n===n); if(tp) return {u, tp}; } return null; }
function openTopic(cls, n){
  const c = courseOf(cls), f = c && findTopic(c, n); if(!f) return;
  const {u, tp} = f, all = c.units.flatMap(x=>x.topics), i = all.indexOf(tp);
  const s = sheet(`${sheetHead(`${esc(cls)} · ${u.flat ? "Topic" : `Unit ${u.n}${tp.whole ? "" : " · Topic " + esc(tp.n)}`}`, esc(tp.t))}
    ${notesHTML(c, tp)}
    <div class="nsec"><div class="nh">${I(IC2.pen,15)}<span>My notes</span><span class="grow"></span><span class="small muted" id="ownMsg"></span></div><textarea class="in" id="ownTxt" rows="3" placeholder="Anything to add: what your teacher stressed, a mnemonic, a question to ask…">${esc((c.mine||{})[tp.n]||"")}</textarea></div>
    <div class="sh-f"><button class="icon" id="tPrev" title="Previous topic" ${i<=0?"disabled":""}>${I(IC2.back,16)}</button><button class="icon" id="tNext" title="Next topic" ${i>=all.length-1?"disabled":""}>${I('<path d="M9 6l6 6-6 6"/>',16)}</button>
      <span class="grow"></span><button class="ghost mini" id="tCopy">${I(IC2.copy,14)} Copy</button><button class="ghost mini" id="tBlurt">${I(IC.blurt,14)} Blurt it</button><button class="primary" id="tQuiz">${I(IC.play,14)} Quiz me</button></div>`, "wide");
  const ta = s.querySelector("#ownTxt"); let tmo;
  ta.oninput = ()=>{ clearTimeout(tmo); tmo = setTimeout(async ()=>{ c.mine = c.mine||{}; if(ta.value.trim()) c.mine[tp.n] = ta.value; else delete c.mine[tp.n]; await saveCourses(); s.querySelector("#ownMsg").textContent = "Saved"; }, 500); };
  s.querySelector("#tPrev").onclick = ()=> openTopic(cls, all[i-1].n);
  s.querySelector("#tNext").onclick = ()=> openTopic(cls, all[i+1].n);
  s.querySelector("#tCopy").onclick = async ()=>{ try{ await navigator.clipboard.writeText(topicMarkdown(c, tp)); toast("Copied the notes"); }catch(e){ toast("Couldn't copy. Try again."); } };
  s.querySelector("#tQuiz").onclick = ()=>{ closeSheet(); studyScope(cls, [tp.n], "recall"); };
  s.querySelector("#tBlurt").onclick = ()=>{ closeSheet(); studyScope(cls, [tp.n], "blurt"); };
}
function openUnitNotes(cls, un){
  const c = courseOf(cls), u = c && c.units.find(x=>x.n===un); if(!u) return;
  const s = sheet(`${sheetHead(`${esc(cls)}${u.flat ? "" : ` · Unit ${u.n}`}`, esc(u.flat ? "All topics" : u.t))}
    <div class="unotes">${u.topics.map(tp=>`<div class="ut"><div class="ut-h"><span class="tn">${tp.whole ? "" : esc(tp.n)}</span><b>${esc(tp.t)}</b></div>${notesHTML(c, tp, {short:true})}</div>`).join("")}</div>
    <div class="sh-f"><span class="grow small muted">${u.weight ? `${u.weight}% of the AP exam` : ""}</span><button class="ghost mini" id="uCopy">${I(IC2.copy,14)} Copy all</button><button class="primary" id="uStudy">${I(IC.play,14)} Study this unit</button></div>`, "wide read");
  s.querySelector("#uCopy").onclick = async ()=>{ try{ await navigator.clipboard.writeText(`# ${cls}${u.flat ? "" : ` · Unit ${u.n}: ${u.t}`}\n\n` + u.topics.map(tp=>topicMarkdown(c, tp)).join("\n\n")); toast("Copied. Paste it into Docs, Notion or anywhere."); }catch(e){ toast("Couldn't copy. Try again."); } };
  s.querySelector("#uStudy").onclick = ()=>{ closeSheet(); studyScope(cls, u.topics.map(t=>t.n)); };
}
// No API keys: write a prompt with the curriculum + your notes, paste it in any AI chat, paste the answer back
function openCourseAI(cls, un){
  const c = courseOf(cls), u = c && c.units.find(x=>x.n===un); if(!u) return;
  const src = u.topics.map(tp=>{ const n = topicNotes(c, tp);
    return `## ${tp.n} ${tp.t}\n${n.objs.map(x=>"Goal: "+x).join("\n")}\n${n.facts.map(x=>"Fact: "+x).join("\n")}${tp.ex.length ? "\nExamples: "+tp.ex.join(", ") : ""}${n.mine.length ? "\nMy notes: "+n.mine.join(" | ") : ""}${n.skip.length ? "\nNot on the test: "+n.skip.join(" ") : ""}`; }).join("\n\n").slice(0, 16000);
  const prompt = `I'm a high school student in ${cls}. Below is the curriculum for ${u.flat ? "my class" : `Unit ${u.n} (${u.t})`}, topic by topic, plus my own notes. Write study notes for each topic that cover exactly what I need to know for the test.

Rules:
- Keep the same topic headings, exactly like "## ${u.topics[0].n} ${u.topics[0].t}".
- Under each heading: 4 to 8 bullet points that start with "- ". Plain words, like a student explaining it. Include the names, dates, causes and effects, definitions or formulas that the goals and facts ask for.
- Then 2 to 4 practice questions for that topic, each as:
Q: question
A: short answer
- Skip anything listed as "Not on the test". No intro, no outro.

Curriculum and my notes:
${src}`;
  const s = sheet(`${sheetHead("Better notes with AI", esc(u.flat ? cls : `Unit ${u.n} · ${u.t}`))}
    <ol class="steps"><li><b>Copy the prompt.</b> It has the unit's goals, facts and your notes in it.</li><li><b>Paste it into</b> ChatGPT, Claude or Gemini.</li><li><b>Paste the answer back here.</b> Locked puts each part under its topic and adds the questions to your flashcards.</li></ol>
    <div class="row"><button class="primary" id="aiCopy">Copy the prompt</button><a class="ghost btn" href="https://claude.ai/new" target="_blank">Claude</a><a class="ghost btn" href="https://chatgpt.com/" target="_blank">ChatGPT</a><a class="ghost btn" href="https://gemini.google.com/app" target="_blank">Gemini</a></div>
    <textarea class="in" id="aiBack" rows="9" placeholder="## ${esc(u.topics[0].n)} ${esc(u.topics[0].t)}\n- …\nQ: …\nA: …"></textarea>
    <div class="sh-f"><span class="grow small muted" id="aiMsg"></span><button class="ghost sx">Cancel</button><button class="primary" id="aiAdd">Add these</button></div>`);
  s.querySelector("#aiCopy").onclick = async ()=>{ try{ await navigator.clipboard.writeText(prompt); s.querySelector("#aiMsg").textContent = "Copied. Paste it into the AI chat."; }catch(e){ s.querySelector("#aiBack").value = prompt; s.querySelector("#aiMsg").textContent = "Couldn't copy, so it's in the box: copy it from there."; } };
  s.querySelector("#aiAdd").onclick = async ()=>{
    const tx = s.querySelector("#aiBack").value, parts = tx.split(/^#{1,4}\s*(?:topic\s*)?(?=\d{1,2}\.\d{1,2}\b)/im).slice(1);
    if(!parts.length) return s.querySelector("#aiMsg").textContent = `Paste the answer with the "## ${u.topics[0].n} …" headings.`;
    let n = 0; c.ai = c.ai||{};
    for(const p of parts){ const key = p.match(/^(\d{1,2})\.(\d{1,2})/), tn = `${+key[1]}.${+key[2]}`; if(!findTopic(c, tn)) continue;
      const parsed = P.parse(p.replace(/^.*\n/,"")), pts = p.split("\n").filter(l=>/^\s*[-*•]\s+/.test(l)).map(l=>C.clean(l.replace(/^\s*[-*•]\s+/,""))).filter(Boolean);
      c.ai[tn] = {pts:pts.slice(0, 12), qa:parsed.items.filter(i=>i.type==="card" && i.a && /\?$/.test(i.q)).map(i=>({q:i.q, a:i.a})).slice(0, 6)}; n++; }
    await saveCourses(); closeSheet(); renderClasses(); toast(n ? `Added AI notes to <b>${n}</b> topic${n>1?"s":""}` : "Couldn't match the headings to this unit's topics.");
  };
}
function openCoursePaste(cls){
  const s = sheet(`${sheetHead("Add to " + esc(cls), "Paste the curriculum or your notes")}
    <input class="in" id="cpTitle" placeholder="Name (e.g. Unit 3 notes)">
    <textarea class="in" id="cpText" rows="12" placeholder="Paste anything. Headings like “Unit 3” and “Topic 3.2” help Locked put things in the right place."></textarea>
    <div class="sh-f"><span class="grow"></span><button class="ghost sx">Cancel</button><button class="primary" id="cpAdd">Add it</button></div>`);
  s.querySelector("#cpText").focus();
  s.querySelector("#cpAdd").onclick = async ()=>{ const tx = s.querySelector("#cpText").value; if(tx.trim().length < 20) return;
    closeSheet(); await addCourseText(cls, s.querySelector("#cpTitle").value.trim() || tx.trim().split("\n")[0].slice(0,40), tx, "text"); renderClasses(); };
}
function openCourseFromFiles(cls){
  const fs = [...FILES].sort((a,b)=>(b.at||0)-(a.at||0));
  const s = sheet(`${sheetHead("From Lock In", "Use one of your study files")}
    ${fs.length ? `<div class="pick">${fs.map(f=>`<button class="prow" data-f="${esc(f.id)}"><span class="mat-ic">${I(IC.notes,16)}</span><div class="grow"><b>${esc(f.title||f.name)}</b><div class="small muted">${esc(f.folder||"")}${f.name ? " · "+esc(f.name) : ""}</div></div></button>`).join("")}</div>`
      : `<div class="empty small muted">No study files yet. In Lock In, Settings → Study files lets you sync a folder or drop files in.</div>`}`);
  s.addEventListener("click", async e=>{ const b = e.target.closest(".prow"); if(!b) return; const f = FILES.find(x=>x.id===b.dataset.f); if(!f) return; closeSheet(); await addCourseText(cls, f.title||f.name, f.text||"", "notes", f.name); renderClasses(); });
}
// study straight from a class page (no test needed)
function studyScope(cls, topics, tech){
  SCOPE = {cls, topics};
  const kind = (L.prefs.kind||{})["class:"+cls] || (()=>{ for(const [k,rx] of RX_KIND) if(rx.test(cls)) return k; return "general"; })();
  const steps = tech ? [{tech: canRun(tech) ? tech : "blurt", min:15}] : recPlan(kind, "some", 25);
  startSession(steps);
}

// ----- the "What you need to know" card on a test's page -----
function renderNeed(){
  const box = $("needCard"), t = test();
  if(!t || SCOPE){ box.hidden = true; return; }
  const cls = classForTest(t), c = courseOf(cls);
  if(!cls){ box.hidden = true; return; }
  box.hidden = false;
  if(!c || !c.units.length){
    box.innerHTML = `<div class="need-empty"><span class="pic">${I(IC2.book,20)}</span><div class="grow"><b>Get ${esc(cls)}'s notes ready</b><div class="small muted">Add the curriculum (like the AP CED) and your notes once, and Locked makes what-you-need-to-know notes for every unit, including this test's.</div></div><button class="primary mini" data-cls="${esc(cls)}">Add the ${esc(cls)} curriculum</button></div>`;
    return;
  }
  const ns = testUnits(t), flat = c.units[0].flat, tps = c.units.filter(u=>ns.includes(u.n)).flatMap(u=>u.topics);
  box.innerHTML = `<div class="card-h"><div><div class="kick">What you need to know</div><h2>${flat ? esc(cls) : ns.length ? c.units.filter(u=>ns.includes(u.n)).map(u=>`Unit ${u.n} · ${esc(u.t)}`).join(" + ") : "Which units are on this test?"}</h2></div>
      <span class="row">${tps.length ? `<button class="ghost mini" id="needRead">${I(IC2.book,14)} Read the notes</button>` : ""}<button class="ghost mini" data-cls="${esc(cls)}">${I(IC2.cap,14)} ${esc(cls)}</button></span></div>
    ${flat ? "" : `<div class="uchips">${c.units.map(u=>`<button class="uchip ${ns.includes(u.n)?"on":""}" data-un="${u.n}" title="${esc(u.t)}">Unit ${u.n}</button>`).join("")}<span class="small muted">${((L.prefs||{}).units||{})[t.uid] ? "you picked these" : ns.length ? "from the test's name" : "pick the units, and Locked remembers"}</span></div>`}
    ${tps.length ? `<div class="need-list">${tps.slice(0, 40).map(tp=>`<button class="trow" data-t="${esc(tp.n)}"><span class="tn">${tp.whole ? "" : esc(tp.n)}</span><div class="grow"><b>${esc(tp.t)}</b><div class="small muted">${esc((tp.objs[0] || tp.facts[0] || "").slice(0, 120))}</div></div></button>`).join("")}</div>
      <div class="small muted need-foot">The flashcards, fill in the blanks and explain-it questions below include ${tps.length} topic${tps.length>1?"s":""} from ${esc(cls)}'s curriculum${c.notes && c.notes.length ? " and your notes" : ""}.</div>` : ""}`;
}
function openNeedNotes(){
  const t = test(), cls = classForTest(t), c = courseOf(cls), ns = testUnits(t);
  const us = c.units.filter(u=>ns.includes(u.n));
  if(us.length===1) return openUnitNotes(cls, us[0].n);
  const s = sheet(`${sheetHead(esc(cls), esc(t.name))}<div class="unotes">${us.map(u=>`<div class="kick">Unit ${u.n} · ${esc(u.t)}</div>` + u.topics.map(tp=>`<div class="ut"><div class="ut-h"><span class="tn">${esc(tp.n)}</span><b>${esc(tp.t)}</b></div>${notesHTML(c, tp, {short:true})}</div>`).join("")).join("")}</div>
    <div class="sh-f"><span class="grow"></span><button class="ghost mini" id="nCopy">${I(IC2.copy,14)} Copy all</button></div>`, "wide read");
  s.querySelector("#nCopy").onclick = async ()=>{ try{ await navigator.clipboard.writeText(`# ${t.name}\n\n` + us.flatMap(u=>u.topics).map(tp=>topicMarkdown(c, tp)).join("\n\n")); toast("Copied"); }catch(e){ toast("Couldn't copy. Try again."); } };
}

// ----- events (wired by locked.js once its helpers exist) -----
function openClass(name){ OPEN_CLASS = name; openUnits = new Set(); showView("classes"); }
function wireClasses(){
$("classesBtn").onclick = ()=>{ if(VIEW==="classes" && OPEN_CLASS){ OPEN_CLASS = ""; renderClasses(); history.replaceState(null, "", location.pathname + "?view=classes"); } else { OPEN_CLASS = ""; showView("classes"); } };
$("needCard").addEventListener("click", async e=>{
  const t = test(); if(!t) return;
  const go = e.target.closest("[data-cls]"); if(go) return openClass(go.dataset.cls);
  if(e.target.closest("#needRead")) return openNeedNotes();
  const uc = e.target.closest(".uchip");
  if(uc){ const n = +uc.dataset.un, cur2 = testUnits(t), next = cur2.includes(n) ? cur2.filter(x=>x!==n) : [...cur2, n].sort((a,b)=>a-b);
    L.prefs.units = {...(L.prefs.units||{}), [t.uid]:next}; await saveL(); renderHome(); return; }
  const tr = e.target.closest(".trow"); if(tr) openTopic(classForTest(t), tr.dataset.t);
});
$("classes").addEventListener("click", async e=>{
  if(e.target.closest("#clsBack")){ OPEN_CLASS = ""; showView("classes"); return; }
  const gt = e.target.closest("[data-gotest]"); if(gt){ cur = gt.dataset.gotest; ask = {stage:null, min:null}; const u = new URL(location.href); u.searchParams.set("test", cur); history.replaceState(null, "", u); showView("home"); return; }
  const cc = e.target.closest(".ccard[data-c]"); if(cc) return openClass(cc.dataset.c);
  if(e.target.closest("#cPick") || (e.target.closest("#cDrop") && !e.target.closest("button"))) return $("cFileIn").click();
  if(e.target.closest("#cPaste")) return openCoursePaste(OPEN_CLASS);
  if(e.target.closest("#cFromFiles")) return openCourseFromFiles(OPEN_CLASS);
  if(e.target.closest("#cOpenAll")){ const c = courseOf(OPEN_CLASS); if(c.units.every(u=>openUnits.has(u.n))) openUnits.clear(); else c.units.forEach(u=>openUnits.add(u.n)); renderClassPage(); return; }
  const fr = e.target.closest("#cFileList .mat");
  if(fr){ const c = courseOf(OPEN_CLASS), f = c.files.find(x=>x.id===fr.dataset.f); if(!f) return;
    if(e.target.closest(".role")){ f.role = f.role==="curr" ? "notes" : "curr"; await rebuildCourse(c); renderClassPage(); return; }
    if(e.target.closest(".fdel")){ const b = e.target.closest(".fdel");
      if(!b.classList.contains("sure")){ b.classList.add("sure"); b.innerHTML = "Remove?"; setTimeout(()=>{ if(b.isConnected){ b.classList.remove("sure"); b.innerHTML = I(IC.trash); } }, 3000); return; }
      c.files = c.files.filter(x=>x.id!==f.id); idb.del("ct:"+f.id); if(!c.files.length) delete COURSES[OPEN_CLASS]; else await rebuildCourse(c); await saveCourses(); renderClassPage(); return; }
    return; }
  const un = e.target.closest(".unit"); if(!un) return; const n = +un.dataset.u;
  if(e.target.closest(".uhead")){ openUnits.has(n) ? openUnits.delete(n) : openUnits.add(n); renderClassPage(); return; }
  const tr = e.target.closest(".trow"); if(tr) return openTopic(OPEN_CLASS, tr.dataset.t);
  if(e.target.closest(".u-read")) return openUnitNotes(OPEN_CLASS, n);
  if(e.target.closest(".u-ai")) return openCourseAI(OPEN_CLASS, n);
  if(e.target.closest(".u-study")){ const c = courseOf(OPEN_CLASS), u = c.units.find(x=>x.n===n); studyScope(OPEN_CLASS, u.topics.map(t=>t.n)); }
});
$("classes").addEventListener("change", e=>{ if(e.target.id==="cFileIn"){ const fs = [...e.target.files]; e.target.value = ""; addCourseFiles(OPEN_CLASS, fs).then(renderClasses); } });
$("classes").addEventListener("keydown", e=>{
  if(e.target.id==="newClass" && e.key==="Enter"){ const v = e.target.value.trim(); if(!v) return; if(!allClasses().includes(v)) COURSES[v] = {name:v, files:[], units:[], notes:[], ai:{}, mine:{}, at:Date.now()}; saveCourses(); openClass(v); }
  if(e.target.id==="cDrop" && e.key==="Enter") $("cFileIn").click();
});
}
