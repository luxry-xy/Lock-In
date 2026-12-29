// ===== Locked → the class library: ready-made curriculum for AP and common classes =====
// Add a class called "apush", "AP US History" or "AP U.S. History (Mr. Lee)" and Locked finds the right one here and fills in
// its units, notes, common mistakes and worked examples. It goes in as a normal source (plain text you can edit, reset or
// delete), so everything else in Locked works on it: notes, flashcards, tests, and the class chat.
// The words are in locked-library-data.js. Loaded after locked-course.js and before locked-classes.js.
const LockedLibrary = (()=>{
  const SAME = {i:"1", ii:"2", iii:"3", iv:"4", hist:"history", bio:"biology", chem:"chemistry", phys:"physics", env:"environmental", enviro:"environmental", gov:"government", govt:"government", lit:"literature",
    lang:"language", calc:"calculus", precalc:"precalculus", stats:"statistics", stat:"statistics", econ:"economics", psych:"psychology", geo:"geometry", alg:"algebra", span:"spanish", sci:"science", euro:"european"};
  // words that don't change which class it is
  const FILLER = new Set("honors honor hon h cp class course regular reg advanced adv accelerated acc gt gifted academic the of semester sem s1 s2 fall spring year yr a b".split(" "));
  const words = (s)=> String(s||"").toLowerCase().replace(/[’']/g,"").replace(/&/g," and ").replace(/\bu\.\s?s\.?(?=\s|$)/g,"us").replace(/[^a-z0-9]+/g," ").trim().split(" ").filter(Boolean).map(w=>SAME[w]||w);
  const key = (s)=> words(s).filter(w=>w!=="and").join(" ");

  let LIST = null;
  function list(){
    if(LIST) return LIST;
    LIST = [];
    let e = null, u = null, t = null;
    for(const l of LOCKED_LIBRARY.split("\n")){
      let m;
      if(l.startsWith("@@ ")){ e = {name:l.slice(3).trim(), alias:[], url:"", src:"", note:"", units:[]}; e.ap = /^AP /.test(e.name); u = t = null; LIST.push(e); }
      else if(!e || !l.trim()) continue;
      else if(!u && (m = l.match(/^(alias|url|src|note|copy) (.+)$/))){
        if(m[1]==="alias") e.alias = m[2].split(",").map(s=>s.trim()).filter(Boolean);
        else if(m[1]==="copy"){ const [from, w] = m[2].split("|").map(s=>s.trim()), b = LIST.find(x=>x.name===from), ws = (w||"").split(",");      // starts from another class (Calc BC = Calc AB + more)
          e.units = b.units.map((x,i)=>({...x, w:ws[i]||"", topics:x.topics.map(y=>({...y, miss:[...y.miss], work:[...y.work]}))})); }
        else e[m[1]] = m[2].trim();
      }
      else if((m = l.match(/^= (\d+) (.+?)(?:\s*\|\s*(\S+))?$/))){ u = e.units.find(x=>x.n===+m[1]); if(!u){ u = {n:+m[1], t:m[2], w:m[3]||"", topics:[]}; e.units.push(u); } t = null; }
      else if(l.startsWith("# ")){ m = l.slice(2).match(/^(\d+)\.(\d+) (.+)$/);
        const prev = u.topics[u.topics.length-1], n = m ? +m[2] : prev ? prev.k + 1 : 1;
        t = {k:n, n:`${u.n}.${n}`, t:m ? m[3] : l.slice(2), facts:[], ex:[], miss:[], work:[]}; u.topics.push(t); }
      else if(!t) continue;
      else if(l.startsWith("* ")) t.ex.push(...l.slice(2).split(",").map(s=>s.trim()));
      else if(l.startsWith("! ")) t.miss.push(l.slice(2));
      else if(l.startsWith("~ ")) t.work.push(l.slice(2));
      else t.facts.push(l.trim());
    }
    // a unit's mistakes and examples are listed together in the data: give each one to the topic it's about
    const bag = (s)=> (String(s).toLowerCase().match(/[a-zà-ÿ]{4,}/g)||[]).filter(w=>!/^(with|that|this|from|into|only|when|what|they|their|your|have|than|then|more|most|each|using|saying|mixing|thinking|both|does|doesn|isn|between|instead|forgetting|same|because)$/.test(w)).map(w=>w.replace(/(ing|ed|es|s)$/,""));
    for(const x of LIST) for(const un of x.units){ if(un.topics.length < 2) continue;
      const info = un.topics.map(y=>({y, tw:new Set(bag(y.t)), w:new Set(bag(y.facts.join(" ") + " " + y.ex.join(" ")))}));
      for(const k of ["miss","work"]){ const put = un.topics.map(()=>[]);
        un.topics.forEach((y, i)=>y[k].forEach(s=>{ let best = i, sc = 0; const w = [...new Set(bag(s))];
          info.forEach((f, j)=>{ const n = w.reduce((a, q)=>a + (f.tw.has(q) ? 2 : 0) + (f.w.has(q) ? 1 : 0), 0); if(n > sc || (n===sc && n && j===i)){ sc = n; best = j; } }); put[best].push(s); }));
        un.topics.forEach((y, i)=>{ y[k] = put[i]; }); } }
    LIST.forEach(x=>{ x.keys = new Set([x.name, ...x.alias].map(key)); });
    return LIST;
  }
  const get = (name)=> list().find(e=>e.name===name) || null;

  // the same class written out as a plain curriculum document (locked-course.js reads it, and you can edit it)
  function toText(e){
    const out = [];
    for(const u of e.units){
      out.push(`Unit ${u.n}: ${u.t}`); if(u.w) out.push(`Exam weighting: ${u.w}%`); out.push("");
      for(const t of u.topics){
        out.push(`Topic ${t.n} ${t.t}`, `Learning Objective: Explain “${t.t}” in your own words and give an example.`, "Essential Knowledge:", ...t.facts.map(f=>"- "+f));
        if(t.ex.length) out.push("Key terms: " + t.ex.join(", "));
        if(t.work.length) out.push("Worked example:", ...t.work.map(f=>"- "+f));
        if(t.miss.length) out.push("Common mistakes:", ...t.miss.map(f=>"- "+f));
        out.push("");
      }
    }
    return out.join("\n").trim();
  }

  // drop what doesn't matter: "Mr. Lee", "period 3", "honors"
  function core(name){
    const w = words(name).filter(x=>x!=="and"), out = [];
    for(let i=0; i<w.length; i++){
      if(/^(mr|mrs|ms|dr|prof)$/.test(w[i])){ i++; continue; }
      if(/^(period|per|block|semester|sem|room|rm)$/.test(w[i])){ if(/^\d+[a-z]*$/.test(w[i+1]||"")) i++; continue; }
      if(/^\d+(st|nd|rd|th)$/.test(w[i])) continue;
      out.push(w[i]);
    }
    return out;
  }
  const preAP = (w)=> w.some((x,i)=>x==="pre" && w[i+1]==="ap");
  const isAP = (w)=> w.includes("ap") && !preAP(w) || /^ap[a-z]{2,}/.test(w.join("")) && w.length===1;
  const other = (w)=> w.some(x=>/^(ib|de|dual|college|preap|hl|sl|aice|igcse)$/.test(x)) || preAP(w);
  function dist(a, b){ if(Math.abs(a.length-b.length) > 2) return 9; let p = [...Array(b.length+1).keys()];
    for(let i=1; i<=a.length; i++){ const q = [i]; for(let j=1; j<=b.length; j++) q[j] = Math.min(p[j]+1, q[j-1]+1, p[j-1] + (a[i-1]===b[j-1] ? 0 : 1)); p = q; } return p[b.length]; }
  // which library class a name means. sure = safe to add by itself; otherwise Locked asks first
  function match(name, keys){
    const w = core(name); if(!w.length) return null;
    const all = list(), full = w.join(" "), slim = w.filter(x=>!FILLER.has(x)).join(" ");
    for(const k of [full, slim]){ const e = k && all.find(e=>e.keys.has(k)); if(e) return {e, sure:!other(w)}; }
    const ap = isAP(w), num = w.filter(x=>/^\d+$/.test(x));
    // a typo ("AP Biolgy")
    if(slim.length >= 7){ let best = null, bd = 9; for(const e of all) if(e.ap===ap) for(const k of e.keys){ if(k.length < 7 || (k.match(/\d/g)||[]).join("")!==num.join("")) continue; const d = dist(slim, k); if(d < bd){ bd = d; best = e; } }
      if(best && bd <= (slim.length >= 10 ? 2 : 1)) return {e:best, sure:!other(w)}; }
    for(const k of String(keys||"").split(",")){ const kk = key(k); if(kk.length < 3) continue; const e = all.find(e=>e.keys.has(kk)); if(e && e.ap===ap) return {e, sure:!other(w)}; }
    // something close ("Art History" → AP Art History): only a suggestion
    let best = null, bs = 0;
    for(const e of all) for(const k of e.keys){ const a = k.split(" ").filter(x=>x!=="ap" && !FILLER.has(x)), b = slim.split(" ").filter(x=>x!=="ap"); if(!a.length || !b.length) continue;
      const same = a.filter(x=>b.includes(x)); if(!same.some(x=>!/^\d+$/.test(x))) continue;          // "Engineering 2" isn't "Algebra 2": a shared number doesn't count
      const hit = same.length, s = hit*2/(a.length+b.length) + (e.ap===ap ? .15 : 0); if(hit && s > bs){ bs = s; best = e; } }
    return best && bs >= .6 ? {e:best, sure:false} : null;
  }
  return {list, get, toText, match};
})();
