// Locked: turns a whole-year curriculum (an AP Course and Exam Description, a syllabus, a course outline) plus your own
// notes into "what you need to know" notes for every unit and topic. No AI and nothing leaves your computer: it reads
// how these documents are laid out (Unit 3 → Topic 3.2 → learning objectives → essential knowledge / key concepts).
const LockedCourse = (()=>{
  const P = LockedParse;
  const clean = (s)=> String(s||"").replace(/[\u00ad\u200b]/g,"").replace(/\s+/g," ").trim();
  const wc = (s)=> clean(s).split(" ").filter(Boolean).length;
  const romanN = (s)=>{ const v = {i:1,v:5,x:10}; let n = 0; s = s.toLowerCase(); for(let i=0; i<s.length; i++){ const a = v[s[i]], b = v[s[i+1]]||0; n += a < b ? -a : a; } return n; };

  // page clutter in PDFs: page numbers, running footers, copyright lines
  const JUNK = [/^\d{1,4}$/, /^page \d+( of \d+)?$/i, /return to table of contents/i, /^©/, /©\s*20\d\d/, /^(ap )?.{0,60}course and exam description\b.{0,30}$/i,
    /^course framework\b.{0,20}$/i, /^v\.\s?\d/i, /\|\s*\d{1,4}$/, /^\d{1,4}\s*\|/, /^(this page is intentionally left blank|continued|\(continued\))\.?$/i];
  const isJunk = (l)=> !l || (l.length < 90 && JUNK.some(rx=>rx.test(l)));

  // the labels these documents use for each part of a topic
  const LABELS = [
    ["obj",  /^(learning objectives?|learning targets?|lesson objectives?|unit objectives?|objectives?|goals?|students will(?: be able to)?|swbat|i can(?: statements)?|essential questions?|by the end of (?:this|the) (?:unit|lesson|chapter),? (?:you|students) (?:will|should)(?: be able to)?)\b\s*[:.-]?\s*/i],
    ["fact", /^(essential knowledge|historical developments?|key concepts?|key ideas?|main ideas?|key points?|key facts?|what (?:you|students) (?:need to|should) know|need to know)\b\s*[:.-]?\s*|^(?:content|knowledge|summary|notes?)\s*:\s*/i],
    ["big",  /^(enduring understandings?|big ideas?|unit focus|overview|developing understanding)\b\s*[:.-]?\s*/i],
    ["ex",   /^(illustrative examples?|examples?(?: include)?|key (?:terms|vocab(?:ulary)?|words|people|names|events|figures|documents|cases)|vocab(?:ulary)?(?: words)?|terms(?: to know)?|people to know|important (?:people|terms|dates)|required (?:supreme court )?cases|foundational documents)\b\s*[:.-]?\s*/i],
    ["miss", /^(common (?:mistakes?|errors?|misconceptions?)|misconceptions?|watch out(?: for)?|mistakes to avoid)\b\s*[:.-]?\s*/i],
    ["work", /^(worked examples?|example problems?)\b\s*[:.-]?\s*/i],
    ["skip", /^(exclusion statements?|not (?:assessed|tested|on the (?:ap )?exam))\b\s*[:.-]?\s*/i],
    ["ign",  /^(suggested skills?|thematic focus|themes?|available resources|instructional (?:approaches|strategies)|sample (?:instructional )?activities|science practices?|course skills?|skills?|reasoning processes?|historical thinking skills?|ap exam weighting|exam weighting|class periods|required course content|personal progress checks?|building (?:the )?(?:course )?skills|preparing for the ap exam|spiraling the big ideas|unit at a glance|course at a glance|using the unit guides|topic|resources|materials|assessments?|homework|readings?|teacher notes?|sample questions?|scoring guidelines?|grading|policies)\s*[:.-]?\s*$/i],
  ];
  const labelOf = (l)=>{ l = l.replace(/^[Xx✕✗×!]\s+(?=[A-Z]{3})/,""); for(const [k, rx] of LABELS){ const m = l.match(rx); if(m) return {k, rest:clean(l.slice(m[0].length))}; } return null; };
  // "KC-3.1.I.A", "ENE-1.A.1", "SYI-1.A", "1.1.A", "LO 2.3", "EK 4.1.2"
  const CODE = /^(?:(?:LO|EK|EU)\s+)?(?:[A-Z]{2,4}-\d+(?:\.[A-Za-z0-9]+)*|\d+\.\d+\.[A-Z](?:\.\d+)?|\d+\.\d+\.\d+)\b\.?\s*/;
  const OBJ_CODE = /^(?:[A-Z]{2,4}-\d+\.[A-Z]|\d+\.\d+\.[A-Z]|LO\b.*)$/;          // a code one level up from essential knowledge
  const VERB = /^(explain|describe|identify|compare|contrast|analy[sz]e|evaluate|calculate|determine|represent|construct|apply|interpret|justify|predict|solve|define|summarize|classify|relate|develop|recognize|understand|know|list|outline|trace|discuss|assess|examine|connect|differentiate|distinguish|demonstrate|graph|find|use|create|design|model|support|argue|translate|convert|estimate|simplify|prove|derive|be able to)\b/i;
  const OBJ_LEAD = /^(?:unit \d+\s*:\s*)?learning objective\s*[a-z0-9]?\s*[:.-]?\s*/i;
  const UNIT_WORDS = ["unit","chapter","module","period","week","section"];
  const UNIT_RX = /^(unit|chapter|ch\.|module|period|week|section)\s+(\d{1,2}|[ivx]{1,5})\b\s*[:.–—-]?\s*(.*)$/i;
  const TOPIC_RX = /^(?:topic|lesson|section|sub-?unit)\s+(\d{1,2})\.(\d{1,2})\b\s*[:.–—-]?\s*(.*)$/i;
  const NUM_TITLE = /^(\d{1,2})\.(\d{1,2})\s+([A-Z“"'(][^]{2,95})$/;
  const WEIGHT = /(\d{1,2}\s*[–-]\s*\d{1,2})\s*%/;
  const TITLEISH = (s)=> s && s.length <= 110 && !/[.;]$/.test(s) && wc(s) <= 16 && !CODE.test(s) && !labelOf(s);

  // text → lines, with the obvious PDF breakage fixed (a label split from its number, hyphenated line ends)
  function lines(text){
    const raw = String(text||"").replace(/\r/g,"").replace(/\u00a0/g," ").replace(/[ \t]+/g," ").split("\n").map(s=>s.trim());
    const out = [];
    for(let i=0; i<raw.length; i++){
      let l = raw[i];
      if(/^(unit|topic|chapter|module|period|lesson)$/i.test(l) && /^\d{1,2}(\.\d{1,2})?\b/.test(raw[i+1]||"")){ l = l+" "+raw[i+1]; i++; }
      if(isJunk(l)){ if(!l) out.push(""); continue; }
      out.push(l);
    }
    return out;
  }
  // which word the document uses for its big chunks ("Unit" beats "Period" in an AP CED, where Period 3 is Unit 3's title)
  function unitWord(ls){
    for(const w of UNIT_WORDS){
      const ns = new Set(); for(const l of ls){ const m = l.match(UNIT_RX); if(m && m[1].toLowerCase().replace(".","")===w.replace(".","") && !OBJ_LEAD.test(m[3]) && !/^learning/i.test(m[3])) ns.add(m[2].toLowerCase()); }
      if(ns.size >= 2) return w;
    }
    return "";
  }

  // ----- parse one curriculum document -----
  function parse(text){
    const ls = lines(text), uw = unitWord(ls), units = new Map(), titles = new Map();
    let unit = null, topic = null, sec = "", stmt = null;
    const getUnit = (n)=>{ if(!units.has(n)) units.set(n, {n, t:"", weight:"", topics:new Map()}); return units.get(n); };
    const getTopic = (u, key, t)=>{ if(!u.topics.has(key)) u.topics.set(key, {n:key, t:"", objs:[], facts:[], big:[], ex:[], skip:[], miss:[], work:[], loose:[]}); const tp = u.topics.get(key); if(t && (!tp.t || (tp.t.length < 6 && t.length > tp.t.length))) tp.t = t; return tp; };
    // stuff that comes before a unit's first topic goes in a hidden "n.0" topic (it becomes the unit's only topic if it has no others)
    const flush = ()=>{ if(!stmt) return; const s = clean(stmt.s); if(s.length > 2){ const tgt = topic || (unit && getTopic(unit, unit.n+".0", unit.t || "")); if(tgt) tgt[stmt.k].push(s); } stmt = null; };
    const start = (k, s)=>{ flush(); stmt = {k, s}; };
    const nextReal = (i)=>{ for(let j=i+1; j<Math.min(ls.length, i+6); j++) if(ls[j]) return {l:ls[j], j}; return {l:"", j:i}; };
    for(let i=0; i<ls.length; i++){
      const l = ls[i];
      if(!l){ if(stmt && /[.!?]$/.test(stmt.s)) flush(); continue; }
      // Unit 3 / Period 3: 1754–1800
      const um = uw && l.match(UNIT_RX);
      if(um && um[1].toLowerCase().replace(".","")===uw.replace(".","") && !OBJ_LEAD.test(l) && !/^learning/i.test(um[3]) && wc(um[3]) <= 14 && !/[.;]$/.test(um[3])){
        flush(); const n = /^\d/.test(um[2]) ? +um[2] : romanN(um[2]); unit = getUnit(n); topic = null; sec = "";
        let t = clean(um[3]).replace(/\s*~?\s*\d+\s*[–-]?\s*\d*\s*class periods.*$/i, "").replace(WEIGHT, "").replace(/ap exam weighting/i,"").trim();
        if(!t){ const nx = nextReal(i); if(TITLEISH(nx.l) && !UNIT_RX.test(nx.l) && !TOPIC_RX.test(nx.l) && !NUM_TITLE.test(nx.l) && !/class periods|weighting|%/i.test(nx.l)){ t = nx.l; i = nx.j; } }
        if(t && !/^(at a glance|overview|planning guide|review|practice|personal progress check)/i.test(t)){ const c = titles.get(n) || {}; c[t] = (c[t]||0) + 1; titles.set(n, c); }
        for(let j=i; j<Math.min(ls.length, i+5); j++){ const w = ls[j].match(WEIGHT) || ls[j].match(/exam weighting:\s*(\d{1,2})\s*%/i); if(w && /weight|exam|%/i.test(ls[j])){ unit.weight = w[1].replace(/\s/g,"").replace("-","–"); break; } }
        continue;
      }
      // Topic 3.2 The Seven Years' War   (or "3.2 The Seven Years' War" inside a unit)
      let tm = l.match(TOPIC_RX), fromNum = false;
      if(!tm && (unit || uw==="") && NUM_TITLE.test(l) && TITLEISH(l.replace(/^\d+\.\d+\s+/,""))){ const m = l.match(NUM_TITLE); tm = [l, m[1], m[2], m[3]]; fromNum = true; }
      if(tm){
        flush(); const un = +tm[1], key = `${un}.${+tm[2]}`;
        unit = getUnit(un); sec = "";
        let t = clean(tm[3]);
        if(!t){ const nx = nextReal(i); if(TITLEISH(nx.l) && !labelOf(nx.l)){ t = nx.l; i = nx.j; } }
        const nx = nextReal(i); if(t && /^\(.{3,60}\)$/.test(nx.l)){ t += " " + nx.l; i = nx.j; }
        topic = getTopic(unit, key, fromNum && unit.topics.has(key) ? "" : t);
        continue;
      }
      // a label: Learning Objective / Essential Knowledge / Illustrative Examples / Exclusion Statement …
      const lb = labelOf(l);
      if(lb && (lb.k!=="fact" || l.length < 60 || /:/.test(l.slice(0, 40)))){
        flush(); sec = lb.k;
        if(OBJ_LEAD.test(l)){ sec = "obj"; const r = clean(l.replace(OBJ_LEAD,"")); if(r) start("objs", r); continue; }
        if(lb.rest && sec!=="ign"){ const r = lb.rest.replace(CODE,""); if(r) start(({obj:"objs", fact:"facts", big:"big", ex:"ex", skip:"skip", miss:"miss", work:"work"})[sec], r); }
        continue;
      }
      if(OBJ_LEAD.test(l)){ flush(); sec = "obj"; const r = clean(l.replace(OBJ_LEAD,"")); if(r) start("objs", r); continue; }
      if(sec==="ign") continue;
      // a code starts a new statement: its level and wording say if it's a goal or a fact
      const cm = l.match(CODE);
      if(cm){
        const code = clean(cm[0]).replace(/\.$/,""), rest = clean(l.slice(cm[0].length));
        const k = sec==="obj" || (OBJ_CODE.test(code.replace(/^(LO|EK|EU)\s+/,"")) && VERB.test(rest)) ? "objs" : sec==="big" ? "big" : sec==="skip" ? "skip" : sec==="ex" ? "ex" : sec==="miss" ? "miss" : sec==="work" ? "work" : "facts";
        if(rest) start(k, rest); else { flush(); stmt = {k, s:""}; }
        continue;
      }
      const isBullet = /^\s*(?:[-*•◦▪▸►‣–—§\uf0a7]|\(?\d{1,2}[.)]|\(?[a-h][.)])\s+/.test(l);
      const body = clean(l.replace(/^\s*(?:[-*•◦▪▸►‣–—§\uf0a7]|\(?\d{1,2}[.)]|\(?[a-h][.)])\s+/,""));
      // a statement that wraps onto the next line
      if(stmt && !isBullet && (stmt.s==="" || !/[.!?:]$/.test(stmt.s) || /^[a-z(,;]/.test(body)) && !(TITLEISH(l) && /[.!?]$/.test(stmt.s))){ stmt.s += (stmt.s ? " " : "") + body; continue; }
      const k = sec==="obj" ? "objs" : sec==="fact" ? "facts" : sec==="big" ? "big" : sec==="ex" ? "ex" : sec==="skip" ? "skip" : sec==="miss" ? "miss" : sec==="work" ? "work" : (VERB.test(body) && wc(body) <= 30 ? "objs" : "loose");
      start(k, body);
    }
    flush();
    for(const [n, c] of titles){ const u = units.get(n); if(u) u.t = Object.entries(c).sort((a,b)=>b[1]-a[1] || b[0].length-a[0].length)[0][0]; }
    return finish([...units.values()], text);
  }

  const splitList = (arr)=> arr.flatMap(s=> s.split(/,\s*/).every(x=>wc(x)<=5) ? s.split(/,\s*|\s+and\s+/) : [s]).flatMap(s=>s.split(/\s*[;•·§\uf0a7▪]\s*|,\s+(?=[A-Z0-9“"])/)).map(s=>clean(s).replace(/^(and|or)\s+/i,"").replace(/[.,;:]$/,"")).filter(s=>s.length>=3 && s.length<=70 && wc(s)<=9);
  function finish(units, text){
    let out = units.filter(u=>u.topics.size).sort((a,b)=>a.n-b.n).map(u=>{
      let topics = [...u.topics.values()];
      const zero = u.topics.get(u.n+".0");
      if(zero){ topics = topics.filter(t=>t!==zero); if(!topics.length){ zero.n = u.n+".1"; zero.t = u.t || zero.t || `Unit ${u.n}`; zero.whole = true; topics = [zero]; } }
      topics = topics.map(tp=>tidy(tp)).filter(tp=>tp.objs.length || tp.facts.length || tp.ex.length || tp.t)
        .sort((a,b)=>+a.n.split(".")[1] - +b.n.split(".")[1]);
      return {n:u.n, t:u.t || `Unit ${u.n}`, weight:u.weight, topics};
    }).filter(u=>u.topics.length);
    // nothing that looks like a curriculum: headings become topics in one "Everything" unit
    if(!out.length){
      const p = P.parse(text);
      const topics = p.topics.map((t,i)=>tidy({n:`1.${i+1}`, t:t.t, objs:[], facts:(t.text||"").split("\n").map(s=>clean(s.replace(/^\s*(?:[-*•◦▪▸►‣–—§\uf0a7]|\d{1,2}[.)])\s+/,""))).filter(s=>s.length>12), big:[], ex:[], skip:[], miss:[], work:[], loose:[]}));
      if(topics.length) out = [{n:1, t:"Everything", weight:"", topics, flat:true}];
    }
    return {units:out};
  }
  // clean up one topic: drop near-duplicates, pull key terms out of the facts and example lists
  function tidy(tp){
    const dedupe = (a)=>{ const seen = new Set(); return a.map(s=>clean(s).replace(/^[-–—•]\s*/,"")).filter(s=>{ const k = s.toLowerCase().replace(/[^a-z0-9]/g,"").slice(0, 80); if(!k || seen.has(k)) return false; seen.add(k); return true; }); };
    let facts = dedupe(tp.facts.concat(tp.objs.length || tp.facts.length ? [] : tp.loose)).filter(s=>s.length >= 12 && !/^(see|refer to|page)\b/i.test(s)).map(s=>s.length > 420 ? s.slice(0, 417).replace(/\s\S*$/,"")+"…" : s);
    const objs = dedupe(tp.objs).filter(s=>s.length >= 8).map(s=>s.replace(/^(students will(?: be able to)?|swbat|i can|be able to)\s*/i,"").replace(/^./, c=>c.toUpperCase()));
    const ex = splitList(dedupe(tp.ex));
    const terms = keyTerms(facts, ex, tp.t);
    return {n:tp.n, whole:tp.whole || undefined, t:clean(tp.t).replace(/[:.]$/,"") || `Topic ${tp.n}`, objs:objs.slice(0, 8), facts:facts.slice(0, 14), big:dedupe(tp.big).slice(0, 3), ex:ex.slice(0, 24), skip:dedupe(tp.skip).slice(0, 4), miss:dedupe(tp.miss||[]).slice(0, 6), work:dedupe(tp.work||[]).slice(0, 3), terms};
  }
  const STOPW = new Set("The A An And Or But Of To In On At For With By From As Is Are Was Were This That These Those It Its Their They He She His Her We Our You Your In Although However While When After Before During Many Some Most Each Both Such Other New Students Explain Describe Identify Compare".split(" "));
  function keyTerms(facts, ex, title){
    const m = new Map(), bump = (w, n)=>{ w = clean(w).replace(/^(the|a|an)\s+/i,"").replace(/[’']s$/,"").replace(/[.,;:]$/,""); if(w.length < 3 || STOPW.has(w) || /^\d{1,2}$/.test(w)) return; const k = w.toLowerCase(); const o = m.get(k) || {w, n:0}; o.n += n; m.set(k, o); };
    ex.forEach(w=>bump(w, 5));
    for(const f of facts){
      const td = f.match(/^(.{3,50}?)\s+[-–—=:]\s+\S/); if(td && wc(td[1]) <= 6) bump(td[1], 5);       // "Stamp Act - tax on paper" in your notes
      (f.match(/(?<!^|[.!?]\s)\b[A-Z][a-z’']+(?:[ ]+(?:of|the|de|du|von)?\s*[A-Z][a-z’']+)*/g)||[]).forEach(w=>bump(w, w.includes(" ") ? 2 : 1));
      (f.match(/\b(1[0-9]{3}s?|20[0-9]{2})\b/g)||[]).forEach(w=>bump(w, 1));
      (f.match(/[“"]([^”"]{3,40})[”"]/g)||[]).forEach(w=>bump(w.slice(1,-1), 3));
    }
    // science-y words that keep coming up ("enzymes", "substrate")
    const low = {}; for(const f of facts) for(const w of (f.match(/\b[a-z][a-z-]{6,}\b/g)||[])) if(!/^(because|between|through|without|another|including|different|several|important|although|however|various|within|example|examples|specific|process|processes|between|during|students|structure|function|caused|related)$/.test(w)) low[w] = (low[w]||0) + 1;
    Object.entries(low).filter(([,n])=>n>=2).forEach(([w])=>bump(w, 2));
    const tw = String(title||"").toLowerCase();
    return [...m.values()].filter(x=>x.n>=2).sort((a,b)=>b.n-a.n || (tw.includes(b.w.toLowerCase()) ? -1 : 0)).slice(0, 14).map(x=>x.w);
  }

  // is this file a curriculum (units + topics + objectives), or just notes?
  function looksLikeCurriculum(text, name){
    if(/\b(ced|course and exam description|curriculum|syllabus|course outline|framework|scope and sequence|pacing guide|standards)\b/i.test(name||"")) return true;
    const t = String(text||"").slice(0, 400000);
    const topics = (t.match(/^\s*(?:topic|lesson)\s+\d{1,2}\.\d{1,2}\b/gim)||[]).length, units = new Set((t.match(/^\s*unit\s+\d{1,2}\b/gim)||[]).map(s=>s.trim().toLowerCase())).size;
    const labels = (t.match(/learning objective|essential knowledge|enduring understanding|historical development|students will be able to|swbat/gi)||[]).length;
    return labels >= 3 || topics >= 4 || (units >= 3 && labels >= 1) || /course and exam description/i.test(t.slice(0, 6000));
  }

  // ----- your own notes: find the topic each part of them is about -----
  const kw = (s)=> P.keyWords(s).filter(w=>w.length>=4).map(w=>w.replace(/(ing|ed|es|s)$/,""));
  // Each part of your notes goes to the topic it's about: a "3.2" in a heading wins, then key terms and title words.
  // Lines that don't say much on their own stay with the part they're in.
  function match(course, noteText, noteTitle){
    const p = P.parse(noteText), all = course.units.flatMap(u=>u.topics.map(t=>({u, t})));
    if(!all.length) return [];
    const idx = all.map(x=>({...x, titleW:new Set(kw(x.t.t)), body:new Set(kw([x.t.facts.join(" "), x.t.ex.join(" "), x.t.terms.join(" "), x.t.objs.join(" ")].join(" "))),
      phrases:x.t.ex.concat(x.t.terms).filter(w=>w.length>=5 && /[A-Za-z]{3}/.test(w)).map(w=>w.toLowerCase().replace(/\s*\(.*\)$/,""))}));
    const unitHint = (s)=>{ const m = String(s||"").match(/\b(?:unit|period|chapter|ch\.?|module)\s*(\d{1,2})\b/i); return m ? +m[1] : null; };
    const score = (txt, hint, wt)=>{
      const w = kw(txt), low = String(txt).toLowerCase(); let best = null, sc = 0, second = 0;
      for(const x of idx){
        if(hint!=null && x.u.n!==hint) continue;
        let s = 0; const seen = new Set();
        w.forEach(k=>{ if(seen.has(k)) return; seen.add(k); if(x.titleW.has(k)) s += wt; else if(x.body.has(k)) s += 1; });
        x.phrases.forEach(ph=>{ if(low.includes(ph)) s += 5; });
        if(s > sc){ second = sc; sc = s; best = x; } else if(s > second) second = s;
      }
      return {best, sc, sure: sc >= 5 && sc >= second * 1.5};
    };
    const fileUnit = unitHint(noteTitle), out = new Map();
    const put = (x, unit, head, line, card)=>{ const k = x ? x.t.n : "?"+(unit??""); if(!out.has(k)) out.set(k, {topic:x ? x.t.n : null, unit:x ? x.u.n : unit, head, pts:[], cards:[]}); const o = out.get(k); if(line && o.pts.length < 24 && !o.pts.includes(line)) o.pts.push(line); if(card) o.cards.push(card); };
    p.topics.forEach((nt, ti)=>{
      const num = (nt.t||"").match(/\b(\d{1,2})\.(\d{1,2})\b/), hint = unitHint(nt.t) ?? fileUnit;
      let sec = num ? idx.find(x=>x.t.n===`${+num[1]}.${+num[2]}`) : null;
      if(!sec){ const r = score(nt.t + "\n" + (nt.text||"").slice(0, 1500), hint, 3); sec = r.sc >= 4 ? r.best : null; }
      const cards = p.items.filter(it=>it.topic===ti && it.type==="card" && it.a && !it.auto);
      for(const raw of (nt.text||"").split("\n")){
        const line = clean(raw.replace(/^\s*(?:[-*•◦▪▸►‣–—§]|\d{1,2}[.)])\s+/,"")); if(line.length < 8) continue;
        let x = sec; if(!num){ const r = score(line, hint, 2); if(r.sure && (!sec || r.best!==sec)) x = sec = r.best; }
        const card = cards.find(c=>line.toLowerCase().startsWith(c.q.toLowerCase()));
        put(x, hint, nt.t, line, card && {q:card.q, a:card.a});
      }
    });
    return [...out.values()];
  }

  // ----- the study items for a topic (flashcards, fill in the blanks, explain-it questions) -----
  function items(tp, mine){
    const out = [];
    const esc = (s)=> s.replace(/[.*+?^${}()|[\]\\]/g,"\\$&");
    const factsTxt = tp.facts.slice(0, 4).join(" ");
    tp.objs.forEach(o=>out.push({type:"q", q:/[?.]$/.test(o) ? o : o + ".", a:factsTxt.length > 320 ? factsTxt.slice(0, 317).replace(/\s\S*$/,"")+"…" : factsTxt, topic:tp.n}));
    let cz = 0;
    for(const f of tp.facts){
      if(cz >= 8) break;
      const hit = tp.terms.filter(t=>t.length >= 4 && new RegExp("\\b"+esc(t)+"\\b").test(f) && !f.startsWith(t)).sort((a,b)=>b.length-a.length)[0]
        || (f.match(/\b(1[5-9][0-9]{2}|20[0-9]{2})\b/)||[])[0];
      if(!hit) continue;
      out.push({type:"cloze", q:f.replace(new RegExp("\\b"+esc(hit)+"\\b"), "_____"), a:hit, topic:tp.n}); cz++;
    }
    // common mistakes and worked examples: "Saying X. Actually Y." → what's wrong with X?
    const split = (x)=>{ const m = x.match(/^(.{12,}?[a-z0-9)”"²³%°][.?!])\s+(.{8,})$/i); return m ? [m[1], m[2]] : null; };
    (tp.miss||[]).forEach(m=>{ const p = split(m); if(p) out.push({type:"cloze", q:"What's the mix-up? " + p[0], a:p[1], topic:tp.n}); });
    (tp.work||[]).forEach(m=>{ const p = split(m); if(p && /\d|\?$|^Explain/.test(p[0])) out.push({type:"cloze", q:"Try it: " + p[0], a:p[1], topic:tp.n}); });
    // not many cards yet: finish the sentence ("Opportunity cost is _____")
    let more = out.filter(x=>x.type!=="q").length + (mine||[]).length;
    for(const f of tp.facts) for(const cl of f.split(/;\s+|(?<=[a-z0-9)’”][.])\s+(?=[A-Z])/)){
      if(more >= 6) break;
      const m = cl.match(/^(.{3,70}?\b(?:is|are|means|mean|says|uses|use|needs|need|shows|show|gives|give|comes? from|made|makes?|led to|builds?|lower|raises?|causes?|caused|tells?|happens?|measures?|asks?|has|have|covers?|adds?|starts?|ended|argued|wanted|splits?|moves?|equals|=))\s+(.{8,130}?)\.?$/);
      if(!m || m[2].split(" ").length < 2 || /^(them|you|it)\b/i.test(m[2]) || /^(it|they|this|these|that|he|she|and|but|so|if|when|then)\b/i.test(m[1]) || out.some(o=>o.q.replace("_____", o.a)===f && o.type==="cloze" && f===cl)) continue;
      out.push({type:"cloze", q:m[1].replace(/^[a-z](?=[a-z]* )/, c=>c.toUpperCase()) + " _____", a:m[2], topic:tp.n}); more++;
    }
    (mine||[]).forEach(c=>out.push({type:"card", q:c.q, a:c.a, topic:tp.n}));
    return out;
  }

  // which units a test covers: "Unit 3 test", "Units 4-5", "Period 6 quiz", or words from a unit's / topic's title
  function unitsFor(course, name, topics){
    const s = `${name||""} ${topics||""}`, ns = new Set(), all = course.units.map(u=>u.n);
    const rx = /\b(?:units?|periods?|chapters?|ch\.?|modules?|u)\s*(\d{1,2})((?:\s*(?:-|–|—|&|and|,|to|\+)\s*\d{1,2})*)/gi; let m;
    while((m = rx.exec(s))){
      const nums = [+m[1], ...(m[2].match(/\d{1,2}/g)||[]).map(Number)];
      if(/-|–|—|to/.test(m[2]) && nums.length===2) for(let k=nums[0]; k<=nums[1]; k++) ns.add(k); else nums.forEach(k=>ns.add(k));
    }
    let hit = [...ns].filter(n=>all.includes(n));
    if(hit.length) return hit.sort((a,b)=>a-b);
    // by name: "Seven Years War quiz" → the unit with that topic
    const w = kw(s).filter(x=>!/^(test|quiz|exam|unit|final|midterm|review|chapter|period|class|history)$/.test(x));
    if(w.length){
      let best = null, sc = 0;
      for(const u of course.units){ const uw = new Set(kw(u.t + " " + u.topics.map(t=>t.t).join(" "))); const s2 = w.filter(x=>uw.has(x)).length; if(s2 > sc){ sc = s2; best = u; } }
      if(best && sc >= Math.min(2, w.length)) return [best.n];
    }
    return [];
  }
  return {parse, looksLikeCurriculum, match, items, unitsFor, clean};
})();
