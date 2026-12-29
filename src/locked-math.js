// ===== Locked → Ask: the calculator behind the chat, part 1 (reading and drawing math) =====
// AI models that fit on a laptop guess at arithmetic. So Ask never lets the AI do the math: this code does it, shows the steps,
// checks the answer by plugging it back in, and the AI only explains. Nothing here uses the internet.
// LMath: text → tree → number / MathML / steps. The heavy algebra (integrals, factoring) comes from lib/nerdamer.min.js (MIT),
// which only loads the first time a question needs it.
const LMath = (()=>{
  const FN = "sin cos tan sec csc cot asin acos atan arcsin arccos arctan sinh cosh tanh ln log exp sqrt cbrt abs".split(" ");
  const ALIAS = {arcsin:"asin", arccos:"acos", arctan:"atan"};
  const GREEK = {alpha:"α", beta:"β", gamma:"γ", delta:"δ", theta:"θ", lambda:"λ", mu:"μ", sigma:"σ", omega:"ω", phi:"φ", rho:"ρ", tau:"τ", pi:"π", epsilon:"ε"};
  const UNGREEK = Object.fromEntries(Object.entries(GREEK).map(([a, b])=>[b, a]));
  const SUP = {"⁰":0,"¹":1,"²":2,"³":3,"⁴":4,"⁵":5,"⁶":6,"⁷":7,"⁸":8,"⁹":9,"⁻":"-","ⁿ":"n","ˣ":"x"};
  const N = (v)=>({k:"n", v}), V = (n)=>({k:"v", n}), F = (n, a, b)=>({k:"f", n, a, b}), B = (k, a, b)=>({k, a, b});
  const clean = (s)=> String(s).replace(/[⁰¹²³⁴⁵⁶⁷⁸⁹⁻ⁿˣ]+/g, m=>`^(${[...m].map(c=>SUP[c]).join("")})`).replace(/[−–—]/g,"-").replace(/[×·⋅∙]/g,"*").replace(/÷/g,"/").replace(/\*\*/g,"^").replace(/√/g," sqrt ").replace(/∛/g," cbrt ").replace(/∞/g," infinity ").replace(/≤/g,"<=").replace(/≥/g,">=").replace(/[αβγδθλμσωφρτπε]/g, m=>` ${UNGREEK[m]} `).replace(/(\d),(?=\d{3}(?!\d))/g,"$1").replace(/[\[{]/g,"(").replace(/[\]}]/g,")");

  // ----- reading: "2x sin(3x)^2 / (x+1)" → tree. Throws when it isn't math. o.ln: "log" means natural log (that's how nerdamer writes it) -----
  function lex(src, o){
    const s = clean(src), out = []; let i = 0;
    while(i < s.length){ const r = s.slice(i); let m;
      if((m = r.match(/^\s+/))){ i += m[0].length; if(out.length) out[out.length-1].sp = true; continue; }
      if((m = r.match(/^(?:\d+\.?\d*|\.\d+)(?:[eE][+-]?\d+(?![a-z]))?/))){ out.push({t:"n", v:+m[0], s:m[0]}); i += m[0].length; continue; }
      if((m = r.match(/^log_?\(?(2|3|5|10)\)?(?=\s*\(|\s+[a-z0-9])/i)) && /^log_/i.test(r)){ out.push({t:"f", v:"log", base:+m[1]}); i += m[0].length; continue; }
      if((m = r.match(/^[A-Za-z]+(?:_[A-Za-z0-9]+)?/))){ word(m[0], out, o); i += m[0].length; continue; }
      if("+-*/^()|,!".includes(s[i])){ out.push({t:s[i]}); i++; continue; }
      throw new Error("not math: " + s[i]);
    }
    return out;
  }
  function word(w, out, o){
    const l = w.toLowerCase();
    if(o.vars && o.vars.includes(w)) return out.push({t:"v", v:w});
    if(FN.includes(l)) return out.push({t:"f", v:ALIAS[l]||l});
    if(l==="pi" || GREEK[l]) return out.push({t:"v", v:l});
    if(l==="infinity" || l==="inf") return out.push({t:"v", v:"infinity"});
    if(w.length===1 || w.includes("_")) return out.push({t:"v", v:w});
    const f = FN.find(f=>l.startsWith(f) && l.length - f.length <= 2); if(f){ out.push({t:"f", v:ALIAS[f]||f}); return word(w.slice(f.length), out, o); }        // sinx
    const g = FN.find(f=>l.endsWith(f) && l.length - f.length === 1); if(g){ out.push({t:"v", v:w[0]}); return out.push({t:"f", v:ALIAS[g]||g}); }                    // xsin(x)
    if(w.length <= 3 && /^[a-eg-hk-np-z]+$/i.test(w) && !/^(an|as|at|be|by|he|me|my|we|us|am|and|the|are|ate|has|had|per|sec|get|max|min|let|see|use|set|put|new|she|her|yes|men|ten|day|way|say|may|can|cat|car|red|bag|leg|net|cm|km|mm|kg|mg|ml|hz|kpa|atm|mph)$/i.test(w)) return [...w].forEach(c=>out.push({t:"v", v:c}));   // xy means x·y
    throw new Error("not math: " + w);
  }
  function parse(src, o){
    o = o || {}; const T = lex(src, o); let p = 0, bars = 0; if(!T.length) throw new Error("empty");
    const pk = ()=>T[p], is = (t)=>T[p] && T[p].t===t, need = (t)=>{ if(!is(t)) throw new Error("missing " + t); p++; };
    const starts = ()=>{ const t = pk(); return t && (["n","v","f","("].includes(t.t) || (t.t==="|" && !bars)); };
    const sum = ()=>{ let a = is("-") ? (p++, {k:"neg", a:prod()}) : (is("+") && p++, prod()); while(is("+")||is("-")){ const t = T[p++].t; a = B(t, a, prod()); } return a; };
    const prod = ()=>{ let a = unary(); for(;;){ if(is("*")||is("/")){ const t = T[p++].t; a = B(t, a, unary()); } else if(starts()) a = B("*", a, power()); else return a; } };
    const unary = ()=> is("-") ? (p++, {k:"neg", a:unary()}) : is("+") ? (p++, unary()) : power();
    const power = ()=>{ let a = atom(); while(is("!")){ p++; a = F("fact", a); } if(is("^")){ p++; a = B("^", a, is("-") ? (p++, {k:"neg", a:power()}) : power()); } return a; };
    const atom = ()=>{ const t = T[p++]; if(!t) throw new Error("ends early");
      if(t.t==="n") return N(t.v);
      if(t.t==="v") return V(t.v);
      if(t.t==="("){ const b = bars; bars = 0; const a = sum(); bars = b; need(")"); return {...a, par:true}; }
      if(t.t==="|"){ bars++; const a = sum(); bars--; need("|"); return F("abs", a); }
      if(t.t==="f"){ let pw = null; if(is("^")){ p++; pw = is("-") ? (p++, {k:"neg", a:atom()}) : atom(); if(pw.k==="neg" && pw.a.v===1 && ["sin","cos","tan"].includes(t.v)){ t.v = "a" + t.v; pw = null; } }
        let a, b = t.base ? N(t.base) : null;
        if(is("(")){ p++; const bb = bars; bars = 0; a = sum(); bars = bb; if(is(",")){ p++; b = sum(); } need(")"); }
        else { a = power(); if(t.v!=="sqrt" && t.v!=="cbrt") while(is("n")||is("v")) a = B("*", a, power()); }                      // sin 2x
        const n = t.v==="log" && o.ln ? "ln" : t.v, f = n==="exp" ? B("^", V("e"), a) : F(n, a, b); return pw ? B("^", f, pw) : f; }
      throw new Error("unexpected " + t.t); };
    const a = sum(); if(p < T.length) throw new Error("extra"); return a;
  }

  // ----- number -----
  const fact = (n)=>{ if(n < 0 || Math.abs(n - Math.round(n)) > 1e-9) return NaN; let r = 1; for(let i=2; i<=Math.round(n); i++) r *= i; return r; };
  function pow(a, b, t){                       // real odd roots of negatives: (-8)^(1/3) = -2
    if(a < 0 && Math.abs(b - Math.round(b)) > 1e-12){ for(const d of [3,5,7]) if(Math.abs(b*d - Math.round(b*d)) < 1e-12) return Math.round(b*d)%2 ? -Math.pow(-a, b) : Math.pow(-a, b); return NaN; }
    return Math.pow(a, b);
  }
  function ev(t, env){
    switch(t.k){
      case "n": return t.v;
      case "v": if(env && t.n in env) return env[t.n]; return t.n==="pi" ? Math.PI : t.n==="e" ? Math.E : t.n==="infinity" ? Infinity : NaN;
      case "neg": return -ev(t.a, env);
      case "+": return ev(t.a, env) + ev(t.b, env);
      case "-": return ev(t.a, env) - ev(t.b, env);
      case "*": return ev(t.a, env) * ev(t.b, env);
      case "/": return ev(t.a, env) / ev(t.b, env);
      case "^": return pow(ev(t.a, env), ev(t.b, env));
    }
    const a = ev(t.a, env);
    switch(t.n){ case "ln": return a > 0 ? Math.log(a) : NaN; case "log": { const b = t.b ? ev(t.b, env) : 10; return a > 0 ? Math.log(a)/Math.log(b) : NaN; }
      case "sec": return 1/Math.cos(a); case "csc": return 1/Math.sin(a); case "cot": return 1/Math.tan(a); case "fact": return fact(a); case "sqrt": return a < 0 ? NaN : Math.sqrt(a);
      default: return Math[t.n](a); }
  }
  const walk = (t, fn)=>{ fn(t); if(t.a) walk(t.a, fn); if(t.b) walk(t.b, fn); };
  const vars = (t)=>{ const s = new Set(); walk(t, x=>{ if(x.k==="v" && !["pi","e","infinity"].includes(x.n)) s.add(x.n); }); return [...s]; };
  const has = (t, v)=> vars(t).includes(v);
  const sub = (t, v, r)=> t.k==="v" ? (t.n===v ? {...r, par:true} : t) : t.k==="n" ? t : {...t, a:sub(t.a, v, r), ...(t.b ? {b:sub(t.b, v, r)} : {})};

  // ----- text for nerdamer, and back -----
  const PR = {"+":1, "-":1, neg:1.5, "*":2, "/":2, "^":3};
  function str(t, ner){
    const s = (x, min)=>{ const r = str(x, ner), q = PR[x.k]; return q && q < min || (min > 2.5 && x.k==="n" && x.v < 0) ? `(${r})` : r; };
    switch(t.k){ case "n": { const r = String(t.v); return r.includes("e") ? (ner ? `(${r.replace("e+","*10^").replace("e-","*10^-").replace("e","*10^")})` : r) : r; }
      case "v": return ner && t.n==="infinity" ? "Infinity" : t.n;
      case "neg": return "-" + s(t.a, 2);
      case "+": return `${s(t.a,1)} + ${s(t.b,1)}`; case "-": return `${s(t.a,1)} - ${s(t.b,1.8)}`;
      case "*": return `${s(t.a,2)}*${s(t.b,2.1)}`; case "/": return `${s(t.a,2)}/${s(t.b,2.6)}`;
      case "^": return `${s(t.a,3.1)}^${s(t.b,3.1)}`; }
    const a = str(t.a, ner);
    if(ner){ if(t.n==="ln") return `log(${a})`; if(t.n==="log") return `(log(${a})/log(${t.b ? str(t.b, ner) : 10}))`; if(t.n==="cbrt") return `((${a})^(1/3))`; if(t.n==="fact") return `factorial(${a})`; }
    if(t.n==="fact") return `${PR[t.a.k] ? `(${a})` : a}!`; if(t.n==="log" && t.b) return `log_${str(t.b)}(${a})`; if(t.n==="abs" && !ner) return `|${a}|`;
    return `${t.n}(${a})`;
  }

  // ----- numbers people can read -----
  function frac(x, max){ if(!isFinite(x)) return null; const s = x < 0 ? -1 : 1; x = Math.abs(x); let [h0, h1, k0, k1, b] = [0, 1, 1, 0, x]; for(let i=0; i<25; i++){ const a = Math.floor(b), h = a*h1 + h0, k = a*k1 + k0; if(k > (max||1000)) break; [h0, h1, k0, k1] = [h1, h, k1, k]; if(Math.abs(x - h/k) < 1e-11*Math.max(1, x)) return [s*h, k]; if(Math.abs(b - a) < 1e-13) break; b = 1/(b - a); } return null; }
  function fmt(x, sig){ if(x===Infinity) return "∞"; if(x===-Infinity) return "−∞"; if(!isFinite(x)) return "undefined"; if(Math.abs(x) < 1e-60) return "0"; const a = Math.abs(x); let s;
    if(a > .5 && Math.abs(x - Math.round(x)) < 1e-10*a && a < 1e12) s = String(Math.round(x));
    else if(a >= 1e7 || a < 1e-3){ const [m, e] = x.toExponential((sig||4)-1).split("e"); return `${m.replace(/\.?0+$/,"")} × 10^${+e}`.replace("-","−").replace("^-","^−"); }
    else s = String(+x.toPrecision(sig||6));
    const [i, d] = s.split("."); return (i.replace(/^-/,"").length > 4 ? i.replace(/\B(?=(\d{3})+(?!\d))/g,",") : i).replace("-","−") + (d ? "." + d : ""); }
  const num = (x)=>{ if(Math.abs(x) < 1e-12) x = 0; if(!isFinite(x)) return x > 0 ? V("infinity") : {k:"neg", a:V("infinity")}; const f = Math.abs(x - Math.round(x)) < 1e-11 ? null : frac(x, 400); const p = f ? B("/", N(Math.abs(f[0])), N(f[1])) : N(Math.abs(Math.abs(x - Math.round(x)) < 1e-10 ? Math.round(x) : +x.toPrecision(7))); return x < 0 ? {k:"neg", a:p} : p; };

  // ----- MathML: the browser draws real fractions and roots by itself -----
  const mo = (s)=>`<mo>${s}</mo>`, row = (s)=>`<mrow>${s}</mrow>`, paren = (s)=>row(mo("(") + s + mo(")"));
  const name = (n)=>{ const [a, ...b] = n.split("_"), g = GREEK[a.toLowerCase()] || a, x = g==="infinity" ? "<mi>∞</mi>" : `<mi>${g}</mi>`; return b.length ? `<msub>${x}<mi>${b.join("")}</mi></msub>` : x; };
  function ml(t){
    const w = (x, min)=> PR[x.k] && PR[x.k] < min ? paren(ml(x)) : ml(x);
    switch(t.k){
      case "n": { const s = fmt(t.v, 9), m = s.match(/^(.*) × 10\^(.*)$/); return m ? row(`<mn>${m[1]}</mn>${mo("×")}<msup><mn>10</mn><mn>${m[2]}</mn></msup>`) : `<mn>${s}</mn>`; }
      case "v": return name(t.n);
      case "neg": return row(mo("−") + w(t.a, 2));
      case "+": return row(ml(t.a) + (t.b.k==="neg" ? mo("−") + w(t.b.a, 2) : mo("+") + ml(t.b)));
      case "-": return row(ml(t.a) + mo("−") + w(t.b, 1.8));
      case "/": return `<mfrac>${ml(t.a)}${ml(t.b)}</mfrac>`;
      case "*": { const first = (x)=> x.k==="*" || x.k==="^" ? first(x.a) : x, last = (x)=> x.k==="*" ? last(x.b) : x, L = last(t.a), R = first(t.b), dot = R.k==="n" || (R.k==="/" && L.k!=="n") || (L.k==="/" && R.k==="/") || (L.k==="n" && R.k==="neg"); return row(w(t.a, 2) + (dot ? mo("·") : mo("&#8290;")) + w(t.b, 2)); }
      case "^": if(t.a.k==="f" && !["sqrt","cbrt","abs","fact"].includes(t.a.n) && t.b.k==="n" && !t.a.b) return row(`<msup><mi>${t.a.n}</mi>${ml(t.b)}</msup>` + arg(t.a.a));
        return `<msup>${PR[t.a.k] || (t.a.k==="f" && t.a.n!=="abs") ? paren(ml(t.a)) : ml(t.a)}${ml(t.b)}</msup>`;
    }
    if(t.n==="sqrt") return `<msqrt>${ml(t.a)}</msqrt>`; if(t.n==="cbrt") return `<mroot>${ml(t.a)}<mn>3</mn></mroot>`; if(t.n==="abs") return row(mo("|") + ml(t.a) + mo("|")); if(t.n==="fact") return row(w(t.a, 4) + mo("!"));
    if(/^a(sin|cos|tan)$/.test(t.n)) return row(`<msup><mi>${t.n.slice(1)}</mi><mn>−1</mn></msup>` + arg(t.a));
    if(t.n==="log" && t.b) return row(`<msub><mi>log</mi>${ml(t.b)}</msub>` + arg(t.a));
    return row(`<mi>${t.n}</mi>` + arg(t.a));
  }
  const arg = (a)=> mo("&#8289;") + paren(ml(a));
  const math = (...p)=> `<math>${p.map(x=>typeof x==="string" ? (/^</.test(x) ? x : mo(x.replace(/</g,"&lt;").replace(/>/g,"&gt;"))) : ml(x)).join("")}</math>`;

  // ----- tidy: turn "-cos(x)*x^2+2*cos(x)" into the order a teacher would write it, with real fractions -----
  const gcd = (a, b)=>{ a = Math.abs(a); b = Math.abs(b); while(b) [a, b] = [b, a%b]; return a||1; };
  function terms(t, s, out){ if(t.k==="+"){ terms(t.a, s, out); terms(t.b, s, out); } else if(t.k==="-"){ terms(t.a, s, out); terms(t.b, -s, out); } else if(t.k==="neg") terms(t.a, -s, out); else out.push([s, t]); return out; }
  function tidy(t){
    if(t.k==="n" || t.k==="v") return t;
    if(["+","-","neg"].includes(t.k)){
      const ts = terms(t, 1, []).map(([s, x])=>{ x = tidy(x); while(x.k==="neg"){ s = -s; x = x.a; } if(x.k==="n" && x.v < 0){ s = -s; x = N(-x.v); } return [s, x]; });
      const deg = (x)=>{ let d = 0, f = 0; const g = (y, m)=>{ if(y.k==="v" && !["pi","e"].includes(y.n)) d += m; else if(y.k==="^" && y.b.k==="n") g(y.a, m*y.b.v); else if(y.k==="*"){ g(y.a, m); g(y.b, m); } else if(y.k==="/"){ g(y.a, m); g(y.b, -m); } else if(y.k==="f" || y.k==="^") f = 1; }; g(x, 1); return [f, d]; };
      const anyF = ts.some(x=>deg(x[1])[0]); ts.forEach((x, i)=>x.o = [anyF ? 0 : 0, -deg(x[1])[1], i]); ts.sort((a, b)=> a.o[1]-b.o[1] || a.o[2]-b.o[2]);
      if(ts[0][0] < 0 && ts.length===2 && ts[1][0] > 0) ts.reverse();
      return ts.reduce((a, [s, x])=> !a ? (s < 0 ? {k:"neg", a:x} : x) : B(s < 0 ? "-" : "+", a, x), null);
    }
    if(t.k==="*" || t.k==="/" || t.k==="^"){
      let c = 1, d = 1, neg = false; const up = [], dn = [];
      const put = (x, e)=>{
        if(x.k==="*"){ put(x.a, e); put(x.b, e); } else if(x.k==="/"){ put(x.a, e); put(x.b, -e); } else if(x.k==="neg"){ if(e%2) neg = !neg; else if(e%1) return up.push([x, e]); put(x.a, e); }
        else if(x.k==="n" && Number.isInteger(e) && Math.abs(e) <= 6){ const v = Math.pow(x.v, Math.abs(e)); if(v < 0) neg = !neg; if(e > 0) c *= Math.abs(v); else d *= Math.abs(v); }
        else if(x.k==="^"){ const q = ev(x.b, {}); if(isFinite(q) && !vars(x.b).length && frac(q, 60) && !(x.a.k==="v" && x.a.n==="e")) put(x.a, e*q); else if(e < 0 && !(x.a.k==="v" && x.a.n==="e")) dn.push([x, -e]); else if(x.b.k==="neg" && e > 0 && x.a.k==="v" && x.a.n==="e" && false) dn.push([x, 1]); else (e < 0 ? dn : up).push([x, Math.abs(e)]); }
        else (e < 0 ? dn : up).push([x, Math.abs(e)]);
      };
      if(t.k==="^" && t.a.k==="v" && t.a.n==="e") return B("^", t.a, tidy(t.b));
      put(t, 1);
      if(t.k==="^" && up.length===1 && up[0][0]===t) return {...t, a:tidy(t.a), b:tidy(t.b)};
      if(Number.isInteger(c) && Number.isInteger(d)){ const g = gcd(c, d); c /= g; d /= g; }
      const rank = ([x])=> x.k==="v" ? (["pi","e"].includes(x.n) ? 0 : 1) : x.k==="^" ? 3 : x.k==="f" ? (x.n==="sqrt" ? 2 : 4) : 2;
      const one = ([x, e])=>{ x = x.k==="^" ? {...x, a:tidy(x.a), b:tidy(x.b)} : x.k==="f" ? {...x, a:tidy(x.a)} : tidy(x); if(e===1) return x; if(e===.5) return F("sqrt", x); if(Math.abs(e - 1/3) < 1e-9) return F("cbrt", x); const f = frac(e, 60); return B("^", x, f && f[1]!==1 ? B("/", N(f[0]), N(f[1])) : N(e)); };
      const mul = (n, l)=>{ l = l.slice().sort((a, b)=>rank(a)-rank(b)).map(one); let r = n===1 && l.length ? null : N(+n.toPrecision(12)); for(const x of l) r = r ? B("*", r, x) : x; return r; };
      let r = d===1 && !dn.length ? mul(c, up) : B("/", mul(c, up), mul(d, dn)); return neg ? {k:"neg", a:r} : r;
    }
    return {...t, a:tidy(t.a), ...(t.b ? {b:tidy(t.b)} : {})};
  }

  // ----- nerdamer, loaded when first needed -----
  let ner = null;
  const load = ()=> ner || (ner = typeof nerdamer!=="undefined" ? Promise.resolve() : new Promise((ok, no)=>{ const s = document.createElement("script"); s.src = "lib/nerdamer.min.js"; s.onload = ()=>ok(); s.onerror = ()=>{ ner = null; no(new Error("math library didn't load")); }; document.head.append(s); }));
  // run one nerdamer command and only trust it if it comes back finished and simple enough to read
  function cas(cmd, o){ let s; try{ s = String(nerdamer(cmd)); }catch(e){ return null; } if(/integrate|diff\(|limit|solve|factor\(|simplify|undefined|NaN|\bi\b/.test(s)) return null; try{ return tidy(parse(s, {ln:true, ...o})); }catch(e){ return null; } }
  // same value at random points? (the check used on every symbolic answer)
  function same(a, b, o){ const vs = [...new Set([...vars(a), ...vars(b)])], lo = (o||{}).lo ?? .3; let n = 0; for(let i=0; i<40 && n<8; i++){ const env = {}; vs.forEach((v, j)=>env[v] = lo + ((i*7.919 + j*3.31 + 1.7)%2.9)*(i%3===2 && !(o||{}).pos ? -1 : 1)); const x = ev(a, env), y = ev(b, env); if(!isFinite(x) || !isFinite(y)) continue; n++; if(Math.abs(x - y) > 1e-6*Math.max(1, Math.abs(x))) return false; } return n >= 3; }
  return {parse, ev, vars, has, sub, str, fmt, frac, num, ml, math, tidy, load, cas, same, N, V, F, B, GREEK, clean, gcd, terms, walk, fact};
})();
