// ===== Locked → study notes made from anything you drop in =====
// A PDF, slides, a Word doc or pasted notes become short, clean notes: for each topic (heading) the key points
// (the sentences that carry the most key terms, definitions, causes and effects, dates), the key terms with their
// definitions, and the practice questions it found. No AI needed; "Better notes with AI" is there for a cleaner version.
// Loaded before locked.js; everything here runs when it's called.
const LockedNotes = (()=>{
  const clean = (s)=> String(s||"").replace(/[\u00ad\u200b]/g,"").replace(/^\s*(?:[-*•▪◦●○■□➢➤→>]|\d{1,2}[.)]|[a-z][.)])\s+/i,"").replace(/\s+/g," ").trim();
  const words = (s)=> clean(s).split(" ").filter(Boolean).length;
  const JUNK = /^(name|date|period|class|teacher|score|page|directions?|instructions?|worksheet|answer key|hour|block)\b\s*[:#_]?|^_{3,}|^\d{1,4}$|^page \d+|©|^(slide|figure|table|source)\s*\d*\s*[:.]?$|https?:\/\//i;
  const ASKS = /^(answer|circle|underline|highlight|write|fill in|complete|match|read|list|label|use the|look at|choose|select|draw|describe|explain|compare|identify|define)\b.*(following|below|above|each|these|questions?|chart|diagram|passage)/i;
  const SIGNAL = /\b(is|are|was|were|means?|refers? to|defined as|called|known as|because|caused?|led to|leads? to|results? in|resulted|due to|therefore|so that|which|important|key|main|first|major|increase[sd]?|decrease[sd]?|formula|equals?|states? that|example|such as)\b/i;
  const NUM = /\b(1[0-9]{3}|20[0-9]{2}|\d+(?:\.\d+)?\s?%|\d+\s?(?:bce?|ce|ad))\b|=/i;
  // split a topic's text into note-sized pieces: one line each, long paragraphs into sentences
  function pieces(text){
    const out = [];
    for(let l of String(text||"").replace(/\r/g,"").split("\n")){
      l = clean(l); if(!l || JUNK.test(l) || l.length < 12) continue;
      if(words(l) > 34) out.push(...l.split(/(?<=[.!?])\s+(?=[A-Z“"(])/).map(clean).filter(s=>s.length>=12));
      else out.push(l);
    }
    return out;
  }
  function score(s, terms){
    const w = words(s); if(w < 4 || ASKS.test(s)) return -1;
    let sc = 0; const low = s.toLowerCase();
    for(const t of terms) if(t.length>=3 && low.includes(t.toLowerCase())) sc += 2;
    if(SIGNAL.test(s)) sc += 2; if(NUM.test(s)) sc += 1;
    if(/\?$/.test(s)) sc -= 3; if(w > 40) sc -= 2; if(w <= 25) sc += .5;
    return sc;
  }
  // the best points in the order they were written
  function rank(lines, terms, max){
    const seen = new Set(), list = lines.map((s,i)=>({s, i, sc:score(s, terms)})).filter(x=>{ const k = x.s.toLowerCase().slice(0, 60); if(x.sc < 0 || seen.has(k)) return false; seen.add(k); return true; });
    const n = max || Math.min(8, Math.max(4, Math.ceil(list.length*.6)));
    return list.sort((a,b)=>b.sc-a.sc || a.i-b.i).slice(0, n).sort((a,b)=>a.i-b.i).map(x=>x.s.length > 260 ? x.s.slice(0, 257).replace(/\s+\S*$/,"") + "…" : x.s);
  }
  // text → [{t, pts, terms:[{t,d}], qs}]
  function make(text, parsed){
    const p = parsed || LockedParse.parse(text), items = p.items || [];
    let tps = (p.topics||[]).map((tp, i)=>({tp, i}));
    if(!tps.length) tps = [{tp:{t:"Notes", text, terms:[]}, i:0}];
    const out = [];
    for(const {tp, i} of tps){
      const its = items.filter(x=>(x.topic||0)===i), cards = its.filter(x=>x.a && x.type==="card" && words(x.q) <= 7);
      const cardFronts = cards.map(k=>k.q.toLowerCase());
      const lines = pieces(tp.text).filter(s=>!cardFronts.some(q=>{ const l = s.toLowerCase(); return l.startsWith(q) && /^\s*[-–—:=]/.test(l.slice(q.length)); }) && !its.some(x=>x.type==="q" && clean(x.q)===s));
      const terms = cards.map(k=>({t:k.q, d:k.a})).slice(0, 16);
      const allTerms = (tp.terms||[]).concat(cards.map(k=>k.q));
      const pts = rank(lines, allTerms);
      const qs = its.filter(x=>x.type==="q" || (x.type==="card" && /\?$/.test(x.q) && words(x.q) > 4)).map(x=>clean(x.q)).filter(q=>words(q) >= 4 && !JUNK.test(q) && !/_{3,}/.test(q)).slice(0, 5);
      const known = terms.map(x=>x.t.toLowerCase());
      let chips = (tp.terms||[]).filter(t=>!/^(key\s+)?(terms?|notes?|vocab(ulary)?|words?|questions?|answers?|chapter|unit|lesson)$/i.test(t) && !known.includes(t.toLowerCase()));
      chips = chips.filter(t=>!chips.concat(known).some(o=>o.toLowerCase()!==t.toLowerCase() && (o.toLowerCase().includes(t.toLowerCase()) || (t.length > 5 && o.toLowerCase().startsWith(t.toLowerCase().slice(0, -2))))));
      if(!pts.length && !terms.length && !qs.length) continue;
      out.push({t:tp.t || "Notes", pts, terms, qs, chips:chips.slice(0, 8)});
    }
    return out;
  }
  function markdown(title, notes){
    return `# ${title}\n\n` + notes.map(n=>`## ${n.t}\n` + n.pts.map(x=>"- "+x).join("\n")
      + (n.terms.length ? `\n\n**Key terms**\n` + n.terms.map(x=>`- **${x.t}**: ${x.d}`).join("\n") : "")
      + (n.qs.length ? `\n\n**Practice**\n` + n.qs.map(x=>"- "+x).join("\n") : "")).join("\n\n");
  }
  return {make, rank, markdown, pieces};
})();

// the notes for one thing in "Your stuff" (AI notes win when you've added them)
function matNotes(m){ if(m.aiNotes && m.aiNotes.length) return m.aiNotes; return LockedNotes.make(m.text||"", {topics:m.topics, items:m.items}); }
function notesBlockHTML(notes){
  if(!notes.length) return `<div class="empty small muted">Locked couldn't find much to make notes from. If it's a scan or a photo, paste the text instead.</div>`;
  return `<div class="unotes">${notes.map(n=>`<div class="ut"><div class="ut-h"><b>${esc(n.t)}</b></div><div class="tnotes">
    ${n.pts.length ? `<div class="nsec"><div class="nh">${I(IC2.list,15)}<span>Key points</span></div><ul>${n.pts.map(x=>`<li>${boldTerms(x, n.terms.map(t=>t.t).concat(n.chips||[]))}</li>`).join("")}</ul></div>` : ""}
    ${n.terms.length || (n.chips||[]).length ? `<div class="nsec"><div class="nh">${I(IC2.tag,15)}<span>Key terms</span></div><div class="terms">${n.terms.map(x=>`<div class="term"><b>${esc(x.t)}</b><span>${esc(x.d)}</span></div>`).join("")}<div class="chips">${(n.chips||[]).map(x=>`<span class="chip">${esc(x)}</span>`).join("")}</div></div></div>` : ""}
    ${n.qs.length ? `<div class="nsec"><div class="nh">${I(IC.recall,15)}<span>Practice</span></div><ul>${n.qs.map(x=>`<li>${esc(x)}</li>`).join("")}</ul></div>` : ""}
  </div></div>`).join("")}</div>`;
}
// read the notes made from one thing (or all of a test's things when id is "*")
function openMatNotes(id){
  const ms = id==="*" ? matsFor().filter(m=>m.kind!=="image" || m.text) : [L.mats.find(x=>x.id===id)].filter(Boolean); if(!ms.length) return;
  const title = id==="*" ? ((test()||{}).name || "Your stuff") : ms[0].title;
  const all = ms.flatMap(m=>{ const ns = matNotes(m); return ms.length > 1 ? ns.map(n=>({...n, t:`${m.title} · ${n.t}`})) : ns; });
  const s = sheet(`${sheetHead(id==="*" ? `Notes from ${ms.length} thing${ms.length>1?"s":""}` : (ms[0].aiNotes ? "Study notes · from AI" : "Study notes · made from your file"), esc(title))}
    ${notesBlockHTML(all)}
    <div class="sh-f"><span class="grow small muted">${ms.some(m=>m.aiNotes) ? "" : "Made from the file's headings, key terms and the sentences that matter most."}</span>
      ${ms.length===1 ? `<button class="ghost mini" id="nAI">${I(IC.ai,14)} Better notes with AI</button>` : ""}<button class="ghost mini" id="nCopy">${I(IC2.copy,14)} Copy</button><button class="primary" id="nQuiz">${I(IC.play,14)} Quiz me on it</button></div>`, "wide read");
  s.querySelector("#nCopy").onclick = async ()=>{ try{ await navigator.clipboard.writeText(LockedNotes.markdown(title, all)); toast("Copied. Paste it into Docs, Notion or anywhere."); }catch(e){ toast("Couldn't copy. Try again."); } };
  s.querySelector("#nQuiz").onclick = ()=>{ closeSheet(); startSession([{tech: itemsFor(cur,"card").length >= 2 ? "recall" : "blurt", min:ask.min || 20}]); };
  if(s.querySelector("#nAI")) s.querySelector("#nAI").onclick = ()=> openMatAI(ms[0]);
}
// No API key: copy a prompt with the file's text, paste the answer back as "## Topic" sections + Q:/A:
function openMatAI(m){
  const prompt = `I'm a high school student. Turn the material below into short study notes.

Rules:
- Split it into topics, each starting with a heading like "## Topic name".
- Under each heading: 4 to 8 bullet points that start with "- ". Plain words, like a student explaining it. Keep the names, dates, definitions, causes and effects, and formulas.
- Then a "Key terms" line per topic with "term - definition" lines.
- Then 2 to 4 practice questions per topic, each as:
Q: question
A: short answer
- No intro, no outro.

Material (${m.title}):
${String(m.text||"").slice(0, 18000)}`;
  const s = sheet(`${sheetHead("Better notes with AI", esc(m.title))}
    <ol class="steps"><li><b>Copy the prompt.</b> It has the whole file's text in it.</li><li><b>Paste it into</b> ChatGPT, Claude or Gemini.</li><li><b>Paste the answer back here.</b> Locked shows it as your notes and adds the questions and terms as flashcards.</li></ol>
    <div class="row"><button class="primary" id="aiCopy">Copy the prompt</button><a class="ghost btn" href="https://claude.ai/new" target="_blank">Claude</a><a class="ghost btn" href="https://chatgpt.com/" target="_blank">ChatGPT</a><a class="ghost btn" href="https://gemini.google.com/app" target="_blank">Gemini</a></div>
    <textarea class="in" id="aiBack" rows="9" placeholder="## Topic\n- …\nterm - definition\nQ: …\nA: …"></textarea>
    <div class="sh-f"><span class="grow small muted" id="aiMsg"></span>${m.aiNotes ? `<button class="ghost mini" id="aiOff">Go back to Locked's notes</button>` : ""}<button class="ghost sx">Cancel</button><button class="primary" id="aiAdd">Use these notes</button></div>`);
  s.querySelector("#aiCopy").onclick = async ()=>{ try{ await navigator.clipboard.writeText(prompt); s.querySelector("#aiMsg").textContent = "Copied. Paste it into the AI chat."; }catch(e){ s.querySelector("#aiBack").value = prompt; s.querySelector("#aiMsg").textContent = "Couldn't copy, so it's in the box: copy it from there."; } };
  if(s.querySelector("#aiOff")) s.querySelector("#aiOff").onclick = async ()=>{ delete m.aiNotes; await saveL(); closeSheet(); renderHome(); openMatNotes(m.id); };
  s.querySelector("#aiAdd").onclick = async ()=>{
    const tx = s.querySelector("#aiBack").value; if(tx.trim().length < 30) return s.querySelector("#aiMsg").textContent = "Paste the AI's answer first.";
    const p = P.parse(tx), secs = tx.split(/^#{1,4}\s+/m).slice(1);
    const notes = (secs.length ? secs : [tx]).map(sec=>{ const lines = sec.split("\n"), t = secs.length ? clean1(lines[0]) : "Notes";
      const body = secs.length ? lines.slice(1) : lines, sp = P.parse(body.join("\n"));
      return {t, pts:body.filter(l=>/^\s*[-*•]\s+/.test(l) && !/\s[-–—:]\s/.test(l.replace(/^\s*[-*•]\s+/,"").slice(0, 40))).map(l=>clean1(l.replace(/^\s*[-*•]\s+/,""))).slice(0, 12),
        terms:sp.items.filter(i=>i.type==="card" && i.a && !/\?$/.test(i.q) && i.q.split(" ").length <= 7).map(i=>({t:i.q, d:i.a})).slice(0, 14),
        qs:sp.items.filter(i=>/\?$/.test(i.q)).map(i=>i.q).slice(0, 5), chips:[]}; }).filter(n=>n.pts.length || n.terms.length);
    if(!notes.length) return s.querySelector("#aiMsg").textContent = `Couldn't find notes in that. It should have "## Topic" headings and "- " bullets.`;
    m.aiNotes = notes;
    const have = new Set((m.items||[]).map(i=>i.q.toLowerCase()));
    const add = p.items.filter(i=>i.a && i.type==="card" && !have.has(i.q.toLowerCase())).map(i=>({...i, id:uid(), topic:0, mine:true}));
    m.items = (m.items||[]).concat(add);
    await saveL(); closeSheet(); renderHome(); toast(`Notes updated${add.length ? ` · ${add.length} new card${add.length>1?"s":""}` : ""}`); openMatNotes(m.id);
  };
}
const clean1 = (s)=> String(s||"").replace(/\*\*/g,"").replace(/\s+/g," ").trim();
