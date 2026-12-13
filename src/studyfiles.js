// ===== Study files: plans from a Claude chat (or anywhere) → Lock In =====
// Pick a folder once (Settings → Sync → Study files) or drop a file on the page. Lock In reads it when a tab opens
// and every 30 seconds while one is open, so when a file changes, Lock In changes with it.
//   test plans  → a test in Coming up + study sessions on your schedule (Test prep)
//   projects    → Projects, with steps, details and notes
//   task lists  → your tasks on their days
//   anything else → a note you can open (Notes card → From your files)
//   no header? Lock In guesses: "test/exam/quiz" + a date → a test, a to-do list or plan → a project,
//   and a club folder (Clubs/Robotics, Clubs/Debate) → one club in Coming up → Clubs, built from every file in it
// Re-reading a file keeps what you've already checked off. Deleting the file removes what it added (not the done parts).
// File format: see STUDY_FORMAT below (the "Copy instructions for Claude" button copies it).
const StudyFiles = (()=>{
  const DB = "lockin-files", EXTS = /\.(json|md|markdown|txt)$/i;
  let dirHandle = null, scanning = false, needsOk = false, timer = null;

  // ----- remember the folder between visits (the browser lets us keep the folder, not read it without your OK) -----
  const idb = ()=> new Promise((res, rej)=>{ const r = indexedDB.open(DB, 1); r.onupgradeneeded = ()=>r.result.createObjectStore("kv"); r.onsuccess = ()=>res(r.result); r.onerror = ()=>rej(r.error); });
  async function kv(key, val){
    const db = await idb();
    return new Promise((res, rej)=>{ const tx = db.transaction("kv", val===undefined ? "readonly" : "readwrite"), st = tx.objectStore("kv");
      const r = val===undefined ? st.get(key) : val===null ? st.delete(key) : st.put(val, key);
      r.onsuccess = ()=>res(r.result); r.onerror = ()=>rej(r.error); });
  }

  // ----- reading files -----
  const hashOf = (s)=>{ let h = 5381; for(let i=0;i<s.length;i++) h = ((h<<5) + h + s.charCodeAt(i)) | 0; return (h>>>0).toString(36); };
  const parseTime = (t)=>{ if(!t) return ""; const m = String(t).trim().match(/^(\d{1,2})(?::(\d{2}))?\s*(am|pm|a|p)?$/i); if(!m) return "";
    let h = +m[1], mi = +(m[2]||0); const ap = (m[3]||"").toLowerCase();
    if(ap.startsWith("p") && h < 12) h += 12; if(ap.startsWith("a") && h===12) h = 0;
    if(!ap && !m[2] && h < 7) h += 12;                                // "5" on its own means 5 pm
    return h < 24 && mi < 60 ? String(h).padStart(2,"0")+":"+String(mi).padStart(2,"0") : ""; };
  const parseDay = (d)=>{ if(!d) return ""; const s = String(d).trim();
    if(/^\d{4}-\d{2}-\d{2}$/.test(s)) return s;
    if(/^today$/i.test(s)) return logical().dk; if(/^tomorrow$/i.test(s)) return addDays(logical().dk, 1);
    const wd = ["sun","mon","tue","wed","thu","fri","sat"].indexOf(s.slice(0,3).toLowerCase());
    if(wd>=0 && /^[a-z]+\.?$/i.test(s)){ let k = logical().dk; for(let i=0;i<7;i++){ k = addDays(logical().dk, i); const [y,m,dd] = k.split("-").map(Number); if(new Date(y,m-1,dd).getDay()===wd) break; } return k; }
    const dt = parseLooseDate(s); return dt ? ymd(dt) : ""; };
  const mins = (v)=>{ if(v==null || v==="") return 0; const m = String(v).match(/(\d+(?:\.\d+)?)\s*(h|hr|hrs|hour|hours|m|min|mins|minutes)?/i); if(!m) return 0;
    return Math.round(+m[1] * (/^h/i.test(m[2]||"") ? 60 : 1)); };
  // "Active recall", "feynman", "flashcards"… → one of the techniques (or "your own")
  function techFrom(name){
    const t = String(name||"").toLowerCase(); if(!t) return "custom";
    const A = [["essay","essay"],["outline","outline"],["rubric","rubric"],["evidence","evidence"],["quote","evidence"],["worked example","worked"],["speak","produce"],["produc","produce"],["feynman","feynman"],["teach","feynman"],["blurt","blurt"],["flash","flash"],["leitner","flash"],["practice test","test"],["mock","test"],["timed","test"],
      ["practice question","practice"],["practice problem","practice"],["problems","practice"],["interleav","interleave"],["mistake","mistakes"],["correct","mistakes"],
      ["self-explan","selfexp"],["self explan","selfexp"],["why","elab"],["elaborat","elab"],["dual","dual"],["diagram","dual"],["concrete","examples"],["example","examples"],
      ["cornell","cornell"],["brain dump","map"],["topic map","map"],["map","map"],["recall","recall"],["retrieval","recall"],["quiz yourself","recall"],["light review","review"],["skim","review"],["review","review"]];
    for(const [k,v] of A) if(t.includes(k) && TECH[v]) return v;
    for(const [k,v] of Object.entries(TECH)) if(v.t && t.includes(v.t.toLowerCase())) return k;
    return "custom";
  }

  // "Jan 10 Build the base" → {date:"2027-01-10", rest:"Build the base"}
  function leadDate(rest){
    const mm = rest.match(/^(\d{4}-\d{2}-\d{2}|(?:mon|tue|wed|thu|fri|sat|sun)[a-z]*\.?,?\s+(?:[a-z]{3,9}\.?\s+\d{1,2}|\d{1,2}\/\d{1,2})|[a-z]{3,9}\.?\s+\d{1,2}(?:st|nd|rd|th)?|\d{1,2}\/\d{1,2}|today|tomorrow|(?:mon|tues|wednes|thurs|fri|satur|sun)day)\b[,:]?\s*/i);
    if(!mm) return {date:"", rest};
    const date = parseDay(mm[1].replace(/^(?:mon|tue|wed|thu|fri|sat|sun)[a-z]*\.?,?\s+(?=\S)/i, (x)=>/\d/.test(mm[1].slice(x.length)) ? "" : x));
    return date ? {date, rest:rest.slice(mm[0].length)} : {date:"", rest};
  }

  // ----- files with no header: Lock In reads them and works out what they are -----
  const PLAN_RE = /plan|to-?do|goals?|checklist|roadmap|project|steps|schedule/i;
  const SKIP_SEC = /idea|vocab|terms|glossar|tips|resource|links?\b|example|check-?in|tracker|log\b/i;
  const plain = (t)=> String(t).replace(/\*\*(.+?)\*\*/g,"$1").replace(/`([^`]+)`/g,"$1").trim();
  const cutColon = (h)=> h.split(/:\s/)[0].trim();
  const noParens = (h)=> h.replace(/\s*\([^)]*\)/g,"").trim();
  // a date written in the file: "**Conference date:** March 12", "Due: Jan 10", "write it here: ____" (still blank)
  function findDue(text){
    let date = "", label = "", slot = "";
    for(const raw of text.replace(/\r/g,"").split("\n")){
      if(/^\s*\|/.test(raw)) continue;
      const l = plain(raw).replace(/^\s*(?:[-*]\s+)?/, ""), m = l.match(/\b(?:([a-z]+)\s+)?(date|due|deadline)\b[^\n]*?:\s*([^:\n]*)$/i); if(!m) continue;
      const word = m[1] && !/^(the|your|a|my|its|this|get|of)$/i.test(m[1]) ? m[1][0].toUpperCase() + m[1].slice(1).toLowerCase() : "";
      const v = m[3].replace(/\([^)]*\)/g,"").replace(/[*_.]+$/,"").trim();
      if(!v || /_{3,}/.test(v)){ if(!slot) slot = word || "Event"; continue; }
      if(!/\d/.test(v) && !/^(today|tomorrow|(mon|tues|wednes|thurs|fri|satur|sun)day)$/i.test(v)) continue;
      const d = parseDay(v);
      if(d && d >= logical().dk && (!date || d < date)){ date = d; label = word; }
    }
    return {date, label, slot};
  }
  // "**6 weeks out:** Lock in your final design." → a step that many weeks before the big day
  function countdown(t){
    const l = plain(t); let m;
    if((m = l.match(/^(\d+)\s*(day|week|month)s?\s+(?:out|before|left|to go)\s*:\s*(.*)$/i))) return {back:+m[1] * ({day:1, week:7, month:30})[m[2].toLowerCase()], label:`${m[1]} ${m[2].toLowerCase()}${+m[1]>1?"s":""} out`, rest:m[3]};
    if((m = l.match(/^(final|last)\s+(week|day)\s*:\s*(.*)$/i))) return {back:m[2].toLowerCase()==="week" ? 7 : 1, label:`${m[1].toLowerCase()} ${m[2].toLowerCase()}`, rest:m[3]};
    return null;
  }
  // steps from Markdown: checkboxes are steps (indented ones are its checklist). In a plan with no checkboxes, each
  // section (## heading) is a step and its bullets are the checklist. Countdown lines get their own step.
  function mdSteps(text, file, fk, planFile){
    const hasChecks = /^[ \t]*[-*] \[( |x)\] /im.test(text);
    if(!hasChecks && !planFile) return [];
    const heads = [], out = []; let cur = null, sec = null;
    const secOf = ()=> heads.slice(1).filter(Boolean);
    for(const raw of text.replace(/\r/g,"").split("\n")){
      let m;
      if((m = raw.match(/^(#{1,4})\s+(.*)$/))){ heads.length = m[1].length; heads[m[1].length-1] = plain(m[2]); cur = null; sec = null; continue; }
      if(/^\s*\|/.test(raw) || !(m = raw.match(/^([ \t]*)[-*]\s+(?:\[( |x)\]\s+)?(.*)$/i))) continue;
      const ind = m[1].replace(/\t/g,"  ").length, box = m[2]!=null, done = (m[2]||"").toLowerCase()==="x", hs = secOf();
      if(hs.some(h=>SKIP_SEC.test(h))) continue;
      const where = hs.length ? `From ${file} · ${hs.map(noParens).join(" / ")}` : `From ${file}`;
      const cd = ind < 2 && countdown(m[3]);
      if(cd){ const [first, ...more] = cd.rest.split(/(?<=\.)\s+/);
        out.push({t:first.replace(/\.$/,"").replace(/^./, c=>c.toUpperCase()), cd:cd.back, cdLabel:cd.label, done, subs:[], notes:[cd.label[0].toUpperCase()+cd.label.slice(1)+".", ...more].join(" ") + " " + where, src:fk, ck:checkKey(m[3]), sec:"~"}); cur = null; continue; }
      if(hasChecks){
        if(ind < 2 && box){
          let {date, rest} = leadDate(plain(m[3])), notes = "", pm;
          rest = rest.replace(/:\s*$/,"");
          if((pm = rest.match(/^(.{3,}?)\s*\(([^)]+)\)$/))){ rest = pm[1]; notes = pm[2][0].toUpperCase() + pm[2].slice(1) + "."; }
          cur = {t:rest, date, done, subs:[], notes:(notes ? notes + " " : "") + where, src:fk, ck:checkKey(m[3]), sec:hs.join(" / ")}; out.push(cur);
        } else if(ind >= 2 && cur) cur.subs.push({t:plain(m[3]), done, ck:checkKey(m[3])});
        continue;
      }
      if(ind >= 2) continue;
      const {date, rest} = leadDate(plain(m[3]));
      if(date){ out.push({t:rest, date, done, subs:[], notes:where, src:fk, ck:checkKey(m[3]), sec:""}); sec = null; continue; }
      if(!hs.length) continue;
      if(!sec){ const name = hs.length===1 ? cutColon(hs[0]) : `${noParens(cutColon(hs[0]))}: ${cutColon(hs[hs.length-1])}`;
        const full = hs[hs.length-1];
        sec = {t:name, date:"", done:false, subs:[], notes:(full!==cutColon(full) ? full + ". " : "") + `From ${file}`, src:fk, ck:checkKey("#"+hs.join("/")), sec:hs.join(" / ")}; out.push(sec); }
      sec.subs.push({t:plain(m[3]), done, ck:checkKey(m[3])});
    }
    return out;
  }
  // give steps without a date one: a week apart per section ("Do first" this week, the next section the week after…),
  // "next year" sections in September, and countdown steps that many weeks before the big day
  function assignDates(steps, due, old){
    const today = logical().dk, secs = [];
    const nextSept = ()=>{ const d = logical().date; return `${d.getMonth() >= 8 ? d.getFullYear()+1 : d.getFullYear()}-09-01`; };
    for(const st of steps){
      const was = old[st.src+"|"+st.ck];
      if(st.cd!=null || st.date) continue;
      st.auto = true;
      if(was && was.date){ st.date = was.date; continue; }
      let i = secs.indexOf(st.sec); if(i<0){ secs.push(st.sec); i = secs.length-1; }
      let d = /next year/i.test(st.sec) ? nextSept() : addDays(today, 7*(i+1));
      if(due && d >= due) d = addDays(due, -1);
      st.date = d < today ? today : d;
    }
    const last = steps.map(s=>s.date).filter(Boolean).sort().pop() || today;
    for(const st of steps) if(st.cd!=null){
      if(due){ st.date = addDays(due, -st.cd); if(st.date < today) st.date = today; }
      else { const was = old[st.src+"|"+st.ck]; st.auto = true; st.date = was && was.date ? was.date : addDays(last, 7); st.t += ` (${st.cdLabel})`; }
    }
    steps.forEach((s,i)=>s.i = i);
    steps.sort((a,b)=> a.date<b.date ? -1 : a.date>b.date ? 1 : a.i-b.i);
    return steps;
  }
  // a file with no header: a test (it says test/exam/quiz and has a date), a project (a to-do list or plan), or a note
  function guess(fk, name, title, text){
    const base = name.replace(EXTS, ""), f = findDue(text), words = title + " " + base;
    if(/\b(test|exam|quiz|midterm|finals?)\b/i.test(words)){
      const td = parseLooseDate(title); const date = f.date || (td && !isNaN(td) ? ymd(td) : "");
      if(date){
        const tm = text.match(/^\s*(?:[-*]\s+)?(?:\*\*)?(?:topics?|on it|covers|units?|chapters?)(?:\*\*)?\s*:\s*(?:\*\*)?\s*(.+)$/im);
        const body = text.split("\n").filter(l=>/^\s*[-*]\s/.test(l) && !/^\s*[-*]\s+\[( |x)\]\s*$/i.test(l)).join("\n");
        const got = parse(base + ".md", `---\ntype: test\ntitle: ${title.replace(/\n/g," ")}\ndate: ${date}\ntopics: ${tm ? plain(tm[1]).replace(/\n/g," ") : ""}\n---\n${body}`);
        if(got[0] && got[0].type==="test") return got;
      }
    }
    const checks = (text.match(/^[ \t]*[-*] \[( |x)\] /gim) || []).length, isPlan = PLAN_RE.test(words);
    if(!(checks >= 3 || (checks && (isPlan || f.date)) || isPlan)) return null;
    const steps = assignDates(mdSteps(text, name, fk, isPlan), f.date, {});
    if(!steps.length) return null;
    const due = f.date || steps[steps.length-1].date;
    const p = normalize({type:"project", title, due, steps:steps.map(s=>({title:s.t, date:s.date, done:s.done, details:s.subs.map(x=>({title:x.t, done:x.done})), notes:s.notes, auto:s.auto}))}, base);
    if(!p) return null;
    if(!f.date) p.dueGuess = f.slot || true;
    return [p];
  }

  // ----- clubs: a folder like Clubs/Robotics becomes one club (Coming up → Clubs), made from every file inside it -----
  function clubOf(fk){
    if(!fk || !fk.startsWith("dir:")) return "";
    const parts = fk.slice(4).split("/"); if(parts.length < 2) return "";
    const folder = parts[parts.length-2]; if(/^clubs?$/i.test(folder)) return "";
    return /club/i.test(fk) || /club/i.test((dirHandle && dirHandle.name) || "") || /^[A-Z]{2,6}$/.test(folder) ? folder : "";
  }
  function syncClubs(){
    const groups = {};
    for(const n of state.fileNotes||[]){ const c = clubOf(n.fromFile); if(c) (groups[c] = groups[c] || []).push(n); }
    const olds = (state.projects||[]).filter(p=>p.club), before = JSON.stringify(olds), made = [];
    for(const [club, notes] of Object.entries(groups)){
      const o = olds.find(p=>p.name===club), old = {};
      if(o) o.steps.forEach(s=>{ old[s.src+"|"+s.ck] = s; (s.subs||[]).forEach(x=>{ old[s.src+"|"+s.ck+"|"+x.ck] = x; }); });
      let due = "", label = "", slot = "", slotFile = "", steps = [];
      const hasC = (n)=> /^[ \t]*[-*] \[( |x)\] /im.test(n.text) ? 0 : 1;
      for(const n of notes.slice().sort((a,b)=>hasC(a)-hasC(b) || a.name.localeCompare(b.name))){
        const f = findDue(n.text);
        if(f.date && (!due || f.date < due)){ due = f.date; label = f.label; }
        if(f.slot && !slot){ slot = f.slot; slotFile = n.name; }
        steps.push(...mdSteps(n.text, n.name, n.fromFile, PLAN_RE.test(n.name)));
      }
      if(!steps.length) continue;
      const fc = (fk)=> (state.fileChecks||{})[fk] || {};
      for(const st of steps){                          // checked in the file, or checked in Lock In before
        const was = old[st.src+"|"+st.ck];
        st.done = st.done || (was ? !!was.done : !!fc(st.src)[st.ck]);
        st.subs.forEach(x=>{ const w = old[st.src+"|"+st.ck+"|"+x.ck]; x.done = x.done || (w ? !!w.done : !!fc(st.src)[x.ck]); });
        if(st.subs.length && st.subs.every(x=>x.done)) st.done = true;
      }
      assignDates(steps, due, old);
      const last = steps[steps.length-1].date;
      made.push({id:"club" + hashOf(club), name:club, type:"other", kindName:"Club", club:true, fromFile:"club:"+club, subject:"Other",
        due: due || last, ...(due ? {dueLabel:label || "Event"} : {dueGuess:true, dueSlot:slot, dueFile:slotFile}),
        weekly:o ? o.weekly||0 : 0, weeklyLen:o ? o.weeklyLen||45 : 45,
        steps:steps.map(s=>{ const out = {t:s.t, date:s.date, done:s.done, src:s.src, ck:s.ck}; if(s.auto) out.auto = true;
          if(s.subs.length) out.subs = s.subs.map(x=>({t:x.t, done:x.done, ck:x.ck})); if(s.notes) out.notes = s.notes.trim(); return out; })});
    }
    if(JSON.stringify(made) === before) return false;
    olds.forEach(p=>{ if(!made.some(m=>m.id===p.id)) clearProjSessions(p.id); });
    state.projects = [...(state.projects||[]).filter(p=>!p.club), ...made];
    made.forEach(p=>{ const o = olds.find(x=>x.id===p.id); if(p.weekly && (!o || o.due!==p.due)) planProjSessions(p); });
    return true;
  }

  // markdown with a small header (front matter) between --- lines, or JSON. Anything else is a note.
  function parse(name, text, fk){
    const base = name.replace(EXTS, "");
    if(/\.json$/i.test(name)){
      try{ const j = JSON.parse(text); const list = Array.isArray(j) ? j : Array.isArray(j.items) ? j.items : [j];
        const out = list.map(x=>normalize(x, base)).filter(Boolean); if(out.length) return out; }catch(e){}
      return [{type:"note", title:base, text}];
    }
    const fm = text.match(/^﻿?---\s*\n([\s\S]*?)\n---\s*\n?([\s\S]*)$/);
    if(!fm){ const h = text.match(/^\uFEFF?\s*#\s+(.+)\n?/);                // a top "# Heading" becomes the title (not shown twice)
      if(fk!==undefined && !clubOf(fk)){ const g = guess(fk, name, h ? plain(h[1]) : base, text); if(g) return g; }
      return [{type:"note", title:h ? h[1].trim() : base, text:h ? text.slice(h[0].length).replace(/^\s*\n/,"") : text}]; }
    const head = {}; fm[1].split("\n").forEach(l=>{ const m = l.match(/^\s*([\w ]+?)\s*:\s*(.*)$/); if(m) head[m[1].toLowerCase().replace(/\s+/g,"_")] = m[2].trim().replace(/^["']|["']$/g,""); });
    const body = fm[2], type = (head.type||"").toLowerCase();
    // list lines: "- 2027-01-10 7pm 45m Active recall: ch 5", with "  - detail" lines under a step
    const lines = [], re = /^(\s*)[-*]\s+(?:\[( |x)\]\s+)?(.*)$/i;
    for(const raw of body.split("\n")){
      const m = raw.match(re); if(!m) { if(lines.length && raw.trim() && !/^#/.test(raw.trim())) lines[lines.length-1].extra = ((lines[lines.length-1].extra||"") + " " + raw.trim()).trim(); continue; }
      const indent = m[1].replace(/\t/g,"  ").length, done = (m[2]||"").toLowerCase()==="x";
      let {date, rest} = leadDate(m[3].trim()), time = "", len = 0, mm;
      if((mm = rest.match(/^(\d{1,2}(?::\d{2})?\s*(?:am|pm|a|p)?)(?:\s*[-–]\s*(\d{1,2}(?::\d{2})?\s*(?:am|pm|a|p)?))?\b[,:]?\s*/i)) && (/[:apm]/i.test(mm[1]) || mm[2])){
        time = parseTime(mm[1]); if(mm[2]){ const e = parseTime(mm[2]); if(time && e){ len = (hhmmToMin(e) - hhmmToMin(time) + 1440) % 1440; } } rest = rest.slice(mm[0].length); }
      if((mm = rest.match(/^\(?(\d+(?:\.\d+)?\s*(?:h|hr|hrs|hours?|m|min|mins|minutes))\)?[,:]?\s+/i))){ len = mins(mm[1]); rest = rest.slice(mm[0].length); }
      if(!len && (mm = rest.match(/\s*\((\d+(?:\.\d+)?\s*(?:h|hr|hrs|hours?|m|min|mins|minutes))\)\s*$/i))){ len = mins(mm[1]); rest = rest.slice(0, -mm[0].length); }
      lines.push({indent, done, date, time, len, text:rest.trim()});
    }
    const top = lines.filter(l=>l.indent < 2), subsOf = (l)=>{ const i = lines.indexOf(l), out = []; for(let k=i+1; k<lines.length && lines[k].indent>=2; k++) out.push(lines[k]); return out; };
    const title = head.title || head.test || head.name || head.project || base;
    if(type==="test" || head.test) return [normalize({type:"test", title, date:head.date||head.test_date, topics:head.topics||head.on||"",
      sessions: top.map(l=>{ const [tech, ...note] = l.text.split(/:\s+/); let k = techFrom(tech);
        // "Redo quiz 3 problems" isn't a technique name: keep your words as written
        if(!note.length && k!=="custom" && tech.trim().toLowerCase() !== TECH[k].t.toLowerCase() && tech.trim().split(/\s+/).length > 2) k = "custom";
        return {date:l.date, time:l.time, minutes:l.len, technique: k==="custom" ? "" : tech, note: k==="custom" ? l.text : note.join(": ") || (l.extra||""), done:l.done}; })}, base)];
    if(type==="project") return [normalize({type:"project", title, due:head.due||head.date, kind:head.kind||"", weekly:head.weekly||head.sessions_per_week, minutes:head.minutes||head.session_length,
      steps: top.map(l=>({title:l.text, date:l.date, done:l.done, details:subsOf(l).filter(s=>!/^notes?:/i.test(s.text)).map(s=>({title:s.text, done:s.done})),
        notes:[...subsOf(l).filter(s=>/^notes?:/i.test(s.text)).map(s=>s.text.replace(/^notes?:\s*/i,"")), l.extra||""].filter(Boolean).join(" ")}))}, base)];
    if(type==="tasks" || type==="task list" || type==="todo") return [normalize({type:"tasks", title, date:head.date, tasks: top.map(l=>({title:l.text, date:l.date, time:l.time, minutes:l.len, done:l.done, class:head.class||""}))}, base)];
    return [{type:"note", title, text:body.trim() || text}];
  }
  function normalize(x, base){
    if(!x || typeof x!=="object") return null;
    const type = String(x.type||"").toLowerCase().replace(/s$/,"").replace("task list","task");
    if(type==="test"){ const date = parseDay(x.date || x.test_date || x.when); if(!date) return null;
      return {type:"test", title:String(x.title || x.test || x.name || base), date, topics:String(x.topics||x.on||""),
        sessions:(x.sessions||x.plan||[]).map(s=>({date:parseDay(s.date||s.day), time:parseTime(s.time||s.at), len:mins(s.minutes||s.length||s.duration),
          tech:techFrom(s.technique||s.method||s.title), note:String(s.note||s.notes||s.focus||(techFrom(s.technique||s.method||s.title)==="custom" ? (s.title||s.technique||"") : "")), done:!!s.done})).filter(s=>s.date)}; }
    if(type==="project"){ const due = parseDay(x.due || x.date); if(!due) return null;
      return {type:"project", title:String(x.title||x.name||base), due, kind:String(x.kind||""), weekly:Math.min(3, +x.weekly || +x.sessions_per_week || 0), len:mins(x.minutes||x.session_length)||45,
        steps:(x.steps||[]).map(s=>({t:String(s.title||s.name||s.step||""), date:parseDay(s.date||s.due)||due, done:!!s.done,
          subs:(s.details||s.checklist||s.subtasks||[]).map(d=>typeof d==="string" ? {t:d, done:false} : {t:String(d.title||d.text||""), done:!!d.done}).filter(d=>d.t),
          notes:String(s.notes||s.note||""), ...(s.auto ? {auto:true} : {})})).filter(s=>s.t)}; }
    if(type==="task" || type==="todo"){ const def = parseDay(x.date);
      return {type:"tasks", title:String(x.title||base), tasks:(x.tasks||x.items||[]).map(t=>typeof t==="string" ? {t, date:def||logical().dk} :
        ({t:String(t.title||t.text||t.task||""), date:parseDay(t.date||t.day)||def||logical().dk, time:parseTime(t.time||t.at), len:mins(t.minutes||t.length||t.duration), done:!!t.done, subj:String(t.class||t.subject||""), desc:String(t.description||t.notes||"")})).filter(t=>t.t)}; }
    if(type==="note") return {type:"note", title:String(x.title||base), text:String(x.text||x.body||x.content||"")};
    return null;
  }

  // ----- putting a file's plans into Lock In (and taking them out again) -----
  function removeFrom(fk, keepDone){
    const doneT = state.tasks.filter(t=>t.fromFile===fk && t.done);
    state.tasks = state.tasks.filter(t=>t.fromFile!==fk || (keepDone && t.done));
    const projDone = {}; (state.projects||[]).filter(p=>p.fromFile===fk).forEach(p=>p.steps.forEach(st=>{ projDone[p.name+"|"+st.t] = {done:st.done, date:st.date, subs:Object.fromEntries((st.subs||[]).map(x=>[x.t, x.done]))}; }));
    (state.projects||[]).filter(p=>p.fromFile===fk).forEach(p=>clearProjSessions(p.id));
    state.projects = (state.projects||[]).filter(p=>p.fromFile!==fk);
    const tests = (state.dueItems||[]).filter(d=>d.fromFile===fk).map(d=>"l|"+d.id);
    state.dueItems = (state.dueItems||[]).filter(d=>d.fromFile!==fk);
    tests.forEach(u=>{ if(state.prepPlans) delete state.prepPlans[u]; });
    state.fileNotes = (state.fileNotes||[]).filter(n=>n.fromFile!==fk);
    return {doneT, projDone};
  }
  function apply(fk, name, plans){
    const {doneT, projDone} = removeFrom(fk, false);
    const wasDone = (t)=> doneT.some(d=>d.text===t.text && d.date===t.date);
    const count = {test:0, sessions:0, project:0, tasks:0, note:0};
    plans.forEach((p, n)=>{
      const id = "f" + hashOf(fk + "|" + n + "|" + p.type + "|" + p.title);
      if(p.type==="test"){
        let title = p.title; if(!isTestTitle(title)) title += " test";
        state.dueItems = [...(state.dueItems||[]), {id, title, date:p.date, time:"", desc:p.topics ? "On it: "+p.topics : "", synced:true, fromFile:fk}];
        const uid = "l|"+id, nameShown = cleanTitle(title); count.test++;
        state.prepPlans = {...(state.prepPlans||{}), [uid]:{topics:p.topics, fromFile:fk}};
        for(const s of p.sessions.sort((a,b)=>a.date<b.date?-1:1)){
          const tech = TECH[s.tech] || TECH.custom, len = s.len || tech.len || 30;
          const t = {id:"f"+hashOf(uid+s.date+s.tech+s.note+s.time), text:`${s.tech==="custom" ? (s.note || "Study") : tech.t}: ${nameShown}`,
            desc:[s.tech!=="custom" && s.note, s.tech==="custom" ? "" : tech.how, p.topics && "On it: "+p.topics].filter(Boolean).join(" · "),
            subject:detectSubject(title), date:s.date, done:false, from:null, to:null, recoUid:uid, prepFor:uid, prepTech:s.tech, prepNote:s.note, fixedTime:s.time, fromFile:fk};
          t.done = s.done || wasDone(t);
          placeTask(t, s.time, len); state.tasks.push(t); count.sessions++;
        }
      } else if(p.type==="project"){
        const pr = {id, name:p.title, type:"other", kindName:p.kind, due:p.due, weekly:p.weekly, weeklyLen:p.len, subject:detectSubject(p.title), fromFile:fk, ...(p.dueGuess ? {dueGuess:true, dueSlot:p.dueGuess===true ? "" : p.dueGuess, dueFile:name} : {}),
          steps:p.steps.map((st,i)=>({...st, i})).sort((a,b)=>a.date<b.date?-1:a.date>b.date?1:a.i-b.i).map(st=>{ const was = projDone[p.title+"|"+st.t];
            return {t:st.t, date:st.auto && was && was.date ? was.date : st.date, ...(st.auto ? {auto:true} : {}), done:st.done || !!(was && was.done), ...(st.subs.length ? {subs:st.subs.map(x=>({t:x.t, done:x.done || !!(was && was.subs[x.t])}))} : {}), ...(st.notes ? {notes:st.notes} : {})}; })};
        state.projects = [...(state.projects||[]), pr]; planProjSessions(pr); count.project++;
      } else if(p.type==="tasks"){
        for(const x of p.tasks){
          const t = {id:"f"+hashOf(fk+x.t+x.date+x.time), text:x.t, desc:x.desc||"", subject:x.subj || detectSubject(x.t), date:x.date, done:false, from:null, to:null, fromFile:fk};
          t.done = x.done || wasDone(t);
          if(x.time) placeTask(t, x.time, x.len || 30); state.tasks.push(t); count.tasks++;
        }
      } else {
        const folder = fk.startsWith("dir:") ? fk.slice(4).split("/").slice(0, -1).join(" / ") : "";
        state.fileNotes = [...(state.fileNotes||[]), {id, title:p.title, text:String(p.text).slice(0, 20000), name, folder, fromFile:fk, at:Date.now()}]; count.note++;
      }
    });
    return count;
  }
  function placeTask(t, time, len){
    if(time){ let s = dayMin(hhmmToMin(time)), hit;
      while((hit = state.tasks.find(o=>o.date===t.date && o.from!=null && s < o.to && s+len > o.from))) s = hit.to;
      t.from = s; t.to = s + len; }
    else { const slot = findSlotOn(t.date, len); if(slot){ t.from = slot.s; t.to = slot.e; } }
  }
  const saveAll = async ()=>{ syncClubs(); for(const k of ["tasks","dueItems","projects","prepPlans","fileNotes","fileSeen","fileHidden"]) await save(k); renderAll(); renderFileNotes(); };
  const describe = (c)=> [c.test && `${c.test} test${c.test>1?"s":""} (${c.sessions} study session${c.sessions===1?"":"s"})`, c.project && `${c.project} project${c.project>1?"s":""}`,
    c.tasks && `${c.tasks} task${c.tasks>1?"s":""}`, c.note && `${c.note} note${c.note>1?"s":""}`].filter(Boolean).join(", ") || "nothing it could use";

  // take one file out of Lock In (its note, and any test, project or tasks it made). A file in your folder stays
  // there, Lock In just skips it from now on (Settings → Study files → bring it back). Undo puts it all back.
  async function removeFile(fk, title, quiet){
    const keep = {fileNotes:state.fileNotes, fileSeen:{...(state.fileSeen||{})}, fileHidden:{...(state.fileHidden||{})}, projects:state.projects, tasks:state.tasks, dueItems:state.dueItems, prepPlans:state.prepPlans};
    const note = (state.fileNotes||[]).find(n=>n.fromFile===fk), name = (state.fileSeen||{})[fk]?.name || (note && note.name) || fk.split("/").pop();
    if(fk.startsWith("drop:") && note){ try{ if(!(await kv("t:"+fk))) await kv("t:"+fk, note.text); }catch(e){} }    // so you can switch it back on
    removeFrom(fk, false); if(state.fileSeen) delete state.fileSeen[fk];
    state.fileHidden = {...(state.fileHidden||{}), [fk]:{name, title:title || (note && note.title) || name}};
    if(document.querySelector(".note-sheet")) closeSheet();
    await saveAll(); showState();
    if(!quiet) toast(`Turned off “${esc(title || name)}”`, fk.startsWith("dir:") ? "The file stays in your folder. Turn it back on in Settings → Study files." : "Turn it back on in Settings → Study files.",
      async ()=>{ Object.assign(state, keep); await saveAll(); showState(); });
  }
  async function turnOn(fk, noScan){
    const h = (state.fileHidden||{})[fk]; if(!h) return;
    const hid = {...state.fileHidden}; delete hid[fk]; state.fileHidden = hid;
    if(fk.startsWith("drop:")){ let text = null; try{ text = await kv("t:"+fk); }catch(e){}
      if(text){ await importText(fk, (h && h.name) || fk.slice(5), text, true); state.fileSeen = {...(state.fileSeen||{}), [fk]:{mod:Date.now(), name:(h && h.name) || fk.slice(5)}}; }
      else toast("Add the file again", "Lock In doesn't have a copy of it anymore. Drop it on the page to turn it back on.");
      await saveAll(); showState(); return; }
    await saveAll(); showState(); if(!noScan) scan(true);
  }

  // one file (from the folder or dropped on the page)
  async function importText(fk, name, text, quiet){
    const plans = parse(name, text, fk), c = apply(fk, name, plans);
    if(!quiet){ await saveAll(); toast(`Added “${name}”`, `Lock In found ${describe(c)}.`, async ()=>{ removeFrom(fk, false); delete state.fileSeen[fk]; await saveAll(); }); }
    return c;
  }
  async function importFiles(files){
    state.fileSeen = state.fileSeen || {};
    let total = {test:0, sessions:0, project:0, tasks:0, note:0}, n = 0;
    for(const f of files){ if(!EXTS.test(f.name) || f.size > 400000) continue;
      const fk = "drop:" + f.name, text = await f.text(), c = await importText(fk, f.name, text, true); state.fileSeen[fk] = {mod:f.lastModified, name:f.name};
      if(state.fileHidden && state.fileHidden[fk]){ const h = {...state.fileHidden}; delete h[fk]; state.fileHidden = h; }
      try{ await kv("t:"+fk, text); }catch(e){}
      for(const k in c) total[k] += c[k]; n++; }
    if(!n) return toast("Lock In can't read that", "Drop a .md, .txt or .json file.");
    await saveAll(); toast(n===1 ? `Added “${files[0].name}”` : `Added ${n} files`, `Lock In found ${describe(total)}.`);
  }

  // the folder: read what changed, drop what's gone
  async function scan(manual){
    if(!dirHandle || scanning) return;
    scanning = true;
    try{
      const perm = await dirHandle.queryPermission({mode:"read"});
      if(perm!=="granted"){ needsOk = true; showState(); if(manual) await askOk(); scanning = false; return; }
      needsOk = false; state.fileSeen = state.fileSeen || {};
      const seen = new Set(), changed = [];
      async function walk(dir, path, depth){
        for await (const [nm, h] of dir.entries()){
          if(nm.startsWith(".")) continue;
          if(h.kind==="directory"){ if(depth < 2) await walk(h, path + nm + "/", depth+1); continue; }
          if(!EXTS.test(nm)) continue;
          const fk = "dir:" + path + nm; if((state.fileHidden||{})[fk]) continue; seen.add(fk);
          const f = await h.getFile(); if(f.size > 400000) continue;
          const old = state.fileSeen[fk];
          if(!old || old.mod !== f.lastModified) changed.push({fk, f, nm});
        }
      }
      await walk(dirHandle, "", 0);
      const gone = Object.keys(state.fileSeen).filter(k=>k.startsWith("dir:") && !seen.has(k));
      for(const {fk, f, nm} of changed){ await importText(fk, nm, await f.text(), true); state.fileSeen[fk] = {mod:f.lastModified, name:nm}; }
      for(const fk of gone){ removeFrom(fk, true); delete state.fileSeen[fk]; }
      if(changed.length || gone.length){ await saveAll();
        if(manual || changed.length) toast(changed.length ? `Updated from “${dirHandle.name}”` : `Removed from “${dirHandle.name}”`,
          changed.length ? changed.map(c=>esc(c.nm)).slice(0,3).join(", ") + (changed.length>3 ? ` and ${changed.length-3} more` : "") : `${gone.length} file${gone.length>1?"s":""} no longer in the folder`); }
      else if(manual) toast("All up to date", `Nothing new in “${esc(dirHandle.name)}”.`);
      state.filesAt = Date.now();
    }catch(e){ if(manual) toast("Couldn't read the folder", esc(String(e.message||e))); }
    scanning = false; showState();
  }
  async function askOk(){
    if(!dirHandle) return;
    try{ const p = await dirHandle.requestPermission({mode:"read"}); if(p==="granted"){ needsOk = false; showState(); scan(); } }catch(e){}
  }
  async function choose(){
    if(!window.showDirectoryPicker) return toast("This browser can't open folders", "Drop files onto the page instead.");
    try{ const h = await window.showDirectoryPicker({id:"lockin-study", mode:"read"});
      dirHandle = h; await kv("dir", h); state.fileSeen = Object.fromEntries(Object.entries(state.fileSeen||{}).filter(([k])=>!k.startsWith("dir:")));
      needsOk = false; showState(); await scan(true);
    }catch(e){ /* closed the picker */ }
  }
  async function disconnect(){
    for(const fk of Object.keys(state.fileSeen||{})) if(fk.startsWith("dir:")){ removeFrom(fk, true); delete state.fileSeen[fk]; }
    dirHandle = null; await kv("dir", null); await saveAll(); showState();
    toast("Folder disconnected", "What it added is gone. Anything you checked off stays.");
  }
  function showState(){
    const el = document.getElementById("filesState"); if(!el) return;
    const hid = Object.keys(state.fileHidden||{}).length;
    renderFilesList();
    el.innerHTML = (hid ? `<span class="fn-hid">${hid} file${hid>1?"s":""} off · <a href="#" id="filesUnhide">turn ${hid>1?"them all":"it"} back on</a></span><br>` : "") + (dirHandle
      ? `<b>${esc(dirHandle.name)}</b> · ${needsOk ? `<a href="#" id="filesOk">Allow Lock In to read it</a>` : `${Object.keys(state.fileSeen||{}).filter(k=>k.startsWith("dir:")).length} files · checked ${state.filesAt ? mailAgo(state.filesAt) : "—"}`}`
      : "No folder yet.");
    const ok = document.getElementById("filesOk"); if(ok) ok.onclick = (e)=>{ e.preventDefault(); askOk(); };
    document.getElementById("filesPick").textContent = dirHandle ? "Choose a different folder" : "Choose a folder";
    document.getElementById("filesCheck").hidden = !dirHandle; document.getElementById("filesOff").hidden = !dirHandle;
    const chip = document.getElementById("filesChip");
    if(chip){ chip.hidden = !(dirHandle && needsOk); }
  }

  // ----- notes from files -----
  // checkboxes in a note: "- [ ] thing". Your checks are kept in Lock In (the file is only read, never changed).
  const checkKey = (txt)=> txt.trim().toLowerCase().replace(/\s+/g," ").slice(0, 120);
  // the club's steps for one file, by check: tick it in the note or in the club and it's ticked in both
  function clubChecks(n){
    const c = clubOf(n.fromFile), p = c && (state.projects||[]).find(x=>x.club && x.name===c), out = {};
    if(p) p.steps.forEach(s=>{ if(s.src!==n.fromFile) return; out[s.ck] = s; (s.subs||[]).forEach(x=>{ out[x.ck] = x; }); });
    return out;
  }
  function checksOf(n){
    const own = (state.fileChecks||{})[n.fromFile] || {}, club = clubChecks(n), out = [];
    for(const m of n.text.matchAll(/^[ \t]*[-*] \[( |x)\] (.*)$/gim)){ const k = checkKey(m[2]);
      out.push({k, done: k in club ? !!club[k].done : k in own ? own[k] : m[1].toLowerCase()==="x"}); }
    return out;
  }
  // the group a file shows under: its folder (Clubs / Robotics…), your folder's name for files at the top, or "Added files"
  function groupOf(fk){
    if(!fk.startsWith("dir:")) return "Added files";
    const parts = fk.slice(4).split("/").slice(0, -1);
    return parts.length ? parts.join(" / ") : (dirHandle ? dirHandle.name : "Your folder");
  }
  // Settings → Study files: every file with an on/off switch, and a "Show in Notes" choice for each folder
  function renderFilesList(){
    const box = document.getElementById("filesList"); if(!box) return;
    const seen = state.fileSeen || {}, hid = state.fileHidden || {}, off = state.fileGroupsOff || {};
    const what = (fk)=> (state.dueItems||[]).some(d=>d.fromFile===fk) ? "Test" : (state.projects||[]).some(p=>p.fromFile===fk) ? "Project"
      : state.tasks.some(t=>t.fromFile===fk) ? "Tasks" : clubOf(fk) ? "Club" : "Note";
    const all = [...Object.keys(seen).map(fk=>{ const n = (state.fileNotes||[]).find(x=>x.fromFile===fk); return {fk, on:true, name:seen[fk].name || fk.split("/").pop(), title:n ? n.title : (seen[fk].name||"").replace(EXTS,""), kind:what(fk)}; }),
      ...Object.keys(hid).filter(fk=>!(fk in seen)).map(fk=>{ const h = hid[fk] === true ? {} : hid[fk]; return {fk, on:false, name:h.name || fk.split("/").pop(), title:h.title || (h.name || fk.split("/").pop()).replace(EXTS,""), kind:"Off"}; })];
    if(!all.length){ box.innerHTML = ""; return; }
    const groups = {}; all.forEach(f=>{ const g = groupOf(f.fk); (groups[g] = groups[g] || []).push(f); });
    const names = Object.keys(groups).sort((a,b)=> (a.includes("/")-b.includes("/")) || a.localeCompare(b));
    box.innerHTML = `<div class="fl-h">Your files <span class="muted">— switch a file off and Lock In ignores it (the file itself isn't touched). Uncheck “Show in Notes” to keep a folder out of the Notes card.</span></div>`
      + names.map(g=>`<div class="fl-g"><div class="fl-gh"><b>${esc(g)}</b><span class="mg-n">${groups[g].filter(f=>f.on).length}/${groups[g].length}</span>
          <label class="fl-show"><input type="checkbox" class="fl-notes" data-g="${esc(g)}" ${off[g] ? "" : "checked"}> Show in Notes</label></div>
        ${groups[g].sort((a,b)=>a.title.localeCompare(b.title)).map(f=>`<label class="fl-f ${f.on ? "" : "off"}"><input type="checkbox" class="sw fl-on" data-fk="${esc(f.fk)}" ${f.on ? "checked" : ""}>
          <span class="fl-t">${esc(f.title)}</span><span class="fl-k">${f.on ? f.kind : "Off"}</span></label>`).join("")}</div>`).join("");
  }
  function renderFileNotes(){
    const box = document.getElementById("fileNotes"); if(!box) return;
    const off = state.fileGroupsOff || {}, ns = (state.fileNotes||[]).filter(n=>!off[groupOf(n.fromFile)]);
    if(!ns.length){ box.innerHTML = ""; return; }
    const groups = {};
    ns.forEach(n=>{ const g = groupOf(n.fromFile); (groups[g] = groups[g] || []).push(n); });
    const icon = `<svg viewBox="0 0 24 24"><path d="M6 3.5h8l4 4v13H6z"/><path d="M14 3.5v4h4M9 12h6M9 16h4"/></svg>`;
    const item = (n)=>{ const c = checksOf(n), d = c.filter(x=>x.done).length;
      return `<div class="fn-row"><button class="fn-it" data-id="${esc(n.id)}">${icon}<span>${esc(n.title)}</span>${c.length ? `<em class="fn-prog ${d===c.length?"all":""}">${d}/${c.length}</em>` : ""}</button>`
        + `<button class="fn-rm" data-id="${esc(n.id)}" title="Turn off (Lock In ignores this file)" aria-label="Turn off ${esc(n.title)}"><svg viewBox="0 0 24 24"><path d="M6 6l12 12M18 6L6 18"/></svg></button></div>`; };
    const names = Object.keys(groups).sort((a,b)=> (a.includes("/")-b.includes("/")) || a.localeCompare(b));
    box.innerHTML = `<div class="fn-h">From your files</div>` + names.map(g=>{
      const open = (state.fileOpen||{})[g] ?? (names.length < 3);
      return `<div class="fn-g ${open?"open":""}" data-g="${esc(g)}"><button class="fn-gh">${esc(g)}<span class="mg-n">${groups[g].length}</span><svg viewBox="0 0 24 24"><path d="M6 9l6 6 6-6"/></svg></button>
        <div class="fn-gb"><div>${groups[g].sort((a,b)=>a.title.localeCompare(b.title)).map(item).join("")}</div></div></div>`;
    }).join("");
  }
  // a small Markdown reader: headings, bold/italic/code, bullets, checkboxes (tappable) and tables
  const inline = (t)=> esc(t).replace(/\*\*(.+?)\*\*/g,"<b>$1</b>").replace(/(^|[^*\w])\*(?!\s)(.+?)\*(?!\w)/g,"$1<i>$2</i>").replace(/(^|[^\w])_(?!\s)(.+?)_(?!\w)/g,"$1<i>$2</i>").replace(/`([^`]+)`/g,"<code>$1</code>");
  function md(text, checks){
    const L = text.replace(/\r/g,"").split("\n"), out = []; let ci = 0, para = [];
    const flush = ()=>{ if(para.length){ out.push(`<p>${para.map(inline).join("<br>")}</p>`); para = []; } };
    for(let i=0; i<L.length; i++){
      const l = L[i];
      if(/^\s*\|.*\|\s*$/.test(l) && /^\s*\|?\s*:?-{2,}/.test(L[i+1]||"")){
        flush(); const row = (x)=> x.trim().replace(/^\||\|$/g,"").split("|").map(c=>c.trim());
        const head = row(l); i += 2; const body = [];
        while(i < L.length && /^\s*\|/.test(L[i])){ body.push(row(L[i])); i++; } i--;
        out.push(`<div class="fn-table"><table><thead><tr>${head.map(c=>`<th>${inline(c)}</th>`).join("")}</tr></thead><tbody>${body.filter(r=>r.some(c=>c)).map(r=>`<tr>${r.map(c=>`<td>${inline(c)}</td>`).join("")}</tr>`).join("")}</tbody></table></div>`);
        continue;
      }
      let m;
      if((m = l.match(/^(#{1,4})\s+(.*)$/))){ flush(); const n = Math.min(4, m[1].length + 1); out.push(`<h${n}>${inline(m[2])}</h${n}>`); continue; }
      if((m = l.match(/^([ \t]*)[-*] \[( |x)\] (.*)$/i))){ flush(); const c = checks[ci++] || {done:false};
        out.push(`<label class="fn-li fn-chk ${c.done?"done":""}" style="margin-left:${m[1].replace(/\t/g,"  ").length*9}px"><input type="checkbox" data-k="${esc(c.k||"")}" ${c.done?"checked":""}><span>${inline(m[3])}</span></label>`); continue; }
      if((m = l.match(/^([ \t]*)(?:[-*]|\d+\.) (.*)$/))){ flush(); out.push(`<div class="fn-li" style="margin-left:${m[1].replace(/\t/g,"  ").length*9}px"><span class="fn-b">•</span><span>${inline(m[2])}</span></div>`); continue; }
      if(/^\s*(---|\*\*\*)\s*$/.test(l)){ flush(); out.push("<hr>"); continue; }
      if(!l.trim()){ flush(); continue; }
      para.push(l.trim());
    }
    flush(); return out.join("");
  }
  function openNote(id){
    const n = (state.fileNotes||[]).find(x=>x.id===id); if(!n) return;
    const checks = checksOf(n);
    const prog = ()=>{ const c = checksOf(n), d = c.filter(x=>x.done).length; return c.length ? `${d} of ${c.length} done` : ""; };
    const sh = openSheet(`<div class="sh-head"><div><div class="sh-kick">${esc(n.folder ? n.folder + " · " : "")}${esc(n.name)}</div><div class="sh-title">${esc(n.title)}</div>${checks.length ? `<div class="sh-sub fn-sp">${prog()}</div>` : ""}</div><button type="button" class="sh-x" title="Close">✕</button></div>
      <div class="fn-body">${md(n.text, checks)}</div><div class="fn-foot"><span class="small muted">${checks.length ? "Your checks are saved in Lock In. The file itself doesn't change." : ""}</span><button type="button" class="ghost mini sh-danger fn-del">Turn this file off</button></div>`, "note-sheet");
    sh.addEventListener("click", e=>{ if(e.target.closest(".sh-x")) closeSheet(); if(e.target.closest(".fn-del")) removeFile(n.fromFile, n.title); });
    sh.addEventListener("change", async e=>{
      const cb = e.target.closest(".fn-chk input"); if(!cb) return;
      state.fileChecks = state.fileChecks || {}; state.fileChecks[n.fromFile] = {...(state.fileChecks[n.fromFile]||{}), [cb.dataset.k]: cb.checked};
      cb.closest(".fn-chk").classList.toggle("done", cb.checked);
      const cs = clubChecks(n)[cb.dataset.k]; if(cs){ cs.done = cb.checked;
        const cp = (state.projects||[]).find(x=>x.club && x.name===clubOf(n.fromFile));
        if(cp) cp.steps.forEach(st=>{ if((st.subs||[]).includes(cs)) st.done = st.subs.every(x=>x.done); else if(st===cs && st.subs) st.subs.forEach(x=>{ x.done = cb.checked; }); });
        await save("projects"); sh.querySelector(".fn-body").innerHTML = md(n.text, checksOf(n)); if(typeof renderPrep==="function") renderPrep(); }
      const sp = sh.querySelector(".fn-sp"); if(sp) sp.textContent = prog();
      await save("fileChecks"); renderFileNotes();
    });
  }
  document.addEventListener("click", e=>{
    const gh = e.target.closest && e.target.closest(".fn-gh"); if(!gh) return;
    const g = gh.parentElement; g.classList.toggle("open");
    state.fileOpen = {...(state.fileOpen||{}), [g.dataset.g]: g.classList.contains("open")}; save("fileOpen");
  });

  // what to tell a Claude chat so its files import cleanly
  const STUDY_FORMAT = `Save it as a Markdown file (.md) in my Lock In study folder, starting with a small header between --- lines. Use one of these four kinds:

1) A test study plan:
---
type: test
title: Chem unit 5 test
date: 2027-01-15
topics: stoichiometry, limiting reactants
---
- 2027-01-10 7:00pm 45m Active recall: ch 5 notes
- 2027-01-12 30m Feynman technique: limiting reactants
- 2027-01-14 7pm 45m Practice test

Each line: date (YYYY-MM-DD), optional time, optional length (45m / 1h), then the technique, a colon, and what to focus on. Techniques Lock In knows: Active recall, Practice questions, Practice test, Spaced flashcards, Blurting, Cornell cue quiz, Feynman technique, Interleaving, Ask why and how, Self-explanation, Dual coding, Concrete examples, Brain dump + topic map, Fix your mistakes, Light review, Worked examples, Evidence bank, Timed outlines, Timed practice essay, Grade it with the rubric, Speak and write it. Anything else is fine too and shows as written. Leave the time off to let Lock In fit it into a free spot.

2) A project:
---
type: project
title: Science fair project
due: 2027-03-12
kind: Competition
weekly: 2
minutes: 45
---
- 2026-12-20 Read the rules and rubric
  - Find the 2027 theme
  - Notes: rubric is on the fair's website
- 2027-01-10 Build the prototype

Top-level lines are steps with their deadline; indented lines are a checklist under that step, and "Notes:" lines become the step's notes. weekly (0–3) adds work sessions to my schedule each week.

3) A task list:
---
type: tasks
title: This week
---
- 2026-12-14 5pm 30m Chem lab writeup
- 2026-12-15 Read history ch 12

4) Anything else shows up as a note I can open. With no header, Lock In still guesses: a file that says test/exam/quiz and has a date becomes a test, a to-do list or plan becomes a project, and folders like Clubs/Robotics become a club in Coming up → Clubs.

Use "- [x]" for anything already done. Keep one plan per file. If you update a plan, overwrite the same file: Lock In updates and keeps what I've checked off.`;

  async function init(){
    try{ dirHandle = await kv("dir") || null; }catch(e){ dirHandle = null; }
    if(state.filesV !== 2){ for(const k in state.fileSeen||{}) if(k.startsWith("dir:")) state.fileSeen[k] = {...state.fileSeen[k], mod:-1};
      state.filesV = 2; save("filesV"); save("fileSeen"); }
    if(syncClubs()){ await save("projects"); await save("tasks"); if(typeof renderPrep==="function") renderPrep(); }
    renderFileNotes();
    if(dirHandle){ const p = await dirHandle.queryPermission({mode:"read"}).catch(()=>"denied"); needsOk = p!=="granted"; showState(); if(!needsOk) scan(); }
    clearInterval(timer);
    timer = setInterval(()=>{ if(document.visibilityState==="visible" && dirHandle && !needsOk) scan(); }, 30000);
    document.addEventListener("visibilitychange", ()=>{ if(document.visibilityState==="visible" && dirHandle && !needsOk) scan(); });
  }

  // ----- wiring -----
  document.addEventListener("click", async e=>{
    const t = e.target; if(!t.closest) return;
    if(t.closest("#filesPick")) choose();
    if(t.closest("#filesCheck")) scan(true);
    if(t.closest("#filesOff")) disconnect();
    if(t.closest("#filesChip")) askOk();
    if(t.closest("#filesAdd")) document.getElementById("filesInput").click();
    if(t.closest("#filesCopy")){ try{ await navigator.clipboard.writeText(STUDY_FORMAT); t.closest("#filesCopy").textContent = "Copied ✓"; }catch(err){} }
    const rm = t.closest(".fn-rm"); if(rm){ const n = (state.fileNotes||[]).find(x=>x.id===rm.dataset.id); if(n) removeFile(n.fromFile, n.title); return; }
    if(t.closest("#filesUnhide")){ e.preventDefault(); for(const fk of Object.keys(state.fileHidden||{})) await turnOn(fk, true); scan(true); return; }
    const fn = t.closest(".fn-it"); if(fn) openNote(fn.dataset.id);
  });
  document.addEventListener("change", async e=>{
    const t = e.target;
    if(t.matches && t.matches(".fl-on")){ t.disabled = true; if(t.checked) await turnOn(t.dataset.fk); else await removeFile(t.dataset.fk, "", true); return; }
    if(t.matches && t.matches(".fl-notes")){ const off = {...(state.fileGroupsOff||{})}; if(t.checked) delete off[t.dataset.g]; else off[t.dataset.g] = true;
      state.fileGroupsOff = off; await save("fileGroupsOff"); renderFileNotes(); return; }
  });
  document.addEventListener("change", e=>{ if(e.target.id==="filesInput"){ importFiles([...e.target.files]); e.target.value = ""; } });
  // drop a file anywhere on the page
  let dragDepth = 0;
  const isFileDrag = (e)=> e.dataTransfer && [...(e.dataTransfer.types||[])].includes("Files");
  document.addEventListener("dragenter", e=>{ if(!isFileDrag(e)) return; dragDepth++; document.body.classList.add("file-drag"); });
  document.addEventListener("dragleave", e=>{ if(!isFileDrag(e)) return; if(--dragDepth <= 0){ dragDepth = 0; document.body.classList.remove("file-drag"); } });
  document.addEventListener("dragover", e=>{ if(isFileDrag(e)) e.preventDefault(); });
  document.addEventListener("drop", e=>{ if(!isFileDrag(e)) return; e.preventDefault(); dragDepth = 0; document.body.classList.remove("file-drag"); importFiles([...e.dataTransfer.files]); });

  return {init, scan, importFiles, importText, parse, syncClubs, clubOf, showState, renderFileNotes, choose, FORMAT:STUDY_FORMAT, _set:(h)=>{ dirHandle = h; }};
})();
function renderFileNotes(){ StudyFiles.renderFileNotes(); }
// started from app.js once your data has loaded (the idle late() step), so it never slows the new tab
