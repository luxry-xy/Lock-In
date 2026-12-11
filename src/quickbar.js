// Lock In quick add: a floating glass bar (like Claude's quick entry) that drops over whatever page you're on.
// Used three ways: injected into normal web pages (background.js), on Lock In's own tab, and in the small
// fallback window for pages extensions can't touch (capture.html). Everything lives in a closed shadow root,
// so the page's styles can't change it and it can't change the page.
window.__lockinQuickBar = function(opts){
  opts = opts || {};
  const old = document.getElementById("__lockin_qb");
  if(old){ old.__close && old.__close(); return; }               // shortcut again = close it
  const accent = /^#[0-9a-f]{6}$/i.test(opts.accent || "") ? opts.accent : "#7c9cff";
  const n = parseInt(accent.slice(1), 16), lum = (0.299*(n>>16&255) + 0.587*(n>>8&255) + 0.114*(n&255)) / 255;
  const onAccent = lum > 0.62 ? "#111" : "#fff";
  const inWindow = !!opts.window;                                  // the fallback window: fill it, no outside area

  const host = document.createElement("div"); host.id = "__lockin_qb";
  host.style.cssText = "all:initial;position:fixed;inset:0;z-index:2147483647;pointer-events:none;";
  const root = host.attachShadow({mode:"closed"});
  root.innerHTML = `<style>
    :host{all:initial}
    *{box-sizing:border-box}
    .catch{position:fixed;inset:0;pointer-events:auto;background:transparent}
    .bar{position:fixed;left:50%;top:${inWindow ? "50%" : "16vh"};transform:translate(-50%,${inWindow ? "-50%" : "0"}) scale(.97);
      width:${inWindow ? "calc(100vw - 16px)" : "min(680px, 92vw)"};height:64px;display:flex;align-items:center;gap:12px;padding:0 10px 0 18px;
      border-radius:18px;pointer-events:auto;opacity:0;transition:opacity .16s ease, transform .2s cubic-bezier(.2,.9,.3,1.2);
      background:rgba(30,32,40,.72);-webkit-backdrop-filter:blur(24px) saturate(170%);backdrop-filter:blur(24px) saturate(170%);
      border:1px solid rgba(255,255,255,.10);box-shadow:0 24px 70px rgba(0,0,0,.45), 0 2px 8px rgba(0,0,0,.25), inset 0 1px 0 rgba(255,255,255,.06);
      font:16px/1.3 -apple-system,BlinkMacSystemFont,"SF Pro Text","Segoe UI",Inter,sans-serif;color:#eef0f5}
    .bar.on{opacity:1;transform:translate(-50%,${inWindow ? "-50%" : "0"}) scale(1)}
    .bar.out{opacity:0;transform:translate(-50%,${inWindow ? "-50%" : "-6px"}) scale(.98)}
    .mark{flex:0 0 auto;width:26px;height:26px;color:${accent}}
    input{all:unset;flex:1;min-width:0;font-size:19px;color:#eef0f5;caret-color:${accent};padding:6px 0}
    input::placeholder{color:rgba(238,240,245,.42)}
    .tip{flex:0 0 auto;font-size:12.5px;color:rgba(238,240,245,.45);white-space:nowrap;transition:opacity .15s}
    .tip b{font-weight:600;color:rgba(238,240,245,.7)}
    .go{flex:0 0 auto;width:44px;height:44px;border-radius:12px;border:none;display:grid;place-items:center;cursor:pointer;
      background:${accent};color:${onAccent};transition:transform .12s ease, opacity .15s ease, filter .15s}
    .go:hover{filter:brightness(1.08)} .go:active{transform:scale(.94)}
    .go:disabled{opacity:.35;cursor:default;filter:none}
    .go svg{width:20px;height:20px}
    .done{color:#6ee7b0;font-weight:600}
    @media (prefers-reduced-motion: reduce){ .bar{transition:opacity .1s} }
  </style>
  ${inWindow ? "" : `<div class="catch"></div>`}
  <div class="bar" role="dialog" aria-label="Lock In quick add">
    <svg class="mark" viewBox="0 0 24 24" fill="none" aria-hidden="true">
      <rect x="4.5" y="10.5" width="15" height="10" rx="3" fill="currentColor" opacity=".22"/>
      <rect x="4.5" y="10.5" width="15" height="10" rx="3" stroke="currentColor" stroke-width="1.8"/>
      <path d="M8 10.5V8a4 4 0 0 1 8 0v2.5" stroke="currentColor" stroke-width="1.8" stroke-linecap="round"/>
      <circle cx="12" cy="15.5" r="1.6" fill="currentColor"/>
    </svg>
    <input placeholder="Add a task… e.g. chem lab writeup 7-8" autocomplete="off" spellcheck="false" aria-label="New task">
    <span class="tip"><b>↵</b> add · <b>esc</b> close</span>
    <button class="go" type="button" aria-label="Add task" disabled>
      <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.4" stroke-linecap="round" stroke-linejoin="round"><path d="M12 19V5M5.5 11.5 12 5l6.5 6.5"/></svg>
    </button>
  </div>`;
  document.documentElement.appendChild(host);

  const bar = root.querySelector(".bar"), inp = root.querySelector("input"), go = root.querySelector(".go"), tip = root.querySelector(".tip");
  let closing = false;
  const close = ()=>{
    if(closing) return; closing = true;
    bar.classList.remove("on"); bar.classList.add("out");
    setTimeout(()=>{ host.remove(); if(inWindow) window.close(); }, 170);
    document.removeEventListener("keydown", onKey, true);
  };
  host.__close = close;
  const submit = ()=>{
    const text = inp.value.trim(); if(!text || inp.disabled) return;
    inp.disabled = true; go.disabled = true;
    const finish = ()=>{ tip.innerHTML = `<span class="done">Added ✓</span>`; tip.style.opacity = "1"; inp.value = text; setTimeout(close, 700); };
    try{ chrome.runtime.sendMessage({type:"capture", text}, ()=>{ void chrome.runtime.lastError; finish(); }); }
    catch(e){ finish(); }
  };
  // keep the page's own shortcuts from grabbing keys while you type
  const onKey = e=>{
    if(e.key==="Escape"){ e.preventDefault(); e.stopPropagation(); close(); }
  };
  inp.addEventListener("keydown", e=>{
    e.stopPropagation();
    if(e.key==="Enter" && !e.isComposing){ e.preventDefault(); submit(); }
    if(e.key==="Escape"){ e.preventDefault(); close(); }
  });
  ["keyup","keypress"].forEach(t=>inp.addEventListener(t, e=>e.stopPropagation()));
  inp.addEventListener("input", ()=>{ go.disabled = !inp.value.trim(); tip.style.opacity = inp.value ? "0" : "1"; });
  go.addEventListener("click", submit);
  const c = root.querySelector(".catch"); if(c) c.addEventListener("mousedown", close);
  document.addEventListener("keydown", onKey, true);
  requestAnimationFrame(()=>{ bar.classList.add("on"); inp.focus(); });
  setTimeout(()=>inp.focus(), 60);
};
