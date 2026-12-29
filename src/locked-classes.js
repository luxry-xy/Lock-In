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
  ask:'<path d="M4.5 5.5h15v10.5H11l-4.5 3.5V16h-2z"/><path d="M8.5 9.5h7M8.5 12.5h4"/>', eye:'<path d="M2.5 12S6 5.5 12 5.5 21.5 12 21.5 12 18 18.5 12 18.5 2.5 12 2.5 12z"/><circle cx="12" cy="12" r="2.8"/>', eyeoff:'<path d="M4 4l16 16"/><path d="M9.5 6A9.6 9.6 0 0 1 12 5.5c6 0 9.5 6.5 9.5 6.5a16 16 0 0 1-3 3.7M6 7.6A16 16 0 0 0 2.5 12S6 18.5 12 18.5a9.300 9.300 0 0 0 3.600-.7"/>',
  warn:'<path d="M12 4.500l8.500 15h-17z"/><path d="M12 10v4.500"/><circle cx="12" cy="17" r=".6" fill="currentColor"/>', steps:'<path d="M4 18.5l4.500-4.500 3 3L20 8.500"/><path d="M15 8.500h5v5"/>', lib:'<path d="M5 4.500h4v15H5zM9 4.500h4v15H9z"/><path d="M13.500 6.200l3.800-1 3.700 14-3.800 1z"/>',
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
  return {objs:tp.objs, facts:tp.facts, big:tp.big, skip:tp.skip, miss:tp.miss||[], work:tp.work||[], terms, mine:(()=>{ const ls = notes.flatMap(n=>n.pts.filter(p=>!cards.some(k=>p.toLowerCase().startsWith(k.q.toLowerCase()))));
    return typeof LockedNotes!=="undefined" && ls.length > 8 ? LockedNotes.rank(ls, terms.map(x=>x.t), 10) : ls.slice(0, 20); })(), ai:ai.pts||[], own:(c.mine||{})[tp.n]||""};
}
function topicNotesText(c, tp){
  const n = topicNotes(c, tp), L2 = [];
  if(n.objs.length) L2.push("Be able to:", ...n.objs.map(x=>"- "+x));
  if(n.facts.length) L2.push("Know this:", ...n.facts.map(x=>"- "+x));
  if(n.work.length) L2.push("Worked example:", ...n.work.map(x=>"- "+x));
  if(n.miss.length) L2.push("Common mistakes:", ...n.miss.map(x=>"- "+x));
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
    ${sec(IC2.steps, "Worked example", ul(n.work))}
    ${sec(IC2.warn, "Common mistakes", ul(n.miss), "missd")}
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
      <p class="muted lead">Classes Locked knows (every AP class and the common high school ones) come with units, notes, common mistakes and a chat you can ask anything. Add your own syllabus and notes to any of them, or change what's there. When a test shows up in Lock In, the notes for its units are ready.</p>
      <div class="mat-actions"><button class="ghost mini" id="libOpen">${I(IC2.lib,15)} Browse the class library</button></div></section>
    <div class="cgrid">${names.map(n=>{ const c = courseOf(n), has = c && c.units && c.units.length;
      return `<button class="ccard ${has?"has":""}" data-c="${esc(n)}"><span class="cc-ic">${I(has ? IC2.book : IC2.cap, 20)}</span><b>${esc(n)}</b><span class="small muted">${tierName(n) ? tierName(n) + " · " : ""}${courseLine(c)}${has ? (()=>{ const pr = classProgress(c); return pr.learned ? ` · ${pr.learned} learned` : ""; })() : ""}</span>
        ${has ? `<span class="cc-units">${c.units.slice(0, 12).map(u=>`<i title="${esc(u.t)}">${c.units[0].flat ? "" : u.n}</i>`).join("")}</span>` : `<span class="cc-add">${I(IC2.plus,14)} ${(()=>{ const m = libFor(n); return m ? "Looks like " + esc(m.e.name) + ", or build your own" : "Build it from your syllabus"; })()}</span>`}</button>`; }).join("")}
      <div class="ccard add"><span class="cc-ic">${I(IC2.plus, 20)}</span><b>Another class</b><input class="in" id="newClass" placeholder="Like AP Bio, then Enter"></div></div>
    ${names.length ? "" : `<p class="small muted center-t">Your classes come from Lock In (Settings → Classes). You can also add one here.</p>`}`;
}
let openUnits = new Set();
function renderClassPage(){
  const n = OPEN_CLASS, c = courseOf(n) || {name:n, files:[], units:[]}, files = c.files||[];
  const tests = TESTS.filter(t=>t.days>=0 && classForTest(t)===n);
  if(!openUnits.size && c.units.length){ const nu = tests.length ? testUnits(tests[0]) : []; (nu.length ? nu : [c.units[0].n]).forEach(u=>openUnits.add(u)); }
  $("classes").innerHTML = `
    <section class="card wide-card chead"><button class="ghost mini" id="clsBack">${I(IC2.back,14)} All classes</button>
      <div class="kick">Class</div><h1>${esc(n)}</h1><div class="muted">${tierName(n) ? esc(tierName(n)) + " · " : ""}${courseLine(c)}${(L.prefs.setup||{})[n] ? ` · <button class="link" id="setupEdit">Change level or finished units</button>` : ""}${tests.length ? ` · ${tests.map(t=>{ const us = testUnits(t); return `<button class="link" data-gotest="${esc(t.uid)}">${esc(t.name)}</button>${us.length ? ` <span class="small">(${c.units[0] && c.units[0].flat ? "notes ready" : "Unit " + us.join(", ")})</span>` : ""}`; }).join(", ")}` : ""}</div></section>
    ${c.units.length ? setupHTML(n, c) : libOfferHTML(n, c) + setupHTML(n, c)}
    ${c.units.length ? `<section class="card wide-card" id="cLearn">${learnCardHTML(n)}</section>` : ""}
    ${c.units.length ? libOfferHTML(n, c) : ""}
    ${files.length ? `<section class="card wide-card" id="cAsk"><div class="askbox" data-ask="${esc(n)}"></div></section>` : ""}
    <section class="card" id="cFiles">
      <div class="card-h"><h2>Sources</h2><span class="muted small">${files.length ? `${files.length} source${files.length>1?"s":""}${files.some(f=>f.mute) ? ` · ${files.filter(f=>!f.mute).length} used in the chat` : ""}` : ""}</span></div>
      <div class="drop" id="cDrop" tabindex="0">${I('<path d="M12 15V4"/><path d="M7.5 8.5L12 4l4.5 4.5"/><path d="M4 15v3a2 2 0 0 0 2 2h12a2 2 0 0 0 2-2v-3"/>', 30)}
        <div><b>Drop the whole year's stuff here</b><div class="muted small">The AP CED, a syllabus or course outline, and your notes · PDF, Word, slides or text · or <button type="button" class="link" id="cPick">pick files</button></div></div>
        <input type="file" id="cFileIn" multiple hidden accept=".pdf,.docx,.pptx,.txt,.md,.html,.htm,.rtf"></div>
      <div class="mat-actions"><button type="button" class="ghost mini" id="cPaste">${I('<path d="M9 4h6v3H9z"/><path d="M9 5.5H6.5A1.5 1.5 0 0 0 5 7v12.5A1.5 1.5 0 0 0 6.5 21h11a1.5 1.5 0 0 0 1.5-1.5V7a1.5 1.5 0 0 0-1.5-1.5H15"/>',15)}Paste notes</button>
        <button type="button" class="ghost mini" id="cFromFiles">${I(IC.notes,15)}From Lock In study files</button></div>
      <div id="cFileList">${files.map(f=>`<div class="mat ${f.mute?"muted-src":""}" data-f="${esc(f.id)}"><span class="mat-ic">${I(f.lib ? IC2.lib : f.role==="curr" ? IC2.curr : IC[f.kind]||IC.text, 18)}</span>
        <div class="grow"><b>${esc(f.title)}</b><div class="small muted">${f.lib ? "Built in" + (f.edited ? ", edited by you" : "") : f.role==="curr" ? "Curriculum" : "Notes"}${f.found ? " · "+esc(f.found) : ""}</div></div>
        <button class="icon fmute" title="${f.mute ? "Not used in the chat. Click to use it" : "Used in the chat. Click to leave it out"}" aria-pressed="${!f.mute}">${I(f.mute ? IC2.eyeoff : IC2.eye)}</button><button class="icon fnotes" title="Study notes made from it">${I(IC2.book)}</button><button class="icon fedit" title="Read or edit it">${I(IC.edit)}</button><button class="icon fdel" title="Delete">${I(IC.trash)}</button></div>`).join("")
        || `<div class="empty small muted">The curriculum gives the units and topics (what's on the test). Your notes get matched to the topic they're about. Notes alone work too.</div>`}</div>
    </section>
    <section class="card" id="cHow"><div class="card-h"><h2>How it works</h2></div>
      <ol class="steps small"><li><b>Curriculum:</b> Locked finds every unit and topic, the learning objectives (what you should be able to do), and the essential knowledge (the facts the test is built on).</li>
      <li><b>Your notes:</b> each part goes to the topic it's about, and "term - definition" lines become key terms and flashcards.</li>
      <li><b>Tests:</b> name a test like “${esc(n)} Unit 3 test” in Lock In and those units' notes, flashcards and questions are ready in Locked. Change the units on the test's page.</li>
      <li><b>Optional:</b> “Better notes with AI” writes a prompt for ChatGPT, Claude or Gemini (no account setup here) and reads the answer back in.</li>
      <li><b>Your sources are yours:</b> edit, leave out or delete any of them, even the built-in one. The notes and the chat follow whatever is there.</li></ol></section>
    <section class="card wide-card" id="cUnits">
      <div class="card-h"><h2>What you need to know</h2>${c.units.length ? `<span class="row"><button class="ghost mini" id="cOpenAll">${c.units.every(u=>openUnits.has(u.n)) ? "Close all" : "Open all"}</button></span>` : ""}</div>
      ${c.units.length ? c.units.map(u=>unitBlock(c, u)).join("") : `<div class="empty small muted">Add the curriculum or your notes above, and the units and topics show up here.</div>`}
    </section>`;
  mountAsk();
}
function unitBlock(c, u){
  const open = openUnits.has(u.n), flat = u.flat;
  const nObj = u.topics.reduce((a,t)=>a+t.objs.length,0), nFact = u.topics.reduce((a,t)=>a+t.facts.length,0), nNotes = (c.notes||[]).filter(x=>x.unit===u.n && x.topic).length;
  return `<div class="unit ${open?"open":""}" data-u="${u.n}">
    <button class="uhead" title="${open ? "Hide" : "Show"} the topics"><span class="un">${flat ? I(IC2.book,16) : u.n}</span><div class="grow"><b>${isDone(c.name, u.n) ? `<i class="udone">done</i> ` : ""}${flat ? "Topics" : `Unit ${u.n}`}${u.t && !flat && u.t!==`Unit ${u.n}` ? ` · ${esc(u.t)}` : ""}</b>
      <div class="small muted">${u.topics.length} topic${u.topics.length>1?"s":""}${nObj ? ` · ${nObj} goal${nObj>1?"s":""}` : ""}${nFact ? ` · ${nFact} fact${nFact>1?"s":""}` : ""}${nNotes ? ` · your notes matched` : ""}${u.weight ? ` · ${u.weight}% of the exam` : ""}</div></div><span class="chev">${I(IC2.chev,16)}</span></button>${flat ? "" : `<button class="icon utick ${isDone(c.name, u.n)?"on":""}" data-tick="${u.n}" aria-pressed="${isDone(c.name, u.n)}" title="${isDone(c.name, u.n) ? "Finished in class. Click to undo" : "Tick it if your class finished this unit"}">${I(IC.check,14)}</button>`}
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
const TKEYS = ["objs","facts","big","ex","skip","miss","work","terms"];
const titleWords = (s)=> new Set(P.keyWords(s).filter(w=>w.length>=4).map(w=>w.replace(/(ing|ed|es|s)$/,"")));
function mergeLib(units, lib){
  const all = [...units.values()].flatMap(u=>u.topics.map(t=>({u, t, w:titleWords(t.t)}))), alike = (a, b)=>{ let n = 0; a.forEach(x=>{ if(b.has(x)) n++; }); return n ? n*2/(a.size+b.size) : 0; };
  const had = new Set(units.keys());
  for(const lu of lib){ let hit = 0; for(const lt of lu.topics){
    const w = titleWords(lt.t); let best = null, sc = 0;
    for(const x of all){ const s2 = alike(w, x.w) + (x.u.n===lu.n ? .1 : 0); if(s2 > sc){ sc = s2; best = x; } }
    if(best && sc >= .5){ for(const k of TKEYS) if(k!=="objs" || !best.t.objs.length) best.t[k] = [...new Set((best.t[k]||[]).concat(lt[k]||[]))]; hit++; continue; }
    // no topic like it in yours: add it to the unit with the same name
    const u = [...units.values()].find(x=>alike(titleWords(x.t), titleWords(lu.t)) >= .5); if(!u) continue; hit++;
    u.topics.push({...lt, whole:undefined, n:`${u.n}.${Math.max(0, ...u.topics.map(t=>+t.n.split(".")[1])) + 1}`});
    }
    if(!hit && !had.has(lu.n)) units.set(lu.n, {...lu});          // a unit your curriculum doesn't get to yet
  }
}
// rebuild a class from its files: curriculum first (units and topics), then match the notes to topics
async function rebuildCourse(c){
  const texts = {}; for(const f of c.files) texts[f.id] = await idb.get("ct:"+f.id) || "";
  const curr = c.files.filter(f=>f.role==="curr"), notes = c.files.filter(f=>f.role!=="curr");
  const units = new Map();
  const merge = (u)=>{ if(!units.has(u.n)) return units.set(u.n, {...u, topics:u.topics.map(t=>({...t}))});
    const m = units.get(u.n); if(!m.t || /^Unit \d+$/.test(m.t)) m.t = u.t; m.weight = m.weight || u.weight;
    for(const t of u.topics){ const o = m.topics.find(x=>x.n===t.n); if(!o) m.topics.push({...t}); else for(const k of TKEYS) o[k] = [...new Set((o[k]||[]).concat(t[k]||[]))]; }
    m.topics.sort((a,b)=>+a.n.split(".")[1] - +b.n.split(".")[1]); };
  // your own curriculum decides the units; the built-in one then fills it in (matched by title, since the numbers can differ)
  curr.sort((a,b)=>(a.lib?1:0)-(b.lib?1:0));
  for(const f of curr){ const p = C.parse(texts[f.id]); if(f.lib && units.size && ![...units.values()][0].flat) mergeLib(units, p.units); else if(f.lib && units.size){ units.clear(); p.units.forEach(merge); } else p.units.forEach(merge); const tps = p.units.reduce((a,u)=>a+u.topics.length,0); f.found = p.units.length ? (p.units[0].flat ? `${tps} topics` : `${p.units.length} units, ${tps} topics`) : "no units found"; }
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

// ----- the class library (locked-library.js): fill a class in by its name, or pick one -----
// libFor (which built-in class fits this name and level) is in locked-setup.js
const hasLib = (c)=> !!(c && (c.files||[]).some(f=>f.lib));
async function addFromLibrary(cls, name, quiet){
  const e = LockedLibrary.get(name); if(!e) return;
  const c = COURSES[cls] || (COURSES[cls] = {name:cls, files:[], units:[], notes:[], ai:{}, mine:{}, at:Date.now()}), id = uid();
  await idb.put("ct:"+id, LockedLibrary.toText(e));
  c.files = (c.files||[]).filter(f=>{ if(f.lib) idb.del("ct:"+f.id); return !f.lib; });
  c.files.unshift({id, title:e.name, kind:"text", role:"curr", lib:e.name, at:Date.now()});
  if((L.prefs.noLib||{})[cls]){ delete L.prefs.noLib[cls]; await saveL(); }
  await rebuildCourse(c);
  if(!quiet) toast(`Filled in <b>${esc(cls)}</b> with ${esc(e.name)}: ${c.units.length} units.`, 5000);
}
// classes with nothing in them yet get filled in by themselves when the name is a clear match
async function autoLibrary(){
  const got = [];
  for(const n of allClasses()){
    const c = courseOf(n); if((c && (c.files||[]).length) || (L.prefs.noLib||{})[n]) continue;
    const m = libFor(n); if(m && m.sure){ await addFromLibrary(n, m.e.name, true); got.push(n); }
  }
  return got;
}
async function newClass(v){
  const same = allClasses().find(n=>normName(n)===normName(v)); if(same) return openClass(same);
  const m = LockedLibrary.match(v);
  if(m && m.sure) await addFromLibrary(v, m.e.name); else { COURSES[v] = {name:v, files:[], units:[], notes:[], ai:{}, mine:{}, at:Date.now()}; await saveCourses(); }
  openClass(v);
}
function libOfferHTML(n, c){
  if(hasLib(c)) return "";
  const m = libFor(n), empty = !(c.files||[]).length;
  if(!empty && (!m || (c.files||[]).some(f=>f.built))) return "";
  return `<section class="card wide-card liboffer"><span class="cc-ic">${I(IC2.lib,20)}</span><div class="grow"><b>${m ? (m.sure ? `Locked has ${esc(m.e.name)} built in` : `Is this ${esc(m.e.name)}?`) : "This one isn't built in"}</b>
      <div class="small muted">${m ? (empty ? "Units, notes, common mistakes and examples, ready to go. You can edit or delete any of it." : "Add it next to your own files. Your files stay, and your curriculum keeps its units.") : "Build it from your syllabus and it works like the others. Or pick a built-in class that's close."}</div></div>
      <button class="ghost mini" id="libOther">${m ? "Pick another" : "Browse the library"}</button><button class="${m ? "ghost" : "primary"} mini" data-build="1">Build my own</button>${m ? `<button class="primary mini" data-libadd="${esc(m.e.name)}">Add it</button>` : ""}</section>`;
}
function openLibrary(cls){
  const s = sheet(`${sheetHead("Class library", cls ? "Pick what " + esc(cls) + " is closest to" : "Classes that are ready to go")}
    <input class="in" id="lbQ" placeholder="Search, like apush or chem">
    <div class="pick" id="lbList"></div>
    <div class="small muted">AP unit names and exam weights come from AP's own course pages. The notes are written in plain words for Lock In, so if your teacher says something different, go with your teacher.</div>`);
  const draw = ()=>{ const q = normName(s.querySelector("#lbQ").value), hit = q && LockedLibrary.match(s.querySelector("#lbQ").value);
    let ls = LockedLibrary.list().filter(e=>!q || [e.name, ...e.alias].some(k=>normName(k).includes(q)));
    if(hit) ls = [hit.e, ...ls.filter(e=>e!==hit.e)];
    s.querySelector("#lbList").innerHTML = ls.map(e=>`<button class="prow" data-e="${esc(e.name)}"><span class="mat-ic">${I(IC2.book,16)}</span><div class="grow"><b>${esc(e.name)}</b><div class="small muted">${e.units.length} units · ${esc(e.units.slice(0,3).map(u=>u.t).join(", "))}…</div></div>${allClasses().some(n=>(courseOf(n)||{files:[]}).files.some(f=>f.lib===e.name)) ? `<span class="small muted">added</span>` : ""}</button>`).join("") || `<div class="empty small muted">Nothing by that name. You can still make the class and add your own syllabus.</div>`; };
  draw(); s.querySelector("#lbQ").oninput = draw; s.querySelector("#lbQ").focus();
  s.querySelector("#lbList").onclick = async (ev)=>{ const b = ev.target.closest(".prow"); if(!b) return; const e = b.dataset.e; closeSheet();
    const to = cls || allClasses().find(n=>hasLib(courseOf(n)) && courseOf(n).files.some(f=>f.lib===e)) || allClasses().find(n=>{ const m = libFor(n); return m && m.sure && m.e.name===e; }) || e;
    if(!(courseOf(to) && courseOf(to).files.some(f=>f.lib===e))) await addFromLibrary(to, e);
    openClass(to); };
}
// read or change any source. The notes, flashcards and chat are rebuilt from the new words
async function openSourceEdit(cls, id){
  const c = courseOf(cls), f = c && c.files.find(x=>x.id===id); if(!f) return;
  const text = await idb.get("ct:"+id) || "", e = f.lib && LockedLibrary.get(f.lib);
  const s = sheet(`${sheetHead(`${esc(cls)} · ${f.lib ? "Built-in source" : "Your source"}`, "Edit this source")}
    <input class="in" id="seT" value="${esc(f.title)}" placeholder="Name">
    <textarea class="in srcedit" id="seX" rows="18" spellcheck="false">${esc(text)}</textarea>
    ${e ? `<div class="small muted">${e.ap ? "Unit names and weights: " : "Outline: "}${e.url ? `<a href="${esc(e.url)}" target="_blank" rel="noopener">${e.ap ? "AP's course page" : esc(e.src)}</a>` : esc(e.src)}${e.ap ? " (checked Dec 2026)" : ""}. Notes are in Lock In's own words.${e.note ? " " + esc(e.note) : ""}</div>` : ""}
    <div class="small muted">Lines like “Unit 3: …”, “Topic 3.2 …” and “Common mistakes:” tell Locked where things go.</div>
    <div class="sh-f">${f.lib ? `<button class="ghost mini" id="seReset">Reset to the original</button>` : `<button class="ghost mini" id="seRole">${f.role==="curr" ? "Use as notes" : "Use as the curriculum"}</button>`}<span class="grow"></span><button class="ghost sx">Cancel</button><button class="primary" id="seSave">Save</button></div>`, "wide");
  const done = async (msg)=>{ await rebuildCourse(c); closeSheet(); if(VIEW==="classes") renderClasses(); toast(msg); };
  s.querySelector("#seSave").onclick = async ()=>{ const v = s.querySelector("#seX").value; if(!v.trim()) return toast("It's empty. To get rid of it, use the trash button.");
    f.title = s.querySelector("#seT").value.trim().slice(0, 90) || f.title; if(v!==text){ f.edited = Date.now(); await idb.put("ct:"+id, v); } await done("Saved. Notes and chat use the new version."); };
  if(f.lib) s.querySelector("#seReset").onclick = ()=>{ s.querySelector("#seX").value = LockedLibrary.toText(e); toast("Back to the original. Press Save to keep it."); };
  else s.querySelector("#seRole").onclick = async ()=>{ f.role = f.role==="curr" ? "notes" : "curr"; await done(f.role==="curr" ? "Using it as the curriculum" : "Using it as notes"); };
}

// notes made from one file you added to the class (its text is in IndexedDB)
async function openCourseFileNotes(c, f){
  const text = await idb.get("ct:"+f.id) || "", notes = LockedNotes.make(text);
  const s = sheet(`${sheetHead(`${esc(c.name)} · Study notes made from your file`, esc(f.title))}${notesBlockHTML(notes)}
    <div class="sh-f"><span class="grow small muted">${f.role==="curr" ? "The unit-by-unit notes are under “What you need to know”." : "Each part also goes under the topic it matches."}</span><button class="ghost mini" id="fnCopy">${I(IC2.copy,14)} Copy</button></div>`, "wide read");
  s.querySelector("#fnCopy").onclick = async ()=>{ try{ await navigator.clipboard.writeText(LockedNotes.markdown(f.title, notes)); toast("Copied"); }catch(e){ toast("Couldn't copy. Try again."); } };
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
      <span class="grow"></span><button class="ghost mini" id="tAsk">${I(IC2.ask,14)} Ask about it</button><button class="ghost mini" id="tCopy">${I(IC2.copy,14)} Copy</button><button class="ghost mini" id="tBlurt">${I(IC.blurt,14)} Blurt it</button><button class="primary" id="tQuiz">${I(IC.play,14)} Quiz me</button></div>`, "wide");
  const ta = s.querySelector("#ownTxt"); let tmo;
  ta.oninput = ()=>{ clearTimeout(tmo); tmo = setTimeout(async ()=>{ c.mine = c.mine||{}; if(ta.value.trim()) c.mine[tp.n] = ta.value; else delete c.mine[tp.n]; await saveCourses(); s.querySelector("#ownMsg").textContent = "Saved"; }, 500); };
  s.querySelector("#tPrev").onclick = ()=> openTopic(cls, all[i-1].n);
  s.querySelector("#tNext").onclick = ()=> openTopic(cls, all[i+1].n);
  s.querySelector("#tCopy").onclick = async ()=>{ try{ await navigator.clipboard.writeText(topicMarkdown(c, tp)); toast("Copied the notes"); }catch(e){ toast("Couldn't copy. Try again."); } };
  s.querySelector("#tAsk").onclick = ()=> openAsk(cls, {topic:tp.n});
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
  if(await setupClick(e, OPEN_CLASS)) return;
  const tk = e.target.closest("[data-tick]"); if(tk){ await toggleDone(OPEN_CLASS, +tk.dataset.tick); renderClassPage(); return; }
  if(learnClick(e, OPEN_CLASS)) return;
  const gt = e.target.closest("[data-gotest]"); if(gt){ cur = gt.dataset.gotest; ask = {stage:null, min:null}; const u = new URL(location.href); u.searchParams.set("test", cur); history.replaceState(null, "", u); showView("home"); return; }
  const cc = e.target.closest(".ccard[data-c]"); if(cc) return openClass(cc.dataset.c);
  if(e.target.closest("#libOpen")) return openLibrary();
  const la = e.target.closest("[data-libadd]"); if(la){ await addFromLibrary(OPEN_CLASS, la.dataset.libadd); renderClasses(); return; }
  if(e.target.closest("#libOther")) return openLibrary(OPEN_CLASS);
  if(e.target.closest("[data-ask]")) return;                    // the chat handles its own clicks (locked-ask.js)
  if(e.target.closest("#cPick") || (e.target.closest("#cDrop") && !e.target.closest("button"))) return $("cFileIn").click();
  if(e.target.closest("#cPaste")) return openCoursePaste(OPEN_CLASS);
  if(e.target.closest("#cFromFiles")) return openCourseFromFiles(OPEN_CLASS);
  if(e.target.closest("#cOpenAll")){ const c = courseOf(OPEN_CLASS); if(c.units.every(u=>openUnits.has(u.n))) openUnits.clear(); else c.units.forEach(u=>openUnits.add(u.n)); renderClassPage(); return; }
  const fr = e.target.closest("#cFileList .mat");
  if(fr){ const c = courseOf(OPEN_CLASS), f = c.files.find(x=>x.id===fr.dataset.f); if(!f) return;
    if(e.target.closest(".fnotes")) return openCourseFileNotes(c, f);
    if(e.target.closest(".fedit")) return openSourceEdit(OPEN_CLASS, f.id);
    if(e.target.closest(".fmute")){ f.mute = !f.mute; await saveCourses(); renderClassPage(); return; }
    if(e.target.closest(".fdel")){ const b = e.target.closest(".fdel");
      if(!b.classList.contains("sure")){ b.classList.add("sure"); b.innerHTML = "Remove?"; setTimeout(()=>{ if(b.isConnected){ b.classList.remove("sure"); b.innerHTML = I(IC.trash); } }, 3000); return; }
      if(f.lib){ L.prefs.noLib = {...(L.prefs.noLib||{}), [OPEN_CLASS]:1}; await saveL(); }      // you removed it, so don't add it back by itself
      c.files = c.files.filter(x=>x.id!==f.id); idb.del("ct:"+f.id); if(!c.files.length && !Object.keys(c.mine||{}).length) delete COURSES[OPEN_CLASS]; else await rebuildCourse(c); await saveCourses(); renderClassPage(); return; }
    return; }
  const un = e.target.closest(".unit"); if(!un) return; const n = +un.dataset.u;
  if(e.target.closest(".uhead")){ openUnits.has(n) ? openUnits.delete(n) : openUnits.add(n); renderClassPage(); return; }
  const tr = e.target.closest(".trow"); if(tr) return openTopic(OPEN_CLASS, tr.dataset.t);
  if(e.target.closest(".u-read")) return openUnitNotes(OPEN_CLASS, n);
  if(e.target.closest(".u-ai")) return openCourseAI(OPEN_CLASS, n);
  if(e.target.closest(".u-study")){ const c = courseOf(OPEN_CLASS), u = c.units.find(x=>x.n===n); studyScope(OPEN_CLASS, u.topics.map(t=>t.n)); }
});
$("classes").addEventListener("change", e=>{ if(e.target.id==="lUnit") return setOnUnit(OPEN_CLASS, +e.target.value); if(e.target.id==="cFileIn"){ const fs = [...e.target.files]; e.target.value = ""; addCourseFiles(OPEN_CLASS, fs).then(renderClasses); } });
$("classes").addEventListener("keydown", e=>{
  if(e.target.id==="newClass" && e.key==="Enter"){ const v = e.target.value.trim(); if(v) newClass(v); }
  if(e.target.id==="cDrop" && e.key==="Enter") $("cFileIn").click();
});
}
