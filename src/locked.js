// ===== Locked: a study tab that goes with Lock In =====
// Upload worksheets and notes for a test, answer a couple of questions about how you want to study, and Locked runs the
// session: flashcards, active recall, Feynman, blurting, practice tests and more. It shares storage with Lock In, so it
// knows your tests and study plans, and Lock In shows what you did here (and can tick off the day's study task).
const $ = (id)=>document.getElementById(id);
const esc = (s)=>String(s??"").replace(/[&<>"]/g,c=>({"&":"&amp;","<":"&lt;",">":"&gt;",'"':"&quot;"}[c]));
const pad = (n)=>String(n).padStart(2,"0");
const ymd = (d)=>`${d.getFullYear()}-${pad(d.getMonth()+1)}-${pad(d.getDate())}`;
const today = ()=> ymd(new Date(Date.now() - 4*36e5));          // Lock In's day runs 4 am → 4 am
const addDays = (k, n)=>{ const [y,m,d] = k.split("-").map(Number); return ymd(new Date(y, m-1, d+n)); };
const daysTo = (k)=>{ const [y,m,d] = k.split("-").map(Number), [a,b,c] = today().split("-").map(Number); return Math.round((new Date(y,m-1,d) - new Date(a,b-1,c))/864e5); };
const dayName = (k)=>{ const [y,m,d] = k.split("-").map(Number); return new Date(y,m-1,d).toLocaleDateString(undefined,{weekday:"short", month:"short", day:"numeric"}); };
const uid = ()=> Math.random().toString(36).slice(2, 10);
const shuffle = (a)=>{ a = [...a]; for(let i=a.length-1; i>0; i--){ const j = Math.floor(Math.random()*(i+1)); [a[i],a[j]] = [a[j],a[i]]; } return a; };
const P = LockedParse;
const uniq = (a)=>{ const seen = new Set(); return a.filter(x=>{ const k = String(x).toLowerCase(); if(seen.has(k)) return false; seen.add(k); return true; }); };
const hasChrome = typeof chrome!=="undefined" && chrome.storage && chrome.storage.local;
const sget = (keys)=> new Promise(res=> hasChrome ? chrome.storage.local.get(keys, res) : res(Object.fromEntries(keys.map(k=>{ try{ return [k, JSON.parse(localStorage.getItem(k))]; }catch(e){ return [k, null]; } }))));
const sset = (o)=> new Promise(res=>{ if(hasChrome) chrome.storage.local.set(o, res); else { for(const k in o) localStorage.setItem(k, JSON.stringify(o[k])); res(); } });

// photos of worksheets are kept in IndexedDB (too big for chrome.storage)
const idb = (()=>{ let db;
  const open = ()=> db ? Promise.resolve(db) : new Promise((res, rej)=>{ const r = indexedDB.open("locked", 1); r.onupgradeneeded = ()=>r.result.createObjectStore("files"); r.onsuccess = ()=>res(db = r.result); r.onerror = ()=>rej(r.error); });
  const tx = async (mode, fn)=>{ const d = await open(); return new Promise((res, rej)=>{ const t = d.transaction("files", mode), s = t.objectStore("files"), q = fn(s); t.oncomplete = ()=>res(q && q.result); t.onerror = ()=>rej(t.error); }); };
  return {get:(k)=>tx("readonly", s=>s.get(k)), put:(k,v)=>tx("readwrite", s=>s.put(v,k)), del:(k)=>tx("readwrite", s=>s.delete(k))};
})();

// ----- icons (thin lines, like Lock In) -----
const I = (d, w)=> `<svg viewBox="0 0 24 24" width="${w||16}" height="${w||16}" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round">${d}</svg>`;
const IC = {
  pdf:'<path d="M7 3.5h7l4 4v13H7z"/><path d="M14 3.5v4h4"/><path d="M9.5 13h5M9.5 16h5"/>', word:'<path d="M7 3.5h7l4 4v13H7z"/><path d="M14 3.5v4h4"/><path d="M9.5 12l1 5 1.5-3.5 1.5 3.5 1-5"/>',
  slides:'<rect x="3.5" y="5" width="17" height="11" rx="1.5"/><path d="M12 16v4M8.5 20h7"/>', text:'<path d="M5 6h14M5 10h14M5 14h9M5 18h6"/>', image:'<rect x="3.5" y="5" width="17" height="14" rx="2"/><circle cx="9" cy="10" r="1.6"/><path d="M20.5 16l-5-5L6 19"/>',
  ai:'<path d="M12 3l1.8 4.7L18.5 9.5l-4.7 1.8L12 16l-1.8-4.7L5.5 9.5l4.7-1.8z"/>', notes:'<path d="M3.5 7.5A1.5 1.5 0 0 1 5 6h4l2 2h8a1.5 1.5 0 0 1 1.5 1.5v8A1.5 1.5 0 0 1 19 19H5a1.5 1.5 0 0 1-1.5-1.5z"/>',
  edit:'<path d="M4 20h4L19 9l-4-4L4 16z"/><path d="M13.5 6.5l4 4"/>', trash:'<path d="M5 7h14M10 7V4.5h4V7M7 7l1 13h8l1-13"/>', x:'<path d="M6 6l12 12M18 6L6 18"/>',
  learn:LIC.learn, play:'<path d="M8 5.5v13l10.5-6.5z"/>', check:'<path d="M5 12.5l4.5 4.5L19 7.5"/>', clock:'<circle cx="12" cy="12" r="8.5"/><path d="M12 7.5V12l3 2"/>', move:'<path d="M5 12h14M14 7l5 5-5 5"/>',
  // techniques
  worked:'<path d="M5 4.5h14v15H5z"/><path d="M8.5 9h7M8.5 12.5h4"/><path d="M12.5 16l1.3 1.3 2.7-2.8"/>', dual:'<rect x="3.5" y="4.5" width="7" height="5" rx="1.2"/><rect x="13.5" y="14.5" width="7" height="5" rx="1.2"/><path d="M7 9.5V17h6.5M11 14.8l2.5 2.2-2.5 2.2"/>',
  examples:'<circle cx="8" cy="8" r="4"/><rect x="12.5" y="12.5" width="7.5" height="7.5" rx="1.5"/><path d="M15 6h5M4 17.5h5"/>', evidence:'<path d="M5 20V5.5A1.5 1.5 0 0 1 6.5 4H18v16l-6.5-4z"/><path d="M9 8h5M9 11h5"/>',
  flash:'<rect x="3.5" y="6.5" width="13" height="10" rx="1.8"/><path d="M7.5 6.5V5a1.5 1.5 0 0 1 1.5-1.5h10A1.5 1.5 0 0 1 20.5 5v8a1.5 1.5 0 0 1-1.5 1.5h-2.5"/>',
  recall:'<path d="M9.5 9a2.5 2.5 0 1 1 3.5 2.3c-.6.3-1 .9-1 1.6v.6"/><circle cx="12" cy="17" r=".6" fill="currentColor"/><circle cx="12" cy="12" r="9"/>',
  practice:'<path d="M5 4.5h14v15H5z"/><path d="M8.5 9l1.3 1.3L12.5 7.5M8.5 15l1.3 1.3 2.7-2.8M14.5 9h2M14.5 15h2"/>',
  test:'<path d="M6 3.5h12v17H6z"/><path d="M9 8h6M9 12h6M9 16h3"/><circle cx="17.5" cy="17.5" r="3.5" fill="var(--card)"/><path d="M17.5 15.8v1.7l1.1.7"/>',
  blurt:'<path d="M4 19.5c2-1 3-2.5 3-2.5h9.5a3.5 3.5 0 0 0 3.5-3.5v-6A3.5 3.5 0 0 0 16.5 4h-9A3.5 3.5 0 0 0 4 7.5z"/><path d="M8 9h8M8 12.5h5"/>',
  feynman:'<circle cx="9" cy="7.5" r="3"/><path d="M3.5 19.5c.5-3.5 2.6-5.5 5.5-5.5s5 2 5.5 5.5"/><path d="M15.5 5.5h5v6h-3l-2 2z"/>',
  interleave:'<path d="M4 7h5l6 10h5M4 17h5l6-10h5"/><path d="M18 5l2 2-2 2M18 15l2 2-2 2"/>',
  elab:'<path d="M12 3.5a5.5 5.5 0 0 0-3 10.1V16h6v-2.4A5.5 5.5 0 0 0 12 3.5z"/><path d="M9.5 19.5h5"/>',
  selfexp:'<path d="M4 18.5l4.5-4.5 3 3L20 8.5"/><path d="M15 8.5h5v5"/>', mistakes:'<path d="M4 12a8 8 0 1 0 2.4-5.7"/><path d="M4 4.5v4h4"/><path d="M10 10l4 4M14 10l-4 4"/>',
  outline:'<path d="M5 5h3M5 12h3M5 19h3M11 5h8M11 12h8M11 19h8"/>', essay:'<path d="M14.5 4.5l5 5L9 20H4v-5z"/><path d="M12.5 6.5l5 5"/>',
  produce:'<path d="M4 6.5h9M8.5 4.5v2M6 6.5c.5 3 2.5 5.5 5 6.5M11 6.5c-.6 3-2.8 5.6-6 7"/><path d="M12.5 20l3.5-8.5 3.5 8.5M13.8 17h4.4"/>',
  map:'<circle cx="12" cy="12" r="2.5"/><circle cx="5" cy="6" r="1.8"/><circle cx="19" cy="6" r="1.8"/><circle cx="5" cy="18" r="1.8"/><circle cx="19" cy="18" r="1.8"/><path d="M6.4 7.2l3.7 3.2M17.6 7.2l-3.7 3.2M6.4 16.8l3.7-3.2M17.6 16.8l-3.7-3.2"/>',
};

// ----- the techniques Locked can run (same names and research as Lock In's study guide) -----
// eng: which kind of session runs it · needs: "cards" (needs questions/flashcards from your stuff) or "topic" (works with just a topic name)
const TECH = {
  recall:{t:"Active recall", ev:"strong", eng:"quiz", needs:"cards", what:"Answer questions from memory, then check.", how:"Close your notes. Type or say the answer before you look. Struggling to remember is what makes it stick.", why:"Pulling something out of memory makes that memory stronger (the testing effect). Rereading feels easier but doesn't do this."},
  flash:{t:"Spaced flashcards", ev:"strong", eng:"cards", needs:"cards", what:"Flashcards in Leitner boxes: the ones you know come back less, the ones you miss come back right away.", how:"Flip, then be honest: Missed, Almost or Got it. Missed cards come back this session.", why:"Mixes the two strongest techniques, testing yourself and spacing it out, and spends your time on the cards you actually miss."},
  practice:{t:"Worksheet practice", ev:"strong", eng:"quiz", needs:"qs", what:"Do the problems from your worksheet with no notes, one at a time.", how:"Work it out, then check against the answer or your notes. Mark the ones you got stuck on.", why:"It's active recall for skills: you practice using what you know, and you find mistakes before the test does."},
  test:{t:"Practice test", ev:"strong", eng:"test", needs:"cards", what:"A timed, mixed, closed-notes test made from your stuff. You see answers at the end.", how:"Answer everything, hand it in, then go through every mistake.", why:"The single best way to prepare: recall under test pressure, and the real test feels familiar."},
  interleave:{t:"Mixed practice", ev:"good", eng:"quiz", needs:"cards", what:"Questions from different topics shuffled together (interleaving).", how:"Each question could be from any topic, so first figure out which idea it needs.", why:"Real tests are mixed. Practicing that way feels harder but you remember it much better (Rohrer et al., 2015)."},
  blurt:{t:"Blurting", ev:"strong", eng:"write", needs:"topic", what:"One topic, a blank page, everything you remember. Then Locked shows what you left out.", how:"Write fast, don't peek. When time's up, check which key ideas you missed.", why:"Active recall plus an instant gap check: the stuff you missed is exactly what to study next."},
  feynman:{t:"Feynman technique", ev:"good", eng:"write", needs:"topic", what:"Explain a topic simply, like you're teaching a 6th grader. Find where you get stuck, then explain it again.", how:"Explain it, check it against your notes, fix the gaps, then explain it again simpler.", why:"If you can't explain it simply, you don't get it yet. Explaining connects ideas instead of memorizing words."},
  elab:{t:"Ask why and how", ev:"good", eng:"write", needs:"cards", what:"For each fact, explain why it's true and how it connects to what you know.", how:"Answer in your own words, then peek at your notes to see if you were right.", why:"New facts stick when they're linked to things already in your memory (elaborative interrogation)."},
  selfexp:{t:"Explain each step", ev:"good", eng:"write", needs:"qs", what:"Solve a problem and explain each step: what you did and why.", how:"Write the steps and the reason for each. Then check the answer.", why:"You learn the reason behind each step, so you can solve problems that look different from the example."},
  mistakes:{t:"Fix your mistakes", ev:"good", eng:"quiz", needs:"miss", what:"Only the questions you've missed before in Locked.", how:"Get each one right twice and it leaves your mistake list.", why:"Mistakes show exactly where your understanding breaks. Fixing them is one of the fastest ways to raise a score."},
  map:{t:"Brain dump", ev:"good", eng:"write", needs:"topic", what:"Write everything you know about the whole test, then see which topics are thin.", how:"No notes. Go topic by topic, then check what you missed.", why:"Shows right away what you know and what you don't, so the rest of your time goes to the gaps."},
  outline:{t:"Timed outlines", ev:"good", eng:"write", needs:"topic", what:"Plan answers to essay prompts fast: thesis, main points and evidence.", how:"About 8 minutes a prompt. No notes. Then check your evidence against your notes.", why:"Planning is one of the biggest boosts in writing research (Graham & Perin, 2007), and it's the hardest part of a timed essay."},
  essay:{t:"Timed essay", ev:"strong", eng:"write", needs:"topic", what:"One full essay, timed and closed-notes, then grade it with a simple rubric.", how:"Plan for a few minutes, then write. Don't stop to look things up.", why:"Practice testing for writing: you pull evidence from memory and organize it under time pressure."},
  produce:{t:"Say it in the language", ev:"good", eng:"cards", needs:"cards", what:"Flashcards backwards: see the meaning, produce the word or phrase yourself.", how:"Say or type it before you flip. Then make a sentence with it out loud.", why:"Recognizing a word and producing it are different skills. Producing is the harder one, and tests ask for it."},
};
TECH.learn = {t:"Learn it", ev:"good", eng:"learn", needs:"topic", what:"Read one topic's notes, then check yourself on it right away.", how:"Read it slowly once. Then close it and answer a few quick questions or explain it in your own words.", why:"Studying something and then testing yourself on it right away locks it in far better than reading it twice."};
// these four used to be swapped for something else when your Lock In plan asked for them; now they run as themselves
TECH.worked = {t:"Worked examples", ev:"good", eng:"worked", needs:"topic", what:"See a solved problem one step at a time, then do one just like it alone.", how:"Guess each step before you show it. Then do the twin problem with no help.", why:"When a type of problem is new, seeing how it's done and then copying the method beats being stuck (the worked-example effect)."};
TECH.dual = {t:"Draw it", ev:"some", eng:"guided", needs:"topic", what:"Turn a topic into a diagram, timeline or flowchart, then explain the picture.", how:"Boxes and arrows, no full sentences. Then explain it without your notes.", why:"Words and pictures together give you two ways to remember it."};
TECH.examples = {t:"Real examples", ev:"some", eng:"guided", needs:"topic", what:"Find two real examples of an idea and say why each one fits.", how:"Write the idea, two different examples, and one thing that isn't an example.", why:"Examples are easier to picture than ideas, and comparing two shows you what the idea really is."};
TECH.evidence = {t:"Evidence bank", ev:"good", eng:"guided", needs:"topic", what:"Collect specific facts or quotes by theme, with what each one proves.", how:"2 or 3 per theme. Then cover them and say them back.", why:"In a timed essay you can only use evidence you remember."};
const TECH_ORDER = ["worked","recall","flash","practice","test","interleave","blurt","feynman","elab","selfexp","mistakes","map","outline","evidence","essay","dual","examples","produce"];
const EV = {strong:"Strong evidence", good:"Good evidence", some:"Some evidence"};
// same six types of class as Lock In's study plans (Settings keys there: math / science / memory / writing / language / general)
const KINDS = {math:{t:"Quantitative", ex:"math, physics, stats"}, science:{t:"Conceptual", ex:"bio, chem, earth sci"}, memory:{t:"Factual", ex:"history, gov, terms"},
  writing:{t:"Qualitative", ex:"English, essays, DBQs"}, language:{t:"Linguistic", ex:"Spanish, French…"}, general:{t:"Mixed", ex:"a bit of everything"}};
const STAGES = {new:{t:"Just learning it", s:"New to me"}, some:{t:"Sort of know it", s:"Some gaps"}, solid:{t:"Pretty solid", s:"Need practice"}, cram:{t:"Test is soon", s:"Last push"}};
// what to do for each type of class and where you're at (first technique gets a bit more time)
const RECS = {
  math:{new:["worked","practice"], some:["practice","interleave"], solid:["interleave","test"], cram:["mistakes","test"]},
  science:{new:["feynman","recall"], some:["blurt","recall"], solid:["interleave","test"], cram:["mistakes","flash"]},
  memory:{new:["elab","flash"], some:["flash","blurt"], solid:["flash","test"], cram:["flash","mistakes"]},
  writing:{new:["evidence","outline"], some:["outline","essay"], solid:["essay","outline"], cram:["outline","blurt"]},
  language:{new:["flash","produce"], some:["produce","recall"], solid:["recall","test"], cram:["flash","produce"]},
  general:{new:["feynman","recall"], some:["blurt","recall"], solid:["interleave","test"], cram:["mistakes","flash"]},
};
const RX_KIND = [["writing",/essay|\bdbq\b|\bleq\b|english|\blit\b|literature|rhetoric/i],["language",/spanish|french|german|chinese|mandarin|japanese|korean|latin\b|italian|language/i],["math",/math|calc|algebra|geometr|trig|\bstats?\b|statistic|physics|accounting|coding|program/i],["science",/bio|chem|science|anatomy|earth|environment|astro/i],["memory",/hist|\bgov|civics|psych|geograph|econ|vocab|terms/i]];

// ----- data -----
let L = {mats:[], prog:{}, log:[], prefs:{}};      // Locked's own data (chrome.storage "locked")
let TESTS = [], FILES = [], TASKS = [];
let cur = "";                                     // the test you're studying for ("" = just studying)
const params = new URLSearchParams(location.search);
async function loadAll(){
  const v = await sget(["locked","lockedTests","fileNotes","tasks","lockedCourses","lockedClasses","easyOn","easyMin"]);
  EASY_ON = v.easyOn!==false; EASY_MIN = v.easyMin || 5;
  L = {mats:[], prog:{}, log:[], prefs:{}, learn:{}, ...(v.locked||{})};
  COURSES = v.lockedCourses || {}; CLASS_LIST = v.lockedClasses || [];
  TESTS = (v.lockedTests||[]).filter(t=>t && t.uid); FILES = v.fileNotes||[]; TASKS = v.tasks||[];
}
let saving = null;
const saveL = ()=>{ clearTimeout(saving); return new Promise(res=>{ saving = setTimeout(async ()=>{ await sset({locked:L}); await writeSummary(); res(); }, 60); }); };
// a small summary Lock In reads (it never loads Locked's full data on a new tab)
async function writeSummary(){
  const out = {}, dk = today(), sc = SCOPE; SCOPE = null;
  // remember tests after they're over, so their cards can keep coming back for spaced review (finals, AP exams)
  L.past = L.past || {}; let pastNew = false;
  for(const t of TESTS){ const p = L.past[t.uid]; if(!p || p.name!==t.name || p.dk!==t.dk){ L.past[t.uid] = {uid:t.uid, name:t.name, dk:t.dk, kind:t.kind, cls:t.cls||""}; pastNew = true; } }
  const uids = [...new Set([...TESTS.map(t=>t.uid), ...L.mats.map(m=>m.test||"").filter(u=>u && L.past[u]), ""])];
  for(const t of uids){
    const logs = L.log.filter(l=>l.test===t), items = itemsFor(t, "card");
    const due = items.filter(i=>{ const p = L.prog[i.id]; return !p || p.due <= dk; }).length;
    const scored = logs.filter(l=>l.score!=null).slice(-5);
    if(!logs.length && !items.length) continue;
    // spaced review: cards you've already seen that are due now, and how many come due on each later day
    let rev = 0; const revAt = {};
    for(const i of items){ const p = L.prog[i.id]; if(!p || !p.due) continue; if(p.due <= dk) rev++; else revAt[p.due] = (revAt[p.due]||0) + 1; }
    const info = test(t) || {};
    out[t||"_"] = {n:logs.length, min:Math.round(logs.reduce((a,l)=>a+(l.min||0),0)), last:logs.length ? logs[logs.length-1].dk : "", lastTech:logs.length ? TECH[logs[logs.length-1].tech]?.t : "",
      score:scored.length ? Math.round(scored.reduce((a,l)=>a+l.score,0)/scored.length*100) : null, cards:items.length, due,
      rev, revAt, revDk:dk, name:info.name || "", cls:info.cls || "", past:!!info.past};
  }
  SCOPE = sc;
  if(pastNew) await sset({locked:L});
  await sset({lockedLog:out});
}
const test = (u)=>{ u = u ?? cur; const t = TESTS.find(t=>t.uid===u); if(t) return t;
  const p = u && (L.past||{})[u]; return p ? {...p, days:daysTo(p.dk), plan:[], past:true} : null; };   // a test that's over (its cards still come back for review)
const matsFor = (t)=> L.mats.filter(m=>(m.test||"")===(t??cur));
// every study item for a test. type: "card" = has an answer (cards + fill-ins), "qs" = worksheet questions, "all"
function itemsFor(t, type){
  if(SCOPE) return courseItems(null, type);                // studying from a class page
  const out = [];
  for(const m of matsFor(t)) for(const it of m.items||[]){
    const x = {...it, mat:m.id, topicName:(m.topics[it.topic]||{}).t || m.title};
    if(type==="card" && !(x.a && (x.type==="card" || x.type==="cloze"))) continue;
    if(type==="qs" && x.type!=="q" && !(x.type==="card" && /\?$/.test(x.q) && x.q.split(" ").length>4)) continue;
    out.push(x);
  }
  return out.concat(courseItems(t ?? cur, type));         // + the units of this test from the class's curriculum (locked-classes.js)
}
const topicsFor = (t)=> SCOPE ? courseTopics() : matsFor(t).flatMap(m=>(m.topics||[]).map((tp,i)=>({...tp, key:m.id+":"+i, mat:m.id}))).concat(courseTopics(t ?? cur));
const kindOf = ()=> (L.prefs.kind||{})[cur||"_"] || (test()||{}).kind || (()=>{ const n = (test()||{}).name||""; for(const [k,rx] of RX_KIND) if(rx.test(n)) return k; return "general"; })();

// ----- toast -----
let toastT;
function toast(msg, ms){ const t = $("toast"); t.innerHTML = msg; t.hidden = false; requestAnimationFrame(()=>t.classList.add("on")); clearTimeout(toastT); toastT = setTimeout(()=>{ t.classList.remove("on"); setTimeout(()=>t.hidden = true, 250); }, ms || 3200); }

// ===== the home screen =====
function renderTests(){
  const chips = TESTS.filter(t=>t.days>=0).sort((a,b)=>a.dk<b.dk?-1:1).map(t=>`<button class="tchip ${t.uid===cur && VIEW==="home"?"on":""}" data-t="${esc(t.uid)}"><b>${esc(t.name)}</b><span>${t.days===0?"today":t.days===1?"tomorrow":dayName(t.dk).split(",")[0]+" · "+t.days+"d"}</span></button>`).join("");
  // tests that are over but still have cards due for spaced review
  const dk = today(), live = new Set(TESTS.filter(t=>t.days>=0).map(t=>t.uid));
  const old = Object.values(L.past||{}).filter(p=>!live.has(p.uid) && (p.uid===cur || itemsFor(p.uid, "card").some(i=>{ const g = L.prog[i.id]; return g && g.due && g.due <= dk; })))
    .map(p=>{ const n = itemsFor(p.uid, "card").filter(i=>{ const g = L.prog[i.id]; return g && g.due && g.due <= dk; }).length;
      return `<button class="tchip rv ${p.uid===cur && VIEW==="home"?"on":""}" data-t="${esc(p.uid)}" title="This test is over. Reviewing its cards now and then keeps it fresh for the final"><b>${esc(p.name)}</b><span>${n ? `review · ${n} card${n>1?"s":""} due` : "review · nothing due"}</span></button>`; }).join("");
  $("tests").innerHTML = chips + old + `<button class="tchip ${cur==="" && VIEW==="home"?"on":""}" data-t=""><b>Just studying</b><span>no test</span></button>`;
}
function renderHero(){
  const t = test(), dk = today(), logs = L.log.filter(l=>l.test===cur), cards = itemsFor(cur, "card");
  const due = cards.filter(i=>{ const p = L.prog[i.id]; return !p || p.due <= dk; }).length, learned = cards.filter(i=>(L.prog[i.id]||{}).box>=3).length;
  const step = t && (t.plan||[]).find(p=>p.date===dk && !p.done);
  const scored = logs.filter(l=>l.score!=null).slice(-5), avg = scored.length ? Math.round(scored.reduce((a,l)=>a+l.score,0)/scored.length*100) : null;
  const when = t ? (t.days<0 ? "Test is over · spaced review keeps it fresh for the final" : t.days===0 ? "Today" : t.days===1 ? "Tomorrow" : `${dayName(t.dk)} · in ${t.days} days`) : "";
  $("heroCard").innerHTML = `
    <div class="hero-main"><div class="kick">${t ? (t.days<0 ? "Reviewing" : "Studying for") : "Locked"}</div><h1>${t ? esc(t.name) : "Study anything"}</h1>
      <div class="muted">${t ? `${when} · ${KINDS[kindOf()].t}${t.topics ? " · "+esc(t.topics) : ""}` : (Object.keys(COURSES).some(k=>(COURSES[k].units||[]).length) ? "Keep learning your classes below, or upload notes or a worksheet and pick how you want to study." : "Upload your notes or a worksheet and pick how you want to study.") + " Pick a test up top to link it to Lock In."}</div>
      ${step ? `<div class="today-step"><span>${I(IC[TECH[normTech(step.tech)]?.eng ? normTech(step.tech) : "recall"] || IC.recall, 18)}</span><div class="grow"><b>Today in your Lock In plan</b><div class="small muted">${esc(TECH[normTech(step.tech)] ? TECH[normTech(step.tech)].t : step.text)} · ${step.len||30} min</div></div>${EASY_ON ? `<button class="ghost" data-plan="${esc(step.id)}" data-easy="1" title="Only ${EASY_MIN} minutes. After that you can stop or keep going">Just ${EASY_MIN} min</button>` : ""}<button class="primary" data-plan="${esc(step.id)}">${I(IC.play,14)} Start it</button></div>`
        : !EASY_ON ? "" : (()=>{ const p = easyPick(); return `<div class="today-step"><span>${I(IC[p.tech]||IC.recall, 18)}</span><div class="grow"><b>Can't get started?</b><div class="small muted">${esc(p.label)}. Only ${EASY_MIN} minutes, then stop or keep going.</div></div><button class="primary" id="easyGo">${I(IC.play,14)} Just ${EASY_MIN} min</button></div>`; })()}
    </div>
    <div class="stats">
      <div><b>${cards.length}</b><span>cards</span></div><div><b>${due}</b><span>due today</span></div><div><b>${learned}</b><span>learned</span></div>
      <div><b>${logs.length}</b><span>sessions</span></div><div><b>${avg==null ? "–" : avg+"%"}</b><span>recent score</span></div>
    </div>`;
}
// "Just 5 min": Locked picks what to do, so there's nothing to decide. For a test: the first technique it'd recommend.
// Just studying: the class you've gone the longest without.
let EASY_MIN = 5, EASY_ON = true;                 // Lock In's Settings → Focus → Easy start
function easyPick(){
  if(!test()){
    const last = n=> Math.max(0, ...L.log.filter(l=>l.test==="class:"+n).map(l=>l.at||0));
    const cls = allClasses().filter(n=>((courseOf(n)||{}).units||[]).length).sort((a,b)=>last(a)-last(b)).find(n=>learnSteps(n, EASY_MIN).length);
    if(cls) return {cls, tech:learnSteps(cls, EASY_MIN)[0].tech, label:`${cls}: ${TECH[learnSteps(cls, EASY_MIN)[0].tech].t.toLowerCase()}`};
  }
  const tech = recPlan(kindOf(), stageGuess(), EASY_MIN)[0].tech; return {tech, label:TECH[tech].t};
}
function easyGo(){
  const p = easyPick(); if(!p.cls) return startSession([{tech:p.tech, min:EASY_MIN}], {easy:true});
  const s = learnSteps(p.cls, EASY_MIN)[0]; SCOPE = {cls:p.cls, topics:s.scope}; startSession([{...s, min:EASY_MIN}], {easy:true});
}
// Lock In's plan uses a few techniques Locked runs a little differently
function normTech(k){ return ({teach:"feynman", cornell:"recall", rubric:"essay", review:"flash", custom:"recall"})[k] || k; }
function matLine(m){
  const its = m.items||[], cards = its.filter(i=>i.a && (i.type==="card"||i.type==="cloze")).length, qs = its.filter(i=>i.type==="q").length, tps = (m.topics||[]).length;
  const bits = [cards && `${cards} card${cards>1?"s":""}`, qs && `${qs} question${qs>1?"s":""}`, tps && `${tps} topic${tps>1?"s":""}`].filter(Boolean);
  return bits.join(" · ") || (m.kind==="image" ? "Photo · type what's on it to make it quizzable" : "Nothing found to quiz yet: open it to add cards");
}
function renderMats(){
  const ms = matsFor();
  $("matCount").textContent = ms.length ? `${ms.length} thing${ms.length>1?"s":""}` : "";
  $("mats").innerHTML = ms.map(m=>`<div class="mat" data-m="${m.id}"><span class="mat-ic">${I(IC[m.kind]||IC.text, 18)}</span>
      <div class="grow"><b>${esc(m.title)}</b><div class="small muted">${matLine(m)}</div></div>
      ${m.kind!=="image" || m.text ? `<button class="ghost mini mat-notes" title="Study notes made from it">${I(IC2.book,14)} Notes</button>` : ""}
      <button class="icon mat-open" title="See and edit the cards">${I(IC.edit)}</button>
      ${TESTS.length ? `<button class="icon mat-move" title="Use it for another test">${I(IC.move)}</button>` : ""}
      <button class="icon mat-del" title="Remove">${I(IC.trash)}</button></div>`).join("")
    || `<div class="empty small muted">Nothing here yet. Add a worksheet, your notes, slides, a study guide or a Quizlet export, and Locked turns it into study notes, flashcards and questions.</div>`;
  $("allNotes").hidden = ms.filter(m=>m.kind!=="image" || m.text).length < 2;
}
let ask = {stage:null, min:null};
function stageGuess(){ const t = test(); if(!t) return "some"; if(t.days<0) return "solid"; if(t.days<=1) return "cram"; const logs = L.log.filter(l=>l.test===cur).length; return logs ? (t.days<=3 ? "solid" : "some") : "new"; }
function renderAsk(){
  const kind = kindOf(), stage = ask.stage || stageGuess(), t = test(), step = t && (t.plan||[]).find(p=>p.date===today() && !p.done), min = ask.min || (step && step.len) || 30;
  const plan = recPlan(kind, stage, min);
  $("ask").innerHTML = `
    <div class="q"><div class="ql">What type of class is it?</div><div class="opts">${Object.entries(KINDS).map(([k,v])=>`<button class="opt ${k===kind?"on":""}" data-kind="${k}"><b>${v.t}</b><small>${v.ex}</small></button>`).join("")}</div></div>
    <div class="q"><div class="ql">Where are you at with it?</div><div class="opts">${Object.entries(STAGES).map(([k,v])=>`<button class="opt ${k===stage?"on":""}" data-stage="${k}"><b>${v.t}</b><small>${v.s}</small></button>`).join("")}</div></div>
    <div class="q"><div class="ql">How much time do you have?</div><div class="opts mins">${[10,20,30,45,60].map(n=>`<button class="opt ${n===min?"on":""}" data-min="${n}"><b>${n} min</b></button>`).join("")}</div></div>
    <div class="plan"><div class="ql">Your session</div>
      ${plan.map((p,i)=>`<div class="pstep"><span class="pn">${i+1}</span><span class="pic">${I(IC[p.tech],18)}</span><div class="grow"><b>${TECH[p.tech].t}</b> <span class="muted small">· ${p.min} min</span><div class="small muted">${esc(p.note || firstStep(p.tech))}</div></div></div>`).join("")}
      <div class="plan-foot"><span class="small muted">${esc(planWhy(topicKind(kind), stage))}</span><button class="primary" id="startPlan">${I(IC.play,14)} Start</button></div>
    </div>`;
}
// "Start by…": the first thing you'd actually do, for this class
function firstStep(k){ const x = howFor(k); return x ? x.steps[0] : TECH[k].what; }
function planWhy(kind, stage){
  return ({new:"New stuff: first understand it, then pull it back out of memory.", some:"You know some of it: find the gaps fast, then drill them.", solid:"You know it: practice like the real test, mixed and timed.", cram:"Close to the test: fix what you've missed and do quick reviews. Then sleep."})[stage]
    + ({math:" Quantitative classes reward doing problems, not reading.", science:" Conceptual classes need you to explain how things connect.", memory:" Factual classes: lots of short, spaced flashcard reviews.", writing:" Qualitative classes: practice writing, not rereading.", language:" Languages: say and write it yourself, not just recognize it.", general:""})[kind];
}
// the type of class to go by for this topic: a chem test on stoichiometry is a problems test
function topicKind(kind){ const x = Apply.get(howCtx("recall")); return x && x.sure ? ({calc:"math", facts:"memory", essay:"writing", gram:"language"})[x.mode] || kind : kind; }
// pick techniques that work with what you've added (no cards yet → techniques that only need a topic)
function canRun(k){
  const n = TECH[k].needs;
  if(n==="cards") return itemsFor(cur,"card").length >= 2;
  if(n==="qs") return itemsFor(cur,"qs").length + itemsFor(cur,"card").length >= 1;
  if(n==="miss") return itemsFor(cur,"all").some(i=>(L.prog[i.id]||{}).miss);
  return true;
}
function recPlan(kind, stage, min){
  const hw = Apply.get(howCtx("recall")), rk = topicKind(kind);
  let seq = [...(RECS[rk]||RECS.general)[stage]];
  seq = seq.map(k=>{ if(canRun(k)) return k;
    if(k==="mistakes") return canRun("recall") ? "recall" : "blurt";
    if((k==="practice" || k==="selfexp" || (hw && hw.mode==="calc" && TECH[k].needs==="cards")) && !canRun("recall") && Apply.worked(howCtx("worked")).length) return "worked";
    if(k==="practice" || k==="selfexp") return canRun("recall") ? "recall" : "feynman";
    return TECH[k].needs==="cards" ? (kind==="writing" ? "outline" : seq.includes("feynman") || (howFor("feynman")||{}).better ? "blurt" : "feynman") : k; });
  seq = seq.filter((k,i)=>seq.indexOf(k)===i);
  if(seq.length===1 && seq[0]==="worked" && min > 15) seq.push("map");      // nothing uploaded yet: then list every type of problem and see which ones you can start
  if(min<=15 || seq.length===1) return [{tech:seq[0], min}];
  const a = Math.round(min*.55/5)*5 || 5;
  return [{tech:seq[0], min:a}, {tech:seq[1], min:min-a}];
}
let ALL_TECHS = false;                                     // the grid starts with the ones that fit your class
function renderTechs(){
  const kind = kindOf(), recd = new Set(Object.values(RECS[topicKind(kind)]||RECS.general).flat());
  const rows = TECH_ORDER.map(k=>({k, x:howFor(k), ok:canRun(k)})), fits = rows.filter(r=>recd.has(r.k) && !(r.x && r.x.better)), rest = rows.filter(r=>!fits.includes(r));
  fits.sort((a,b)=>b.ok-a.ok);                              // ones you can do right now first
  const cardOf = ({k, x, ok}, fit)=>{ const T = TECH[k];
    return `<button class="tech ${ok?"":"off"}" data-tech="${k}" title="${ok ? "" : T.needs==="miss" ? "No mistakes yet. Nice." : "Add notes or a worksheet first"}">
      <span class="tic">${I(IC[k],20)}</span><b>${T.t}</b>${fit ? `<i class="fit">good for ${KINDS[topicKind(kind)].t.toLowerCase()}</i>` : ""}
      <span class="small muted">${esc(T.what)}</span><span class="ev ev-${T.ev}">${EV[T.ev]}</span>
      <span class="tmore" hidden>${x ? `<span><em>How${x.subj==="general" ? "" : " in " + esc(x.subjT)}</em>${x.steps.map((s,i)=>`<span class="tst">${i+1}. ${esc(s)}</span>`).join("")}</span>` : `<span><em>How</em>${esc(T.how)}</span>`}<span><em>Why it works</em>${esc(T.why)}</span></span></button>`; };
  $("techs").innerHTML = fits.map(r=>cardOf(r, true)).join("") + (ALL_TECHS ? rest.map(r=>cardOf(r)).join("") : "")
    + `<button type="button" class="tech-all" id="techAll">${ALL_TECHS ? "Show fewer" : `Show ${rest.length} more`}</button>`;
}
function renderHist(){
  const logs = L.log.filter(l=>l.test===cur).slice(-12).reverse();
  $("histCard").hidden = !logs.length;
  $("histSum").textContent = logs.length ? `${Math.round(L.log.filter(l=>l.test===cur).reduce((a,l)=>a+(l.min||0),0))} min total` : "";
  $("hist").innerHTML = logs.map(l=>`<div class="hrow"><span class="pic">${I(IC[l.tech]||IC.recall,16)}</span><b>${esc(TECH[l.tech]?.t||l.tech)}</b><span class="muted small grow">${l.dk===today() ? "Today" : dayName(l.dk)} · ${Math.max(1,Math.round(l.min||0))} min${l.n ? ` · ${l.n} ${l.tech==="blurt"||l.tech==="map"||l.tech==="feynman" ? "key ideas" : "questions"}` : ""}</span>${l.score!=null ? `<span class="score ${l.score>=.8?"good":l.score>=.5?"mid":"low"}">${Math.round(l.score*100)}%</span>` : ""}</div>`).join("");
}
function renderHome(){ if(VIEW==="classes") return renderClasses(); renderTests(); renderHero(); renderClassQs(); renderMisses(); renderNeed(); renderLearnHome(); renderMats(); renderAsk(); renderTechs(); renderHist();
  document.title = test() ? `Locked · ${test().name}` : "Locked"; }

// ----- adding stuff -----
async function addMat(title, text, kind, img){
  const parsed = P.parse(text);
  const m = {id:uid(), test:cur, title:title.slice(0,90), kind, text:String(text).slice(0, 60000), topics:parsed.topics, items:parsed.items.map(it=>({...it, id:uid()})), at:Date.now()};
  if(img){ await idb.put(m.id, img); m.img = true; }
  L.mats.push(m); await saveL(); renderHome();
  const c = m.items.filter(i=>i.a).length, q = m.items.filter(i=>i.type==="q").length;
  const nn = kind==="image" ? 0 : LockedNotes.make(m.text, {topics:m.topics, items:m.items}).length, rd = nn ? ` <button class="link" data-notes="${m.id}">Read the notes</button>` : "";
  toast(kind==="image" ? `Added <b>${esc(m.title)}</b>. Open it to type what's on it.` : `Made notes from <b>${esc(m.title)}</b>${nn > 1 ? ` (${nn} topics)` : ""}${c+q ? ` · ${c} cards, ${q} questions` : ""}.${rd}`, nn ? 7000 : 3200);
  return m;
}
async function addFiles(files){
  for(const f of files){
    toast(`Reading ${esc(f.name)}…`);
    try{
      const r = await P.readFile(f), title = f.name.replace(/\.[^.]+$/,"");
      if(r.kind!=="image" && r.text.replace(/\s/g,"").length < 20){ toast(`Couldn't find text in <b>${esc(f.name)}</b>. If it's a scan, paste the text or use the AI button.`); continue; }
      await addMat(title, r.text, r.kind, r.img);
    }catch(e){ console.warn(e); toast(`Couldn't read <b>${esc(f.name)}</b>. Try saving it as PDF or pasting the text.`); }
  }
}

// ----- sheets (glass pop-ups) -----
function sheet(html, cls){
  closeSheet();
  const ov = document.createElement("div"); ov.className = "ov"; ov.id = "ov";
  ov.innerHTML = `<div class="sheet ${cls||""}" role="dialog">${html}</div>`;
  document.body.appendChild(ov); requestAnimationFrame(()=>ov.classList.add("open"));
  ov.addEventListener("mousedown", e=>{ if(e.target===ov) closeSheet(); });
  ov.addEventListener("click", e=>{ if(e.target.closest(".sx")) closeSheet(); });
  return ov.querySelector(".sheet");
}
function closeSheet(){ const o = $("ov"); if(o){ o.id = ""; o.classList.remove("open"); setTimeout(()=>o.remove(), 180); } }
const sheetHead = (kick, title)=> `<div class="sh-h"><div><div class="kick">${kick}</div><div class="sh-t">${title}</div></div><button class="icon sx" title="Close">${I(IC.x)}</button></div>`;

function openPaste(){
  const s = sheet(`${sheetHead("Add notes", "Paste your notes or a study guide")}
    <input class="in" id="pTitle" placeholder="Name (e.g. Unit 5 notes)">
    <textarea class="in" id="pText" rows="12" placeholder="Paste anything. Locked looks for:\n• term - definition (or term: definition)\n• Q: question / A: answer\n• numbered worksheet questions\n• headings, to split it into topics"></textarea>
    <div class="sh-f"><span class="grow small muted">Quizlet: Export → copy, and paste it here.</span><button class="ghost sx">Cancel</button><button class="primary" id="pAdd">Add it</button></div>`);
  s.querySelector("#pText").focus();
  s.querySelector("#pAdd").onclick = async ()=>{ const tx = s.querySelector("#pText").value; if(tx.trim().length < 5) return;
    await addMat(s.querySelector("#pTitle").value.trim() || tx.trim().split("\n")[0].slice(0,40), tx, "text"); closeSheet(); };
}
function openFromFiles(){
  const fs = [...FILES].sort((a,b)=>(b.at||0)-(a.at||0));
  const s = sheet(`${sheetHead("From Lock In", "Use one of your study files")}
    ${fs.length ? `<div class="pick">${fs.map(f=>`<button class="prow" data-f="${esc(f.id)}"><span class="mat-ic">${I(IC.notes,16)}</span><div class="grow"><b>${esc(f.title||f.name)}</b><div class="small muted">${esc(f.folder||"")}${f.name ? " · "+esc(f.name) : ""}</div></div></button>`).join("")}</div>`
      : `<div class="empty small muted">No study files yet. In Lock In, Settings → Study files lets you sync a folder or drop files in.</div>`}`);
  s.addEventListener("click", async e=>{ const b = e.target.closest(".prow"); if(!b) return; const f = FILES.find(x=>x.id===b.dataset.f); if(!f) return; await addMat(f.title||f.name, f.text||"", "notes"); closeSheet(); });
}
// No API keys: Locked writes the prompt, you paste it into any AI chat, and paste the answer back
function openAI(){
  const ms = matsFor(), t = test(), kind = KINDS[kindOf()].t;
  const src = ms.filter(m=>m.text).map(m=>`### ${m.title}\n${m.text}`).join("\n\n").slice(0, 14000);
  const prompt = `I'm a high school student studying for ${t ? `"${t.name}"` : "a test"} (a ${kind.toLowerCase()} class). Make study questions from my material below.

Rules:
- 20 to 30 questions covering every topic. Mix: definitions, "why/how" questions, ${kindOf()==="math" ? "worked problems with the final answer," : kindOf()==="writing" ? "essay prompts with a one-line thesis as the answer," : kindOf()==="language" ? "translate-this-phrase questions," : "apply-it questions,"} and a few harder ones like the real test would ask.
- Keep answers short (one or two sentences).
- Use ONLY this exact format, with a blank line between questions, and nothing else:
Q: question
A: answer

My material:
${src || "(paste your notes here)"}`;
  const s = sheet(`${sheetHead("Make questions with AI", "Use any AI chat, no account setup")}
    <ol class="steps"><li><b>Copy the prompt.</b> It has your notes in it${ms.length ? "" : " (add some first, or paste them in the AI chat)"}.</li><li><b>Paste it into</b> ChatGPT, Claude or Gemini.</li><li><b>Paste the answer back here.</b> Locked turns it into cards.</li></ol>
    <div class="row"><button class="primary" id="aiCopy">Copy the prompt</button><a class="ghost btn" href="https://claude.ai/new" target="_blank">Claude</a><a class="ghost btn" href="https://chatgpt.com/" target="_blank">ChatGPT</a><a class="ghost btn" href="https://gemini.google.com/app" target="_blank">Gemini</a></div>
    <textarea class="in" id="aiBack" rows="9" placeholder="Q: …\nA: …"></textarea>
    <div class="sh-f"><span class="grow small muted" id="aiMsg"></span><button class="ghost sx">Cancel</button><button class="primary" id="aiAdd">Add these</button></div>`);
  s.querySelector("#aiCopy").onclick = async ()=>{ try{ await navigator.clipboard.writeText(prompt); s.querySelector("#aiMsg").textContent = "Copied. Paste it into the AI chat."; }catch(e){ s.querySelector("#aiBack").value = prompt; s.querySelector("#aiMsg").textContent = "Couldn't copy, so it's in the box: copy it from there."; } };
  s.querySelector("#aiAdd").onclick = async ()=>{ const tx = s.querySelector("#aiBack").value; if(!/Q\s*:/i.test(tx)) return s.querySelector("#aiMsg").textContent = "Paste the Q: / A: list the AI gave you.";
    await addMat("AI questions" + (t ? " · " + t.name : ""), tx, "ai"); closeSheet(); };
}
// see and edit what Locked found in something you added
async function openMat(id){
  const m = L.mats.find(x=>x.id===id); if(!m) return;
  const img = m.img ? await idb.get(m.id) : null;
  const draw = ()=>{
    const its = m.items||[];
    s.querySelector(".mat-items").innerHTML = its.length ? its.map((it,i)=>`<div class="mi" data-i="${i}"><span class="mtype">${it.type==="cloze" ? "Fill in" : it.a ? "Card" : "Question"}</span>
        <input class="in mi-q" value="${esc(it.q)}"><input class="in mi-a" value="${esc(it.a||"")}" placeholder="${it.type==="q" ? "Answer (optional)" : "Answer"}"><button class="icon mi-x" title="Remove">${I(IC.x,14)}</button></div>`).join("")
      : `<div class="empty small muted">No cards or questions found. Add some below, or paste notes with "term - definition" lines.</div>`;
  };
  const s = sheet(`${sheetHead(esc(matLine(m)), esc(m.title))}
    ${img ? `<img class="mat-img" src="${img}" alt="">` : ""}
    ${m.kind==="image" ? `<label class="small muted">What's on it (type the questions or notes to quiz yourself on them)</label><textarea class="in" id="imgText" rows="5">${esc(m.text||"")}</textarea>` : ""}
    <div class="mat-items"></div>
    <button class="ghost mini" id="miAdd">+ Add a card</button>
    ${m.topics && m.topics.length ? `<details class="topics"><summary>Topics Locked found (${m.topics.length})</summary>${m.topics.map(t=>`<div class="tp"><b>${esc(t.t)}</b><div class="small muted">${esc((t.terms||[]).slice(0,10).join(" · "))}</div></div>`).join("")}</details>` : ""}
    <div class="sh-f"><span class="grow"></span><button class="ghost sx">Cancel</button><button class="primary" id="miSave">Save</button></div>`, "wide");
  draw();
  s.addEventListener("click", e=>{
    const x = e.target.closest(".mi-x"); if(x){ readBack(); m.items.splice(+x.closest(".mi").dataset.i, 1); draw(); }
    if(e.target.closest("#miAdd")){ readBack(); m.items.push({id:uid(), type:"card", q:"", a:"", topic:0}); draw(); const q = s.querySelectorAll(".mi-q"); q[q.length-1].focus(); }
  });
  const readBack = ()=> s.querySelectorAll(".mi").forEach(r=>{ const it = m.items[+r.dataset.i]; it.q = r.querySelector(".mi-q").value.trim(); it.a = r.querySelector(".mi-a").value.trim(); if(it.type==="q" && it.a) it.type = "card"; });
  s.querySelector("#miSave").onclick = async ()=>{
    readBack(); m.items = m.items.filter(i=>i.q);
    const it = s.querySelector("#imgText");
    if(it && it.value.trim() !== (m.text||"").trim()){ const p = P.parse(it.value); m.text = it.value; m.topics = p.topics; m.items = [...m.items.filter(i=>i.mine), ...p.items.map(x=>({...x, id:uid()}))]; }
    await saveL(); closeSheet(); renderHome();
  };
}
function openMove(id){
  const m = L.mats.find(x=>x.id===id); if(!m) return;
  const s = sheet(`${sheetHead("Move", esc(m.title))}<div class="pick">${[...TESTS.map(t=>[t.uid, t.name, dayName(t.dk)]), ["", "Just studying", "no test"]].map(([u,n,d])=>`<button class="prow ${u===(m.test||"")?"on":""}" data-u="${esc(u)}"><div class="grow"><b>${esc(n)}</b><div class="small muted">${esc(d)}</div></div></button>`).join("")}</div>`);
  s.addEventListener("click", async e=>{ const b = e.target.closest(".prow"); if(!b) return; m.test = b.dataset.u; await saveL(); closeSheet(); renderHome(); toast(`Moved to ${esc(b.querySelector("b").textContent)}`); });
}

// ===== running a session =====
// R = the session that's running: steps (techniques + minutes), which step, timer, results
let R = null;
function startSession(steps, opts){
  steps = steps.map(s=>({...s}));
  R = {steps, i:0, results:[], how:{}, task:(opts||{}).task || null, easy:!!(opts||{}).easy, t0:Date.now()};
  $("home").hidden = true; $("classes").hidden = true; $("run").hidden = false; window.scrollTo(0,0);
  runStep();
}
function runStep(){
  const st = R.steps[R.i], T = TECH[st.tech];
  R.step = {tech:st.tech, min:st.min, start:Date.now(), n:0, right:0, missed:[]}; R.key = null;
  $("run").innerHTML = `<div class="runbar"><span class="pic">${I(IC[st.tech],18)}</span><div class="grow"><b>${T.t}</b>${R.steps.length>1 ? `<span class="muted small"> · step ${R.i+1} of ${R.steps.length}</span>` : ""}<div class="small muted">${esc(T.what)}</div></div>
      <span class="timer" id="timer" title="Time left">${I(IC.clock,15)}<span></span></span><button class="ghost mini" id="stepDone">${R.i < R.steps.length-1 ? "Next step" : "Finish"}</button><button class="icon" id="runX" title="Stop">${I(IC.x)}</button></div>
    <section class="how" id="how" hidden></section>
    <div class="stage" id="stage"></div>`;
  tick(); clearInterval(R.iv); R.iv = setInterval(tick, 1000);
  stepScope(st);                                   // a class session's step can cover its own topics (locked-learn.js)
  R.topicNow = ""; renderHow("", true);            // how to do this technique in this class (locked-apply.js)
  ({cards:runCards, quiz:runQuiz, test:runTest, write:runWrite, learn:runLearn, worked:runWorked, guided:runGuided})[T.eng](st);
  if($("wTopic")) renderHow(curTopic());
}
function tick(){
  if(!R || !R.step) return;
  const left = R.step.min*60 - (Date.now()-R.step.start)/1000, el = $("timer"); if(!el) return;
  const a = Math.abs(Math.round(left));
  el.querySelector("span").textContent = `${left<0?"+":""}${Math.floor(a/60)}:${pad(a%60)}`;
  el.classList.toggle("over", left < 0);
  if(left < 0 && !R.step.warned){ R.step.warned = true; toast(R.easy ? `That's your ${R.step.min} minutes. Keep going or hit Finish, both count.` : "Time's up for this part. Finish the one you're on, then move on."); }
}
function endStep(extra){
  if(!R) return;
  const s = R.step; Object.assign(s, extra||{});
  s.min = (Date.now()-s.start)/60000;
  if(s.score==null && s.n) s.score = s.right/s.n;
  R.results.push(s);
  L.log.push({id:uid(), test:SCOPE ? "class:"+SCOPE.cls : cur, tech:s.tech, at:Date.now(), dk:today(), min:Math.round(s.min*10)/10, n:s.n, score:s.score==null ? null : Math.round(s.score*100)/100});
  if(L.log.length > 400) L.log = L.log.slice(-400);
  learnStepDone(R.steps[R.i], s);
  saveL();
  R.i++;
  if(R.i < R.steps.length && !(extra||{}).stop) runStep(); else showSummary();
}
function exitRun(){ if(R) clearInterval(R.iv); R = null; SCOPE = null; $("run").hidden = true; $("run").innerHTML = ""; $("home").hidden = VIEW!=="home"; $("classes").hidden = VIEW!=="classes"; loadAll().then(renderHome); }
function topicText(it){ if(it.mat==="course") return courseTopicText(it); const m = L.mats.find(x=>x.id===it.mat), tp = m && m.topics[it.topic]; return tp ? tp.text : ""; }
// the sentence in your notes that best matches a question (for questions with no answer key)
function bestLine(it){
  const txt = topicText(it); if(!txt) return "";
  const k = P.keyWords(it.q); let best = "", sc = 0;
  for(const s of txt.split(/\n|(?<=[.!?])\s+/)){ const w = new Set(P.keyWords(s)); const n = k.filter(x=>w.has(x)).length; if(n > sc && s.trim()!==it.q.trim()){ sc = n; best = s; } }
  return sc ? best.trim() : "";
}
function setProg(it, result){                       // result: 0 missed · 1 almost · 2 got it
  const p = L.prog[it.id] || {box:0, due:today(), right:0, wrong:0}, dk = today(), t = test();
  const gaps = [0, 1, 2, 4, 7, 14];
  if(result===2){ p.box = Math.min(5, (p.box||0)+1); p.right++; if(p.miss){ p.fix = (p.fix||0)+1; if(p.fix>=2){ p.miss = false; p.fix = 0; } } }
  else if(result===1){ p.box = Math.max(1, p.box||1); }
  else { p.box = 1; p.wrong++; p.miss = true; p.fix = 0; }
  let due = addDays(dk, result===0 ? 0 : result===1 ? 1 : gaps[p.box]);
  if(t && t.dk && due >= t.dk && result===2 && daysTo(t.dk) > 1) due = addDays(t.dk, -1);      // everything comes back once before the test
  p.due = due; p.last = dk; L.prog[it.id] = p;
}

// --- flashcards (and "say it in the language": the same cards backwards) ---
function runCards(st){
  const back = st.tech==="produce", dk = today();
  let pool = itemsFor(cur, "card").filter(i=>!back || i.type==="card");
  const dueOf = (i)=> (L.prog[i.id]||{}).due || "";
  let q = pool.filter(i=>!L.prog[i.id] || dueOf(i) <= dk).sort((a,b)=>((L.prog[a.id]||{}).box||0)-((L.prog[b.id]||{}).box||0));
  const stage = $("stage");
  if(!q.length){ stage.innerHTML = `<div class="center"><h2>Nothing due right now</h2><p class="muted">Every card is scheduled for later. You can still go through all of them.</p><button class="primary" id="allCards">Study all ${pool.length}</button></div>`;
    $("allCards").onclick = ()=>{ q = shuffle(pool); next(); }; return; }
  q = [...shuffle(q.filter(i=>L.prog[i.id])), ...shuffle(q.filter(i=>!L.prog[i.id])).slice(0, 25)];
  const total = q.length, gotFirst = new Set(), missedSet = new Set();
  let it = null;
  function next(){
    it = q.shift();
    if(!it) return endStep({n:total, right:total - missedSet.size});
    const front = back ? it.a : it.q, ans = back ? it.q : it.a;
    stage.innerHTML = `<div class="prog"><i style="width:${Math.round((total - q.length - 1)/total*100)}%"></i></div><div class="small muted center-t">${total - q.length} of ${total} · ${esc(it.topicName)}</div>
      <div class="flash" id="card" tabindex="0"><div class="f-front">${esc(front)}</div><div class="f-back" hidden>${esc(ans)}</div><div class="f-hint small muted">${back ? "Say it in the language first, then" : "Say the answer first, then"} click or press space to flip</div></div>
      <div class="grades" hidden><button class="g g0" data-g="0"><b>Missed</b><small>1</small></button><button class="g g1" data-g="1"><b>Almost</b><small>2</small></button><button class="g g2" data-g="2"><b>Got it</b><small>3</small></button></div>`;
    $("card").focus();
  }
  const flip = ()=>{ const c = $("card"); if(!c || !c.querySelector(".f-back").hidden) return; c.classList.add("flipped"); c.querySelector(".f-back").hidden = false; c.querySelector(".f-hint").hidden = true; stage.querySelector(".grades").hidden = false; };
  const grade = (g)=>{
    if(!it || stage.querySelector(".grades").hidden) return;
    setProg(it, g);
    if(g===0){ missedSet.add(it.id); R.step.missed.push(it.q); q.splice(Math.min(q.length, 3), 0, it); }
    else if(!missedSet.has(it.id)) gotFirst.add(it.id);
    saveL(); next();
  };
  stage.onclick = (e)=>{ if(e.target.closest("#card")) flip(); const g = e.target.closest(".g"); if(g) grade(+g.dataset.g); };
  R.key = (e)=>{ if(e.key===" "){ e.preventDefault(); flip(); } else if(/^[123]$/.test(e.key)) grade(+e.key-1); };
  next();
}

// --- quiz: active recall, worksheet practice, mixed practice, fix your mistakes ---
function runQuiz(st){
  const k = st.tech, stage = $("stage");
  let pool;
  if(st.pool) pool = poolItems(st.pool);            // a set list: questions from class, or this week's misses (locked-school.js)
  else if(k==="practice"){ const qs = itemsFor(cur, "qs"); pool = qs.length ? qs : itemsFor(cur, "card"); }
  else if(k==="mistakes") pool = itemsFor(cur, "all").filter(i=>(L.prog[i.id]||{}).miss);
  else pool = itemsFor(cur, "card").concat(itemsFor(cur, "qs").filter(i=>i.type==="q"));
  if(k==="interleave"){                           // mixed: never the same topic twice in a row when it can be helped
    const by = {}; shuffle(pool).forEach(i=>(by[i.topicName] = by[i.topicName] || []).push(i));
    const keys = Object.keys(by); pool = []; let last = "";
    while(keys.some(x=>by[x].length)){ const opts = keys.filter(x=>by[x].length && x!==last), pick = (opts.length ? opts : keys.filter(x=>by[x].length)).sort((a,b)=>by[b].length-by[a].length)[0]; pool.push(by[pick].shift()); last = pick; }
  } else if(k!=="practice") pool = shuffle(pool);
  const cap = Math.max(5, Math.round(st.min * (k==="practice" ? .5 : 1.2)));
  pool = pool.slice(0, cap);
  if(!pool.length){ stage.innerHTML = `<div class="center"><h2>Nothing to quiz yet</h2><p class="muted">Add notes or a worksheet first.</p></div>`; return; }
  let i = -1, answered = false, lastGiven = "";
  const img = matsFor().find(m=>m.img);
  function next(){
    i++; answered = false; const it = pool[i];
    if(!it) return endStep();
    stage.innerHTML = `<div class="prog"><i style="width:${Math.round(i/pool.length*100)}%"></i></div><div class="small muted center-t">${i+1} of ${pool.length} · ${esc(it.topicName)}</div>
      <div class="qcard"><div class="qq">${esc(it.q)}</div>
        ${it.choices ? `<div class="choices">${it.choices.map((c,j)=>`<button class="choice" data-c="${j}"><span>${"ABCDE"[j]}</span>${esc(c)}</button>`).join("")}</div>`
          : `<textarea class="in ans" rows="${k==="practice" ? 5 : 3}" placeholder="${k==="practice" ? "Work it out here or on paper. Write your answer." : "Answer from memory (or say it out loud and leave this empty)"}"></textarea>`}
        <div class="reveal" hidden></div>
        <div class="qfoot"><button class="ghost mini" id="qSkip">Skip</button>${img && k==="practice" ? `<button class="ghost mini" id="qImg">${I(IC.image,14)} Worksheet</button>` : ""}<span class="grow"></span><button class="primary" id="qCheck">Check <small>⏎</small></button></div>
      </div>`;
    const a = stage.querySelector(".ans"); if(a) a.focus();
  }
  function check(choice){
    if(answered) return; answered = true; if(document.activeElement) document.activeElement.blur();
    const it = pool[i], given = choice!=null ? it.choices[choice] : (stage.querySelector(".ans")||{}).value || "";
    let sc = it.a ? P.grade(given, it.a) : null;
    if(choice!=null && it.a){ sc = given===it.a ? 1 : 0; stage.querySelectorAll(".choice").forEach((b,j)=>{ b.classList.toggle("right", it.choices[j]===it.a); b.classList.toggle("wrong", j===choice && given!==it.a); }); }
    const hint = sc==null ? "" : sc>=.7 ? `<span class="good">Looks right</span>` : sc>=.35 ? `<span class="mid">Partly there</span>` : given.trim() ? `<span class="low">Doesn't match yet</span>` : "";
    const line = !it.a ? bestLine(it) : "";
    const rv = stage.querySelector(".reveal"); rv.hidden = false;
    rv.innerHTML = it.a ? `<div class="rv-l">Answer ${hint}</div><div class="rv-a">${esc(it.a)}</div>`
      : `<div class="rv-l">No answer key for this one</div>${line ? `<div class="small muted">From your notes:</div><div class="rv-a">${esc(line)}</div>` : `<div class="small muted">Check it with your notes, book or answer key.</div>`}`;
    const pre = sc==null ? -1 : sc>=.7 ? 2 : sc>=.35 ? 1 : 0;
    lastGiven = given;
    stage.querySelector(".qfoot").innerHTML = `<span class="small muted grow">How did you do?</span>${sc!=null && sc>=.7 ? "" : askWhyBtn(it)}<button class="g g0 ${pre===0?"sug":""}" data-g="0"><b>${it.a ? "Missed it" : "Stuck"}</b><small>1</small></button><button class="g g1 ${pre===1?"sug":""}" data-g="1"><b>Almost</b><small>2</small></button><button class="g g2 ${pre===2?"sug":""}" data-g="2"><b>Got it</b><small>3</small></button>`;
  }
  function grade(g){
    if(!answered) return; const it = pool[i];
    setProg(it, g); R.step.n++; if(g===2) R.step.right++; else if(g===1) R.step.right += .5; else R.step.missed.push(it.q);
    saveL(); next();
  }
  stage.onclick = (e)=>{
    const c = e.target.closest(".choice"); if(c) return check(+c.dataset.c);
    if(e.target.closest("#qCheck")) return check();
    if(e.target.closest("#qSkip")) return next();
    if(e.target.closest("#qImg")) return showImg(img.id);
    if(e.target.closest("[data-why]")) return askWhy(pool[i], lastGiven);
    const g = e.target.closest(".g"); if(g) grade(+g.dataset.g);
  };
  R.key = (e)=>{ if(e.key==="Enter" && !e.shiftKey && !answered){ e.preventDefault(); check(); } else if(answered && /^[123]$/.test(e.key)) grade(+e.key-1); };
  next();
}
async function showImg(id){ const src = await idb.get(id); if(src) sheet(`${sheetHead("Your worksheet", "")}<img class="mat-img big" src="${src}" alt="">`, "wide"); }

// --- practice test: mixed and timed, answers at the end ---
function runTest(st){
  const stage = $("stage");
  const pool = shuffle(itemsFor(cur, "card")).slice(0, Math.max(5, Math.min(30, Math.round(st.min*.8))));
  if(!pool.length){ stage.innerHTML = `<div class="center"><h2>Nothing to test yet</h2><p class="muted">Add notes or a worksheet first.</p></div>`; return; }
  stage.innerHTML = `<div class="testp"><div class="small muted">${pool.length} questions · no notes · you'll see answers when you hand it in</div>
    ${pool.map((it,j)=>`<div class="tq"><div class="qq"><span class="qn">${j+1}</span>${esc(it.q)}</div>${it.choices ? `<div class="choices">${it.choices.map((c,x)=>`<label class="choice"><input type="radio" name="c${j}" value="${x}"><span>${"ABCDE"[x]}</span>${esc(c)}</label>`).join("")}</div>` : `<input class="in tans" data-j="${j}" placeholder="Your answer">`}</div>`).join("")}
    <div class="qfoot"><span class="grow"></span><button class="primary" id="handIn">Hand it in</button></div></div>`;
  stage.querySelector(".tans")?.focus();
  $("handIn").onclick = ()=>{
    const res = pool.map((it,j)=>{ let given = "";
      if(it.choices){ const r = stage.querySelector(`input[name=c${j}]:checked`); given = r ? it.choices[+r.value] : ""; }
      else given = stage.querySelector(`.tans[data-j="${j}"]`).value;
      const sc = it.choices ? (given===it.a ? 1 : 0) : P.grade(given, it.a);
      return {it, given, ok: sc!=null && sc>=.6}; });
    const draw = ()=>{ const right = res.filter(r=>r.ok).length;
      stage.innerHTML = `<div class="testp"><div class="tscore"><b>${right} / ${res.length}</b><span class="muted">${Math.round(right/res.length*100)}% · Locked guessed which ones are right. Tap any to fix it.</span></div>
        ${res.map((r,j)=>`<button class="tr ${r.ok?"ok":"no"}" data-j="${j}"><span class="mark">${I(r.ok ? IC.check : IC.x, 15)}</span><div class="grow"><div class="qq sm">${esc(r.it.q)}</div><div class="small"><span class="muted">You:</span> ${esc(r.given||"(blank)")}</div><div class="small"><span class="muted">Answer:</span> ${esc(r.it.a)}</div>${r.ok ? "" : askWhyBtn(r.it, j)}</div></button>`).join("")}
        <div class="qfoot"><span class="grow small muted">Wrong ones go on your mistake list.</span><button class="primary" id="tDone">Done</button></div></div>`; };
    draw();
    stage.onclick = (e)=>{ const w = e.target.closest("[data-why]"); if(w){ const r = res[+w.dataset.why]; return askWhy(r.it, r.given); }
      const b = e.target.closest(".tr"); if(b){ const r = res[+b.dataset.j]; r.ok = !r.ok; draw(); }
      if(e.target.closest("#tDone")){ res.forEach(r=>setProg(r.it, r.ok ? 2 : 0)); R.step.missed = res.filter(r=>!r.ok).map(r=>r.it.q); endStep({n:res.length, right:res.filter(r=>r.ok).length}); } };
  };
}

// --- writing techniques: blurting, brain dump, Feynman, ask why, explain each step, outlines, essays ---
function topicPicker(label, all){
  const tps = topicsFor();
  return `<div class="q"><div class="ql">${label}</div>${tps.length ? `<select class="in" id="wTopic">${all ? `<option value="*">All of it</option>` : ""}${tps.map(t=>`<option value="${esc(t.key)}">${esc(t.t)}</option>`).join("")}</select>` : ""}
    <input class="in" id="wTopicOwn" placeholder="${tps.length ? "…or type your own topic" : "Type the topic, and the steps above change to fit it"}"></div>`;
}
function pickedTopic(){
  const own = ($("wTopicOwn")||{}).value?.trim(), sel = ($("wTopic")||{}).value;
  const tps = topicsFor();
  if(own) return {t:own, text:"", terms:[]};
  if(sel==="*") return {t:"Everything", text:tps.map(t=>`# ${t.t}\n${t.text}`).join("\n\n"), terms:uniq(tps.flatMap(t=>(t.terms||[]).slice(0,6))), all:tps};
  return tps.find(t=>t.key===sel) || {t:"", text:"", terms:[]};
}
function notesPanel(tp, miss){
  if(!tp.text) return `<div class="small muted">No notes for this topic in Locked. Check it against your own notes or textbook.</div>`;
  let h = esc(tp.text);
  for(const m of (miss||[]).sort((a,b)=>b.length-a.length)) h = h.replace(new RegExp("\\b("+esc(m).replace(/[.*+?^${}()|[\]\\]/g,"\\$&")+")\\b","gi"), "<mark>$1</mark>");
  return `<div class="notes">${h.replace(/\n/g,"<br>")}</div>`;
}
function runWrite(st){
  const k = st.tech, stage = $("stage");
  if(k==="blurt" || k==="map"){
    stage.innerHTML = `<div class="wcard">${k==="map" ? `<div class="ql">Everything you know about ${esc((test()||{}).name || "this")}</div>` : topicPicker("Pick a topic", true)}
      <textarea class="in big" id="wText" rows="12" placeholder="${k==="map" ? "Go topic by topic. Write every fact, word, formula, date and idea you remember. No notes." : "Write everything you remember about it. Facts, words, steps, examples. Don't peek."}"></textarea>${startersHTML()}
      <div class="qfoot"><span class="small muted grow" id="wc">0 words</span><button class="primary" id="wCheck">Check what I missed</button></div></div>`;
    if(k==="map") stage.dataset.all = "1";
    const ta = $("wText"); ta.focus(); ta.oninput = ()=> $("wc").textContent = `${(ta.value.match(/\S+/g)||[]).length} words`;
    $("wCheck").onclick = ()=>{
      const tp = k==="map" ? (()=>{ const tps = topicsFor(); return {t:"Everything", text:tps.map(t=>`# ${t.t}\n${t.text}`).join("\n\n"), terms:uniq(tps.flatMap(t=>(t.terms||[]).slice(0,6))), all:tps}; })() : pickedTopic();
      const wrote = mine(ta.value), cov = P.coverage(wrote, tp.terms||[]);
      const perTopic = tp.all ? tp.all.map(t=>({t:t.t, c:P.coverage(wrote, (t.terms||[]).slice(0,6))})) : null;
      stage.innerHTML = `<div class="wcard"><div class="covhead"><div class="ring" style="--p:${Math.round(cov.pct*100)}"><b>${tp.terms.length ? Math.round(cov.pct*100)+"%" : "–"}</b></div><div class="grow"><b>${tp.terms.length ? `You got ${cov.hit.length} of ${tp.terms.length} key ideas` : "Now check it against your notes"}</b><div class="small muted">${tp.terms.length ? "Key ideas come from the words that matter most in your notes. The highlighted ones in your notes are what you left out." : "Add notes to Locked and it'll check this for you."}</div></div></div>
        ${perTopic ? `<div class="ptopics">${perTopic.map(p=>`<div class="ptp"><span class="grow">${esc(p.t)}</span><span class="bar"><i style="width:${Math.round(p.c.pct*100)}%"></i></span><span class="small muted">${Math.round(p.c.pct*100)}%</span></div>`).join("")}</div>` : ""}
        ${cov.hit.length ? `<div class="chips">${cov.hit.map(x=>`<span class="chip ok">${esc(x)}</span>`).join("")}</div>` : ""}
        ${cov.miss.length ? `<div class="ql">You missed</div><div class="chips">${cov.miss.map(x=>`<span class="chip no">${esc(x)}</span>`).join("")}</div>` : ""}
        <details class="nwrap" ${tp.text.length < 2500 ? "open" : ""}><summary>Your notes</summary>${notesPanel(tp, cov.miss)}</details>
        <div class="qfoot"><span class="grow small muted">${cov.miss.length ? "Missed ideas with flashcards come back first next time." : ""}</span><button class="primary" id="wDone">Done</button></div></div>`;
      $("wDone").onclick = ()=>{
        const missL = cov.miss.map(x=>x.toLowerCase());
        itemsFor(cur, "card").filter(it=>missL.some(m=>it.q.toLowerCase().includes(m) || (it.a||"").toLowerCase()===m)).forEach(it=>{ const p = L.prog[it.id] || {box:1, right:0, wrong:0}; p.due = today(); p.box = 1; L.prog[it.id] = p; });
        R.step.missed = cov.miss; endStep({n:tp.terms.length, right:cov.hit.length, score:tp.terms.length ? cov.pct : null});
      };
    };
    return;
  }
  if(k==="feynman"){
    stage.innerHTML = `<div class="wcard">${topicPicker("What do you want to explain?")}<div class="ql">Explain it like you're teaching a 6th grader</div>
      <textarea class="in big" id="wText" rows="10" placeholder="Simple words, short sentences. Use an example or comparison. If you'd have to use a big word, explain it."></textarea>${startersHTML()}
      <div class="jar small" id="jar"></div>
      <div class="qfoot"><span class="small muted grow" id="wc">0 words</span><button class="primary" id="fCheck">Check against my notes</button></div></div>`;
    const ta = $("wText"); ta.focus();
    ta.oninput = ()=>{ $("wc").textContent = `${(ta.value.match(/\S+/g)||[]).length} words`; const j = P.jargon(ta.value, pickedTopic().terms||[]);
      $("jar").innerHTML = j.length ? `Would a 6th grader get these? ${j.map(w=>`<span class="chip">${esc(w)}</span>`).join("")} Explain them or swap them for simpler words.` : ""; };
    $("fCheck").onclick = ()=>{
      const tp = pickedTopic(), first = ta.value, c1 = P.coverage(mine(first), tp.terms||[]);
      stage.innerHTML = `<div class="wcard"><div class="ql">Step 2 · Find your gaps</div>
        <div class="two"><div><div class="small muted">What you wrote</div><div class="mine">${esc(first)||"<i>(nothing)</i>"}</div></div><div><div class="small muted">Your notes ${tp.terms.length ? `· you covered ${c1.hit.length} of ${tp.terms.length} key ideas` : ""}</div>${notesPanel(tp, c1.miss)}</div></div>
        ${c1.miss.length ? `<div class="ql">Didn't come up</div><div class="chips">${c1.miss.map(x=>`<span class="chip no">${esc(x)}</span>`).join("")}</div>` : ""}
        <div class="ql">Step 3 · Explain it again, simpler, and fill the gaps</div><textarea class="in big" id="wText2" rows="8" placeholder="Same topic, round two. Cover what you missed."></textarea>
        <input class="in" id="wAnal" placeholder="Sum it up in one sentence, or with a comparison (“It's like…”)">
        <div class="qfoot"><span class="grow"></span><button class="primary" id="fDone">Done</button></div></div>`;
      $("wText2").focus();
      $("fDone").onclick = ()=>{ const c2 = P.coverage($("wText2").value + " " + $("wAnal").value + " " + mine(first), tp.terms||[]);
        R.step.missed = c2.miss; endStep({n:tp.terms.length, right:c2.hit.length, score:tp.terms.length ? c2.pct : null, note:`${Math.round(c1.pct*100)}% → ${Math.round(c2.pct*100)}%`}); };
    };
    return;
  }
  if(k==="elab" || k==="selfexp"){
    let pool = k==="elab" ? shuffle(itemsFor(cur, "card")).slice(0, Math.max(3, Math.round(st.min/3))) : (itemsFor(cur, "qs").length ? itemsFor(cur, "qs") : itemsFor(cur, "card")).slice(0, Math.max(2, Math.round(st.min/6)));
    if(!pool.length){ stage.innerHTML = `<div class="center"><h2>Nothing here yet</h2><p class="muted">Add notes or a worksheet first.</p></div>`; return; }
    let i = -1;
    const next = ()=>{ i++; const it = pool[i]; if(!it) return endStep();
      stage.innerHTML = `<div class="prog"><i style="width:${Math.round(i/pool.length*100)}%"></i></div><div class="small muted center-t">${i+1} of ${pool.length} · ${esc(it.topicName)}</div>
        <div class="wcard">${k==="elab" ? `<div class="fact"><b>${esc(it.q)}</b>${it.a ? ` <span class="muted">→</span> ${esc(it.a)}` : ""}</div><div class="ql" data-ask>${esc(curHow().ask)}</div>`
          : `<div class="fact"><b>${esc(it.q)}</b></div><div class="ql">Solve it, and explain each step: what you did and why</div>`}
        <textarea class="in big" id="wText" rows="7" ${k==="elab" ? `placeholder="Because… and that's because… It's like…"` : `data-ph="steps" placeholder="${esc(phFor("steps"))}"`}></textarea>
        <div class="reveal" hidden></div>
        <div class="qfoot"><span class="grow"></span><button class="ghost" id="eShow">${k==="elab" ? "Check my notes" : "Check the answer"}</button></div></div>`;
      $("wText").focus(); };
    stage.onclick = (e)=>{
      const it = pool[i];
      if(e.target.closest("#eShow")){ const rv = stage.querySelector(".reveal"); rv.hidden = false; const line = it.a && k==="selfexp" ? it.a : bestLine(it) || it.a;
        rv.innerHTML = `<div class="rv-l">${k==="elab" ? "From your notes" : "Answer"}</div><div class="rv-a">${esc(line || "No answer key. Check your book or notes.")}</div>`;
        stage.querySelector(".qfoot").innerHTML = `<span class="small muted grow">Did your explanation hold up?</span><button class="g g0" data-g="0"><b>${k==="elab" ? "Not sure" : "Stuck"}</b></button><button class="g g2" data-g="2"><b>Made sense</b></button>`; }
      const g = e.target.closest(".g"); if(g){ setProg(it, +g.dataset.g); R.step.n++; if(g.dataset.g==="2") R.step.right++; else R.step.missed.push(it.q); saveL(); next(); }
    };
    next(); return;
  }
  if(k==="outline" || k==="essay"){
    const prompts = itemsFor(cur, "all").filter(i=>/\?$/.test(i.q) || /\b(explain|describe|analyze|compare|discuss|evaluate|argue|why|how)\b/i.test(i.q)).map(i=>i.q).slice(0, 12);
    const per = k==="essay" ? st.min : 8;
    stage.innerHTML = `<div class="wcard"><div class="q"><div class="ql">${k==="essay" ? "Pick a prompt" : "Pick prompts (about 8 min each)"}</div>
      ${prompts.length ? `<div class="pick">${prompts.map((p,j)=>`<label class="prow"><input type="${k==="essay"?"radio":"checkbox"}" name="pr" value="${j}" ${j < (k==="essay"?1:Math.max(1, Math.floor(st.min/per))) ? "checked" : ""}><span>${esc(p)}</span></label>`).join("")}</div>` : ""}
      <input class="in" id="ownP" placeholder="${prompts.length ? "…or type your own prompt" : "Type a prompt your teacher might give (e.g. How did the war change the economy?)"}"></div>
      <div class="qfoot"><span class="grow"></span><button class="primary" id="oGo">Start writing</button></div></div>`;
    $("oGo").onclick = ()=>{
      const own = $("ownP").value.trim(), list = [...(own ? [own] : []), ...[...stage.querySelectorAll("input[name=pr]:checked")].map(x=>prompts[+x.value])].slice(0, k==="essay" ? 1 : 6);
      if(!list.length) return $("ownP").focus();
      let j = -1; const done = [];
      const next = ()=>{ j++; const p = list[j];
        if(p==null){
          if(k==="essay"){ const RUB = ["A clear thesis that answers the prompt", "Every paragraph backs up the thesis", "Specific evidence (facts, quotes, examples)", "You explain how the evidence proves your point", "A conclusion that doesn't just repeat"];
            stage.innerHTML = `<div class="wcard"><div class="ql">Grade it with this rubric (be honest)</div><div class="mine">${esc(done[0]||"")}</div><div class="pick">${RUB.map((r,x)=>`<label class="prow"><input type="checkbox" value="${x}"><span>${r}</span></label>`).join("")}</div>
              <div class="ql">Rewrite your weakest paragraph</div><textarea class="in" rows="5" placeholder="Your weakest paragraph, better"></textarea><div class="qfoot"><span class="grow"></span><button class="primary" id="eDone">Done</button></div></div>`;
            $("eDone").onclick = ()=>{ const n = stage.querySelectorAll(".pick input:checked").length; endStep({n:RUB.length, right:n, score:n/RUB.length}); }; return; }
          return endStep({n:list.length});
        }
        R.step.start2 = Date.now();
        stage.innerHTML = `<div class="small muted center-t">${k==="essay" ? `${per} minutes · no notes` : `Prompt ${j+1} of ${list.length} · about 8 minutes`}</div><div class="wcard"><div class="fact"><b>${esc(p)}</b></div>
          ${k==="outline" ? `<input class="in" id="oT" placeholder="Thesis: your one-sentence answer"><textarea class="in" id="oP" rows="7" placeholder="Point 1 + evidence\nPoint 2 + evidence\nPoint 3 + evidence"></textarea>`
            : `<textarea class="in big" id="oP" rows="16" placeholder="Plan for a few minutes, then write. If you can't remember something, mark it with ** and keep going."></textarea>`}
          <div class="qfoot"><span class="small muted grow" id="wc"></span><button class="primary" id="oNext">${j < list.length-1 ? "Next prompt" : k==="essay" ? "Grade it" : "Done"}</button></div></div>`;
        const ta = $("oP"); (k==="outline" ? $("oT") : ta).focus(); ta.oninput = ()=> $("wc").textContent = `${(ta.value.match(/\S+/g)||[]).length} words`;
        $("oNext").onclick = ()=>{ done.push((($("oT")||{}).value||"") + "\n" + ta.value); R.step.n++; next(); };
      };
      next();
    };
  }
}

// ----- the end of a session -----
async function showSummary(){
  clearInterval(R.iv);
  const res = R.results, mins = Math.max(1, Math.round((Date.now()-R.t0)/60000)), t = test();
  const fresh = await sget(["tasks","lockedTests"]); TASKS = fresh.tasks||TASKS; TESTS = (fresh.lockedTests||TESTS);
  const dk = today(), openTask = R.task ? TASKS.find(x=>x.id===R.task && !x.done) : !SCOPE && TASKS.find(x=>x.prepFor===cur && cur && x.date<=dk && !x.done);
  if(openTask){ const q = (await sget(["lockedQueue"])).lockedQueue || []; q.push({task:openTask.id, min:mins, at:Date.now()}); await sset({lockedQueue:q}); }     // Lock In counts the minutes toward the task
  const missed = [...new Set(res.flatMap(r=>r.missed||[]))];
  $("run").innerHTML = `<div class="summary"><div class="kick">${R.easy ? "You started, that was the hard part" : "Session done"}</div><h1>${mins} minute${mins>1?"s":""} of real studying</h1>
    <div class="sres">${res.map(r=>`<div class="sr"><span class="pic">${I(IC[r.tech],18)}</span><b class="grow">${TECH[r.tech].t}</b><span class="muted small">${Math.max(1,Math.round(r.min))} min${r.note ? " · "+esc(r.note) : r.n ? ` · ${r.right!=null ? Math.round(r.right*10)/10+" / " : ""}${r.n}` : ""}</span>${r.score!=null ? `<span class="score ${r.score>=.8?"good":r.score>=.5?"mid":"low"}">${Math.round(r.score*100)}%</span>` : ""}</div>`).join("")}</div>
    ${missed.length ? `<div class="ql">Work on these next</div><div class="chips">${missed.slice(0,14).map(x=>`<span class="chip no">${esc(x.length>70 ? x.slice(0,68)+"…" : x)}</span>`).join("")}</div>` : `<p class="muted">Nothing missed. Nice.</p>`}
    ${openTask ? `<label class="tick"><input type="checkbox" id="tickTask" ${!R.easy && R.task || !R.easy && res.some(r=>r.tech===normTech(openTask.prepTech)) || mins >= ((openTask.from!=null ? openTask.to-openTask.from : 30)*.6) ? "checked" : ""}><span>Tick off <b>${esc(openTask.text)}</b> in Lock In</span></label>` : ""}
    <div class="qfoot"><button class="ghost" id="again">${R.easy ? "Keep going" : "Do it again"}</button>${missed.length && canRun("mistakes") ? `<button class="ghost" id="fixNow">Fix my mistakes now</button>` : ""}<span class="grow"></span><button class="primary" id="sumDone">Back to Locked</button></div></div>`;
  const finish = async ()=>{ if(openTask && $("tickTask") && $("tickTask").checked){ const q = (await sget(["lockedQueue"])).lockedQueue || []; q.push({task:openTask.id, at:Date.now()}); await sset({lockedQueue:q}); toast(`Ticked off in Lock In`); } };
  $("sumDone").onclick = async ()=>{ await finish(); exitRun(); };
  $("again").onclick = async ()=>{ const steps = R.easy ? R.steps.map(s=>({...s, min:15})) : R.steps, task = R.easy ? R.task : null; await finish(); startSession(steps, {task}); };
  if($("fixNow")) $("fixNow").onclick = async ()=>{ await finish(); startSession([{tech:"mistakes", min:10}]); };
}

// ===== events =====
document.addEventListener("keydown", e=>{
  if(e.key==="Escape" && $("ov")) return closeSheet();
  if(!R || !R.key || $("ov")) return;
  if(e.target.matches("textarea, input, select") && e.key!=="Enter") return;     // typing an answer
  R.key(e);
});
$("tests").addEventListener("click", e=>{ const b = e.target.closest(".tchip"); if(!b) return; cur = b.dataset.t; ask = {stage:null, min:null}; VIEW = "home";
  const u = new URL(location.href); if(cur) u.searchParams.set("test", cur); else u.searchParams.delete("test"); ["tech","task","easy","class","view"].forEach(k=>u.searchParams.delete(k)); history.replaceState(null, "", u); showView("home"); });
$("pickFile").onclick = ()=> $("fileIn").click();
$("drop").addEventListener("click", e=>{ if(!e.target.closest("button")) $("fileIn").click(); });
$("drop").addEventListener("keydown", e=>{ if(e.key==="Enter") $("fileIn").click(); });
$("fileIn").onchange = (e)=>{ addFiles([...e.target.files]); e.target.value = ""; };
// dropping files: on a class page they go to that class's curriculum and notes, otherwise to the test you picked
const dropZone = ()=> VIEW==="classes" ? $("cDrop") : $("drop");
const takeFiles = (fs)=>{ if(VIEW==="classes"){ if(OPEN_CLASS) addCourseFiles(OPEN_CLASS, fs).then(renderClasses); else toast("Open a class first, then drop its files there."); } else addFiles(fs); };
["dragenter","dragover"].forEach(ev=>document.addEventListener(ev, e=>{ if(R) return; e.preventDefault(); const z = dropZone(); if(z) z.classList.add("over"); }));
["dragleave","drop"].forEach(ev=>document.addEventListener(ev, e=>{ e.preventDefault(); if(ev==="dragleave" && e.relatedTarget) return; ["drop","cDrop"].forEach(id=>$(id) && $(id).classList.remove("over")); }));
document.addEventListener("drop", e=>{ if(R) return; const fs = [...(e.dataTransfer||{}).files||[]]; if(fs.length) takeFiles(fs); });
document.addEventListener("paste", e=>{ if(R || $("ov") || e.target.matches("input, textarea")) return; const fs = [...(e.clipboardData||{}).files||[]]; if(fs.length){ e.preventDefault(); takeFiles(fs); } });
$("allNotes").onclick = ()=> openMatNotes("*");
document.addEventListener("click", e=>{ const b = e.target.closest("[data-notes]"); if(b) openMatNotes(b.dataset.notes); });
$("pasteBtn").onclick = openPaste; $("fromFiles").onclick = openFromFiles; $("aiBtn").onclick = openAI;
$("mats").addEventListener("click", async e=>{
  const r = e.target.closest(".mat"); if(!r) return; const id = r.dataset.m;
  if(e.target.closest(".mat-del")){
    const b = e.target.closest(".mat-del");
    if(!b.classList.contains("sure")){ b.classList.add("sure"); b.innerHTML = "Remove?"; setTimeout(()=>{ if(b.isConnected){ b.classList.remove("sure"); b.innerHTML = I(IC.trash); } }, 3000); return; }
    const m = L.mats.find(x=>x.id===id); L.mats = L.mats.filter(x=>x.id!==id); (m.items||[]).forEach(i=>delete L.prog[i.id]); if(m.img) idb.del(id); await saveL(); renderHome(); return; }
  if(e.target.closest(".mat-move")) return openMove(id);
  if(e.target.closest(".mat-open")) return openMat(id);
  const m = L.mats.find(x=>x.id===id); if(m && (m.kind!=="image" || m.text)) return openMatNotes(id);     // the row opens the notes made from it
  openMat(id);
});
$("ask").addEventListener("click", e=>{
  const o = e.target.closest(".opt");
  if(o){ if(o.dataset.kind){ L.prefs.kind = {...(L.prefs.kind||{}), [cur||"_"]:o.dataset.kind}; saveL(); renderTechs(); } if(o.dataset.stage) ask.stage = o.dataset.stage; if(o.dataset.min) ask.min = +o.dataset.min; renderAsk(); renderHero(); return; }
  if(e.target.closest("#startPlan")){ const kind = kindOf(), stage = ask.stage || stageGuess(), t = test(), step = t && (t.plan||[]).find(p=>p.date===today() && !p.done);
    startSession(recPlan(kind, stage, ask.min || (step && step.len) || 30), {task: step && step.id}); }
});
$("heroCard").addEventListener("click", e=>{ if(e.target.closest("#easyGo")) return easyGo(); const b = e.target.closest("[data-plan]"); if(!b) return; const step = (test().plan||[]).find(p=>p.id===b.dataset.plan); if(!step) return;
  let tech = normTech(step.tech); if(!canRun(tech)) tech = recPlan(kindOf(), stageGuess(), step.len||30)[0].tech;
  startSession([{tech, min:b.dataset.easy ? EASY_MIN : step.len||30}], {task:step.id, easy:!!b.dataset.easy}); });
$("techs").addEventListener("click", e=>{ if(e.target.closest("#techAll")){ ALL_TECHS = !ALL_TECHS; renderTechs(); if(document.body.classList.contains("why")) document.querySelectorAll(".tmore").forEach(x=>x.hidden = false); return; }
  const b = e.target.closest(".tech"); if(!b) return;
  if(b.classList.contains("off")) return toast(TECH[b.dataset.tech].needs==="miss" ? "No mistakes saved yet. They show up here after a quiz." : "Add notes or a worksheet first, so Locked has something to quiz you on.");
  startSession([{tech:b.dataset.tech, min:ask.min || 20}]); });
$("whyAll").onclick = ()=>{ const on = !document.body.classList.contains("why"); document.body.classList.toggle("why", on); document.querySelectorAll(".tmore").forEach(x=>x.hidden = !on); $("whyAll").textContent = on ? "Hide the details" : "What do these mean?"; };
$("run").addEventListener("click", e=>{
  if(e.target.closest("#runX")){ if(R && (R.step.n || R.results.length)) endStep({stop:true}); else exitRun(); }
  if(e.target.closest("#stepDone")) endStep();
});
// stay in sync when Lock In changes (a new test, a plan, your colors)
if(hasChrome) chrome.storage.onChanged.addListener((ch, area)=>{
  if(area!=="local") return;
  if(ch.accent) LockedTheme.accent(ch.accent.newValue);
  if(ch.mode || ch.theme || ch.themeLight) setTimeout(()=>{ LockedTheme.refresh(); sget(["accent"]).then(v=>LockedTheme.accent(v.accent)); }, 120);
  if(ch.lockedClasses){ CLASS_LIST = ch.lockedClasses.newValue||[]; autoLibrary().then(g=>{ if(g.length && !R && !$("ov")) VIEW==="classes" ? renderClasses() : renderHome(); }); }
  if(ch.mistakes || ch.missOn) loadMisses().then(renderMisses);
  if(ch.lockedTests || ch.fileNotes || ch.tasks || ch.lockedClasses){ if(ch.lockedTests) TESTS = ch.lockedTests.newValue||[]; if(ch.fileNotes) FILES = ch.fileNotes.newValue||[]; if(ch.tasks) TASKS = ch.tasks.newValue||[]; if(!R && !$("ov")) renderHome(); }
});

(async function init(){
  wireClasses(); wireLearnHome(); wireAsk(); wireHow(); wireClassQs(); wireMisses();
  await loadAll(); await loadMisses();
  const filled = await autoLibrary().catch(e=>{ console.warn(e); return []; });          // new classes that are in the library
  const want = params.get("test");
  cur = want && (TESTS.some(t=>t.uid===want) || (L.past||{})[want]) ? want : want ? "" : (TESTS.filter(t=>t.days>=0).sort((a,b)=>a.dk<b.dk?-1:1)[0]||{}).uid || "";
  const cls = params.get("class");
  if(params.get("tab") && COL_TABS.some(t=>t[0]===params.get("tab"))) L.prefs.colTab = params.get("tab");
  if(cls || params.get("view")==="classes"){ OPEN_CLASS = cls || ""; showView("classes"); } else renderHome();
  if(VIEW==="home") missFromLink(params);
  writeSummary(); writeCourseIdx();
  if(filled.length) toast(`Filled in ${filled.length > 3 ? filled.length + " classes" : filled.map(esc).join(", ")} from the class library. Edit or delete any of it in Classes.`, 6000);
  const tech = params.get("tech"), task = params.get("task");
  if(tech){ const step = task && (test()||{plan:[]}).plan?.find(p=>p.id===task); let k = normTech(tech); if(!TECH[k] || !canRun(k)) k = recPlan(kindOf(), stageGuess(), (step||{}).len||30)[0].tech;
    const easy = Math.min(10, Math.max(0, +params.get("easy")||0)); startSession([{tech:k, min:easy || (step||{}).len || 30}], {task, easy:!!easy}); }
})();
