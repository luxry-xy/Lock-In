// Locked: reads what you upload (PDF, Word, PowerPoint, text, Quizlet exports, photos) and turns it into study material:
// topics (for Feynman / blurting), flashcards (term → definition, Q/A), worksheet questions, and fill-in-the-blanks.
// No AI and nothing leaves your computer: it's all pattern matching on how notes and worksheets are usually written.
const LockedParse = (()=>{
  const ent = (s)=> s.replace(/&lt;/g,"<").replace(/&gt;/g,">").replace(/&quot;/g,'"').replace(/&apos;/g,"'").replace(/&#(\d+);/g,(_,n)=>String.fromCharCode(+n)).replace(/&#x([0-9a-f]+);/gi,(_,n)=>String.fromCharCode(parseInt(n,16))).replace(/&amp;/g,"&");

  // ----- a tiny zip reader (Word and PowerPoint files are zips of XML) -----
  async function unzip(buf){
    const dv = new DataView(buf), u8 = new Uint8Array(buf), out = {};
    let eocd = -1; for(let i=buf.byteLength-22; i>=Math.max(0, buf.byteLength-66000); i--) if(dv.getUint32(i,true)===0x06054b50){ eocd = i; break; }
    if(eocd<0) throw new Error("not a zip");
    let p = dv.getUint32(eocd+16,true); const n = dv.getUint16(eocd+10,true), dec = new TextDecoder();
    for(let k=0; k<n; k++){
      if(dv.getUint32(p,true)!==0x02014b50) break;
      const method = dv.getUint16(p+10,true), csize = dv.getUint32(p+20,true), nl = dv.getUint16(p+28,true), xl = dv.getUint16(p+30,true), cl = dv.getUint16(p+32,true), lho = dv.getUint32(p+42,true);
      const name = dec.decode(u8.subarray(p+46, p+46+nl));
      out[name] = {method, csize, lho}; p += 46+nl+xl+cl;
    }
    const read = async (name)=>{
      const e = out[name]; if(!e) return null;
      const start = e.lho + 30 + dv.getUint16(e.lho+26,true) + dv.getUint16(e.lho+28,true), data = u8.subarray(start, start+e.csize);
      if(e.method===0) return dec.decode(data);
      const s = new Blob([data]).stream().pipeThrough(new DecompressionStream("deflate-raw"));
      return await new Response(s).text();
    };
    return {names:Object.keys(out), read};
  }
  async function docx(buf){
    const z = await unzip(buf), xml = await z.read("word/document.xml"); if(!xml) return "";
    return xml.split(/<\/w:p>/).map(p=>{
      let t = ""; p.replace(/<w:tab\/>|<w:br\/>|<w:t(?:\s[^>]*)?>([^<]*)<\/w:t>/g, (m, s)=>{ t += m==="<w:tab/>" ? "\t" : m==="<w:br/>" ? "\n" : ent(s||""); return m; });
      if(!t.trim()) return "";
      if(/<w:pStyle w:val="(Heading\d|Title|Subtitle)"/.test(p)) return "# " + t.trim();
      if(/<w:numPr>/.test(p)) return "- " + t.trim();
      return t;
    }).join("\n").replace(/\n{3,}/g,"\n\n");
  }
  async function pptx(buf){
    const z = await unzip(buf), slides = z.names.filter(n=>/^ppt\/slides\/slide\d+\.xml$/.test(n)).sort((a,b)=>+a.match(/\d+/)[0] - +b.match(/\d+/)[0]);
    const out = [];
    for(const [i, s] of slides.entries()){
      const xml = await z.read(s), paras = xml.split(/<\/a:p>/).map(p=>{ let t=""; p.replace(/<a:t>([^<]*)<\/a:t>/g,(_,x)=>{ t += ent(x); return _; }); return t.trim(); }).filter(Boolean);
      if(!paras.length) continue;
      out.push("# " + (paras[0].length < 90 ? paras[0] : "Slide " + (i+1)), ...paras.slice(paras[0].length < 90 ? 1 : 0).map(p=>"- "+p), "");
    }
    return out.join("\n");
  }
  let pdfjs = null;
  async function pdf(buf){
    if(!pdfjs){ pdfjs = await import(chrome.runtime.getURL("lib/pdf.min.mjs")); pdfjs.GlobalWorkerOptions.workerSrc = chrome.runtime.getURL("lib/pdf.worker.min.mjs"); }
    const doc = await pdfjs.getDocument({data:new Uint8Array(buf), isEvalSupported:false, useSystemFonts:false}).promise, out = [];
    for(let i=1; i<=Math.min(doc.numPages, 60); i++){
      const page = await doc.getPage(i), tc = await page.getTextContent();
      let line = "", lastY = null;
      for(const it of tc.items){
        if(!("str" in it)) continue;
        const y = it.transform ? Math.round(it.transform[5]) : lastY;
        if(lastY!=null && y!=null && Math.abs(y - lastY) > 2 && line){ out.push(line); line = ""; }
        line += it.str; lastY = y;
        if(it.hasEOL){ out.push(line); line = ""; }
      }
      if(line) out.push(line);
      out.push("");
    }
    return out.join("\n").replace(/[ \t]+\n/g,"\n").replace(/\n{3,}/g,"\n\n");
  }
  const htmlText = (h)=> ent(h.replace(/<(script|style)[\s\S]*?<\/\1>/gi,"").replace(/<h[1-4][^>]*>/gi,"\n# ").replace(/<li[^>]*>/gi,"\n- ").replace(/<(br|\/p|\/div|\/h\d|\/tr|\/li)[^>]*>/gi,"\n").replace(/<\/t[dh]>/gi,"\t").replace(/<[^>]+>/g,""));
  const rtfText = (r)=> r.replace(/\\par[d]?/g,"\n").replace(/\{\\\*[^{}]*\}/g,"").replace(/\\'([0-9a-f]{2})/gi,(_,h)=>String.fromCharCode(parseInt(h,16))).replace(/\\[a-z]+-?\d* ?/gi,"").replace(/[{}]/g,"");

  // → {text, kind, img?}
  async function readFile(f){
    const name = f.name.toLowerCase(), ext = name.split(".").pop();
    if(f.type.startsWith("image/")) return {text:"", kind:"image", img: await new Promise(res=>{ const r = new FileReader(); r.onload = ()=>res(r.result); r.readAsDataURL(f); })};
    if(ext==="pdf") return {text: await pdf(await f.arrayBuffer()), kind:"pdf"};
    if(ext==="docx") return {text: await docx(await f.arrayBuffer()), kind:"word"};
    if(ext==="pptx") return {text: await pptx(await f.arrayBuffer()), kind:"slides"};
    const raw = await f.text();
    if(ext==="html" || ext==="htm") return {text: htmlText(raw), kind:"text"};
    if(ext==="rtf") return {text: rtfText(raw), kind:"text"};
    if(ext==="csv") return {text: raw.split(/\r?\n/).map(l=>{ const m = l.match(/^"?([^",]+)"?\s*,\s*"?(.+?)"?$/); return m ? m[1]+"\t"+m[2] : l; }).join("\n"), kind:"text"};
    return {text: raw, kind:"text"};
  }

  // ----- turning text into topics + study items -----
  const STOP = new Set("the a an and or but of to in on at for with by from as is are was were be been being it its this that these those which who whom what when where why how not no yes can could will would should may might do does did have has had than then so such into onto over under about after before between during through up down out off very more most other some any each all both few many much own same only also just one two three your you we they he she i our their them his her my me us there here if because while until".split(" "));
  const SKIP_LABEL = /^(name|date|period|class|teacher|directions?|instructions?|note|notes|example|e\.?g|hint|score|points?|total|page|block|hour|answer key|key)$/i;
  const bullet = /^\s*(?:[-*•◦▪▸►‣–—]|\(?[0-9]{1,3}[.)]|\(?[a-hA-H][.)](?=\s)|[ivx]{1,4}[.)])\s+/;
  const isQNum = /^\s*(?:q(?:uestion)?\s*)?\(?\d{1,3}[.):]\s+/i;
  const wc = (s)=> s.trim().split(/\s+/).filter(Boolean).length;
  const clean = (s)=> s.replace(/\s+/g," ").trim();

  function heading(l){
    const s = l.trim(); if(!s) return "";
    let m = s.match(/^#{1,4}\s+(.+)$/); if(m) return clean(m[1]).replace(/:$/,"");
    if(isQNum.test(s) || bullet.test(s)) return "";
    if(/^(unit|chapter|section|lesson|topic|part|module|week)\s+[\w.-]+\b.{0,60}$/i.test(s) && !/[.?]$/.test(s)) return s.replace(/:$/,"");
    if(s.length<=60 && /:$/.test(s) && wc(s)<=8 && !SKIP_LABEL.test(s.replace(/:$/,""))) return s.replace(/:$/,"");
    if(s.length>=4 && s.length<=50 && /[A-Z]/.test(s) && s===s.toUpperCase() && /^[A-Z0-9 &,'()/-]+$/.test(s) && wc(s)<=7) return s.replace(/\b([A-Z])([A-Z']+)/g,(_,a,b)=>a+b.toLowerCase());
    return "";
  }
  function termDef(line){
    const s = clean(line.replace(bullet,""));
    let m = s.match(/^(.{1,70}?)\s*(?:\t| [-–—=] |\s*(?:->|→|⇒)\s*|: )\s*(.+)$/);
    if(line.includes("\t")){ const parts = line.split("\t").map(clean).filter(Boolean); if(parts.length>=2) m = [null, parts[0], parts.slice(1).join(" · ")]; }
    if(!m) return null;
    const term = clean(m[1]).replace(/[:\-–—]$/,"").trim(), def = clean(m[2]);
    if(!term || !def || SKIP_LABEL.test(term) || /\?$/.test(term)) return null;
    if(wc(term) > 8 || term.length > 70) return null;
    if(wc(def) < 2 && !/\d/.test(def) && def.length < 3) return null;
    if(/^(https?|www)/i.test(def) || /_{3,}/.test(def)) return null;
    return {q:term, a:def};
  }
  // "Photosynthesis is the process…" → What is photosynthesis?
  function isDef(sent){
    const m = sent.match(/^(?:[Aa]n?\s+|[Tt]he\s+)?([A-Za-z][\w'’ ()-]{1,50}?)\s+(is|are|was|were|refers to|means|describes)\s+((?:a|an|the|when|how|any|one)\b.{8,220})$/);
    if(!m || wc(m[1]) > 5 || STOP.has(m[1].toLowerCase()) || /^(it|this|that|there|he|she|they|which|what)$/i.test(m[1])) return null;
    const v = /^(was|were)$/.test(m[2]) ? m[2] : /^are$/.test(m[2]) ? "are" : "is";
    const term = /^[A-Z][a-z]/.test(m[1]) && !/\s[A-Z]/.test(m[1]) ? m[1][0].toLowerCase() + m[1].slice(1) : m[1];
    return {q:`What ${v} ${term}?`, a:clean(sent), term};
  }

  function parse(text){
    const lines = String(text||"").replace(/\r/g,"").replace(/\u00a0/g," ").split("\n");
    const topics = []; let cur = {t:"", lines:[]};
    const nextLine = (i)=>{ for(let j=i+1; j<lines.length; j++) if(lines[j].trim()) return lines[j]; return ""; };
    for(const [i, l] of lines.entries()){
      let h = heading(l);
      // a short title line right above a list ("Practice" then 1. 2. 3.)
      if(!h && /^[A-Z][\w '&/-]{2,40}$/.test(l.trim()) && wc(l)<=5 && (bullet.test(nextLine(i)) || isQNum.test(nextLine(i))) && !SKIP_LABEL.test(l.trim())) h = l.trim();
      if(h){ if(cur.lines.some(x=>x.trim()) || cur.t) topics.push(cur); cur = {t:h, lines:[]}; }
      else cur.lines.push(l);
    }
    if(cur.lines.some(x=>x.trim()) || cur.t) topics.push(cur);
    // no headings at all: split into chunks of a few paragraphs
    let tps = topics.filter(t=>t.lines.join("").trim());
    if(tps.length<=1 && (tps[0]||{lines:[]}).lines.join("\n").length > 1400){
      const paras = tps[0].lines.join("\n").split(/\n\s*\n/).filter(p=>p.trim()); tps = []; let buf = [];
      for(const p of paras){ buf.push(p); if(buf.join("\n").length > 900){ tps.push({t:"", lines:buf.join("\n\n").split("\n")}); buf = []; } }
      if(buf.length) tps.push({t:"", lines:buf.join("\n\n").split("\n")});
    }
    tps.forEach((t,i)=>{ if(!t.t){ const first = t.lines.find(x=>x.trim()) || ""; t.t = first ? clean(first.replace(bullet,"")).split(/\s+/).slice(0,6).join(" ").replace(/[.,:;]$/,"") + (wc(first) > 6 ? "…" : "") : "Part " + (i+1); } });

    const items = [], seen = new Set();
    const add = (it)=>{ const k = (it.type+"|"+it.q).toLowerCase(); if(seen.has(k) || !it.q) return; seen.add(k); items.push(it); };
    tps.forEach((tp, ti)=>{
      const L = tp.lines, used = new Set();
      // Q: … / A: … (also what the AI prompt gives back)
      for(let i=0; i<L.length; i++){
        const q = L[i].match(/^\s*(?:\d{1,3}[.)]\s*)?(?:Q|Question)\s*\d*\s*[:.)\-]\s*(.+)$/i); if(!q) continue;
        let j = i+1, a = [];
        while(j<L.length && !L[j].trim()) j++;
        const am = j<L.length && L[j].match(/^\s*(?:A|Ans|Answer)\s*[:.)\-]\s*(.*)$/i);
        if(am){ a.push(am[1]); used.add(j); j++; while(j<L.length && L[j].trim() && !/^\s*(?:\d{1,3}[.)]\s*)?(?:Q|Question)\s*\d*\s*[:.)\-]/i.test(L[j])){ a.push(L[j]); used.add(j); j++; } }
        used.add(i); add({type:a.length ? "card" : "q", q:clean(q[1]), a:clean(a.join(" ")), topic:ti});
      }
      for(let i=0; i<L.length; i++){
        if(used.has(i)) continue;
        const raw = L[i], s = clean(raw.replace(isQNum,"").replace(bullet,"")); if(s.length < 3) continue;
        // multiple choice: a question followed by a) b) c) lines
        const isQ = /\?\s*$/.test(s) || isQNum.test(raw) || /_{3,}/.test(s);
        if(isQ && s.length >= 6){
          const choices = []; let j = i+1, ans = "";
          while(j<L.length && /^\s*\(?[a-eA-E][.)]\s+\S/.test(L[j])){ const c = clean(L[j].replace(/^\s*\(?[a-eA-E][.)]\s+/,"")); if(/\*\s*$|\(correct\)/i.test(c)) ans = c.replace(/\s*\*\s*$|\s*\(correct\)/i,""); choices.push(c.replace(/\s*\*\s*$|\s*\(correct\)/i,"")); used.add(j); j++; }
          // an answer written right under it ("Answer: …" / "→ …")
          let am = j<L.length && L[j].match(/^\s*(?:A|Ans|Answer)\s*[:.)\-]\s*(.+)$/i);
          if(am){ ans = clean(am[1]); used.add(j); }
          const td = !choices.length && !/_{3,}/.test(s) && !/\?\s*$/.test(s) ? termDef(raw.replace(isQNum,"")) : null;
          if(td) add({type:"card", q:td.q, a:td.a, topic:ti});
          else add({type: ans ? "card" : "q", q:s, a:ans, choices:choices.length ? choices : undefined, topic:ti});
          used.add(i); continue;
        }
        const td = termDef(raw);
        if(td){ add({type:"card", q:td.q, a:td.a, topic:ti}); used.add(i); continue; }
      }
      // definitions written as sentences
      const prose = L.filter((_,i)=>!used.has(i)).map(l=>l.replace(bullet,"")).join(" ").split(/(?<=[.!])\s+(?=[A-Z])/).map(clean).filter(s=>s.length>20);
      for(const s of prose){ const d = isDef(s); if(d) add({type:"card", q:d.q, a:d.a, topic:ti, auto:1}); }
      tp.prose = prose;
    });
    // key words: card fronts + names and terms that show up in the notes (used to check blurting and Feynman explanations)
    const termsOf = (txt)=>{
      const out = new Map(), bump = (w, n)=>{ const k = w.toLowerCase(); if(k.length<4 || STOP.has(k)) return; out.set(k, {w:(out.get(k)||{}).w || w, n:((out.get(k)||{}).n||0) + n}); };
      (txt.match(/(?<![.!?]\s|^)\b[A-Z][a-z]+(?:\s+(?:of|the|and|de)?\s*[A-Z][a-z]+)*/gm)||[]).forEach(w=>bump(w, 2));
      (txt.match(/\b(1[0-9]{3}|20[0-9]{2})\b/g)||[]).forEach(w=>bump(w, 2));
      (txt.toLowerCase().match(/\b[a-z][a-z-]{6,}\b/g)||[]).forEach(w=>bump(w, 1));
      return out;
    };
    tps.forEach((tp, ti)=>{
      const body = tp.lines.join("\n"), m = termsOf(body);
      items.filter(it=>it.topic===ti && it.type==="card" && wc(it.q)<=4 && !/\?$/.test(it.q)).forEach(it=>m.set(it.q.toLowerCase(), {w:it.q, n:9}));
      items.filter(it=>it.topic===ti && it.auto).forEach(it=>{ const t = it.q.replace(/^What (is|are|was|were) |\?$/g,""); m.set(t.toLowerCase(), {w:t, n:8}); });
      tp.terms = [...m.values()].filter(x=>x.n>=2 && !/\b(name|period|date|answers?|directions?|worksheet|questions?|page|class|teacher|score|unit|chapter)\b/i.test(x.w) && !SKIP_LABEL.test(x.w)).sort((a,b)=>b.n-a.n).slice(0, 18).map(x=>x.w);
      tp.text = body.replace(/\n{3,}/g,"\n\n").trim();
    });
    // fill in the blanks from sentences that hold a key word or a year
    let cloze = 0;
    tps.forEach((tp, ti)=>{
      for(const s of tp.prose || []){
        if(cloze >= 40 || s.length > 240) break;
        const hit = tp.terms.filter(t=>t.length>=4 && new RegExp("\\b"+t.replace(/[.*+?^${}()|[\]\\]/g,"\\$&")+"\\b","i").test(s)).sort((a,b)=>b.length-a.length)[0];
        if(!hit || s.toLowerCase().startsWith(hit.toLowerCase()+" is")) continue;
        const q = s.replace(new RegExp("\\b"+hit.replace(/[.*+?^${}()|[\]\\]/g,"\\$&")+"\\b","i"), "_____");
        add({type:"cloze", q, a:hit, topic:ti}); cloze++;
      }
    });
    return {topics: tps.map(t=>({t:t.t, text:t.text, terms:t.terms})), items};
  }

  // check a written answer against the right one: how many of its key words you got
  const keyWords = (s)=> [...new Set((String(s).toLowerCase().match(/[a-z0-9][a-z0-9'-]*/g)||[]).filter(w=>!STOP.has(w) && (w.length>=3 || /\d/.test(w))))];
  function grade(given, right){
    const g = String(given||"").toLowerCase().trim(), r = String(right||"").toLowerCase().trim(); if(!g || !r) return null;
    if(g===r || g.replace(/[^a-z0-9]/g,"")===r.replace(/[^a-z0-9]/g,"")) return 1;
    const k = keyWords(r); if(!k.length) return null;
    const stem = (w)=> w.replace(/(ing|ed|es|s)$/,"");
    const gw = new Set(keyWords(g).map(stem));
    return k.filter(w=>gw.has(stem(w))).length / k.length;
  }
  // which key words from the notes show up in what you wrote
  function coverage(written, terms){
    const t = " " + String(written||"").toLowerCase().replace(/[^a-z0-9' -]/g," ") + " ";
    const has = (term)=> term.toLowerCase().split(/\s+/).every(w=>t.includes(" "+w.replace(/(s|es|ed|ing)$/,"")) );
    const hit = terms.filter(has), miss = terms.filter(x=>!has(x));
    return {hit, miss, pct: terms.length ? hit.length/terms.length : 0};
  }
  // words that might not make sense to a 6th grader: long words and terms from your notes
  function jargon(written, terms){
    const words = (String(written).match(/[A-Za-z][a-z-]{11,}/g)||[]).map(w=>w.toLowerCase());
    const termHits = terms.filter(t=>t.length>=7 && String(written).toLowerCase().includes(t.toLowerCase()));
    return [...new Set([...termHits.map(t=>t.toLowerCase()), ...words])].slice(0, 12);
  }
  return {readFile, parse, grade, coverage, jargon, keyWords};
})();
