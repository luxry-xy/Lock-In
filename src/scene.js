// Your own scene in place of the black hole (Settings → Colors → Black hole → My own scene).
// You describe what you want, copy a ready-made prompt into Claude, and it makes an animated SVG.
// You pick that file here and it plays where the black hole was. The file stays in this browser
// (IndexedDB, because a video can be too big for normal extension storage).
// SVGs are shown as images, so any scripts inside them never run.
const SceneCustom = (()=>{
  const DB = "lockin-scene";
  const db = ()=> new Promise((res, rej)=>{ const r = indexedDB.open(DB, 1); r.onupgradeneeded = ()=>r.result.createObjectStore("media"); r.onsuccess = ()=>res(r.result); r.onerror = ()=>rej(r.error); });
  const run = async (mode, fn)=>{ const d = await db(); return new Promise((res, rej)=>{ const tx = d.transaction("media", mode), q = fn(tx.objectStore("media")); tx.oncomplete = ()=>res(q && q.result); tx.onerror = ()=>rej(tx.error); }); };
  const get = ()=> run("readonly", s=>s.get("scene"));
  const put = (blob)=> run("readwrite", s=>s.put(blob, "scene"));
  const del = ()=> run("readwrite", s=>s.delete("scene"));
  let url = "", hasFile = false;

  const STYLES = {
    pixel: "Pixel-art look: draw everything from small square blocks (use shape-rendering=\"crispEdges\"), with a limited palette of about 8 to 12 colors.",
    flat:  "Flat, minimal look: simple clean shapes, smooth curves, no outlines or textures, and a small palette of 4 to 6 colors.",
    soft:  "Soft, glowing look: gentle gradients, blurred glows (feGaussianBlur filters), and calm, dreamy colors.",
  };
  // the page's current colors, as #hex (so the prompt and the tint use whatever theme you have on)
  function cssHex(v){
    const d = document.createElement("div"); d.style.color = `var(${v})`; document.body.appendChild(d);
    const m = getComputedStyle(d).color.match(/[\d.]+/g); d.remove();
    return m ? "#" + m.slice(0,3).map(x=>(+x|0).toString(16).padStart(2,"0")).join("") : "";
  }
  function colorsLine(){
    const a = cssHex("--accent"), bg = cssHex("--bg"), card = cssHex("--card");
    return `\nCOLORS\nMatch my dashboard's theme. Build the palette around my accent color ${a}: use it, plus lighter and darker shades of it, for the main subject, highlights and glows. Keep the background dark, close to ${bg} and ${card}. Only add other colors if they're small and quiet.\n`;
  }
  function promptFor(idea, style, useTheme){
    idea = String(idea||"").trim() || "a calm night sky with a slowly drifting moon and twinkling stars";
    return `Make me an animated SVG scene for a small widget on my study dashboard. Follow every rule below exactly and don't ask me any questions.

WHAT IT SHOWS
${idea}

STYLE
${STYLES[style] || STYLES.pixel}
${useTheme ? colorsLine() : ""}
RULES
- One self-contained SVG file. It must start with: <svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 600 400" preserveAspectRatio="xMidYMid slice">
- Animate only with CSS @keyframes inside a <style> tag, or with SMIL (<animate>, <animateTransform>, <animateMotion>). No JavaScript and no <script> tag. No external images, links or fonts.
- Every animation loops forever. Keep the motion slow and smooth (loops of about 6 to 30 seconds) so it's calm to look at while studying. No flashing.
- Fill the whole 600×400 area with a background color or gradient (no transparent areas). Keep it fairly dark overall.
- Keep the main subject near the middle. The widget may crop up to 80 px off any side.
- Keep the file under 300 KB.

OUTPUT
Give me the finished SVG as a downloadable file named scene.svg. If you can't make files, give me one complete code block I can save as scene.svg. Don't explain it.`;
  }

  // show my scene in the card (or put the black hole back)
  async function show(on){
    const img = $("sceneImg"), vid = $("sceneVid"), cv = $("orbitCanvas");
    if(on){
      let blob = null; try{ blob = await get(); }catch(e){}
      hasFile = !!blob;
      if(blob){
        if(url) URL.revokeObjectURL(url);
        url = URL.createObjectURL(blob);
        const isVid = /^video\//.test(blob.type);
        img.style.display = isVid ? "none" : "block"; vid.style.display = isVid ? "block" : "none";
        if(isVid){ vid.src = url; vid.play().catch(()=>{}); } else { vid.pause(); img.src = url; }
        cv.style.display = "none";
        tint(state.sceneTint ? [img, vid] : null);
        return true;
      }
    }
    img.style.display = "none"; vid.style.display = "none"; vid.pause(); cv.style.display = ""; tint(null);
    return false;
  }
  // "Tint my scene to match my theme": a duotone recolor. Dark parts become your background color,
  // the main shapes become your accent, and the brightest bits a light version of it, so it stays vivid.
  function tint(els){
    const img = $("sceneImg"), vid = $("sceneVid");
    $("sceneTint").style.display = "none";
    if(!els){ img.style.filter = vid.style.filter = ""; return; }
    const hexRgb = h=>[1,3,5].map(i=>parseInt(h.slice(i,i+2),16)/255);
    const bg = hexRgb(cssHex("--bg") || "#0b0d12"), ac = hexRgb(cssHex("--accent") || "#7c9cff");
    const lt = ac.map(v=>v + (1-v)*.7);
    let f = document.getElementById("sceneDuo");
    if(!f){
      const svg = document.createElementNS("http://www.w3.org/2000/svg", "svg");
      svg.setAttribute("width", "0"); svg.setAttribute("height", "0"); svg.style.position = "absolute";
      svg.innerHTML = `<filter id="sceneDuo" color-interpolation-filters="sRGB">
        <feColorMatrix type="matrix" values=".33 .5 .17 0 0  .33 .5 .17 0 0  .33 .5 .17 0 0  0 0 0 1 0"/>
        <feComponentTransfer><feFuncR type="table"/><feFuncG type="table"/><feFuncB type="table"/></feComponentTransfer></filter>`;
      document.body.appendChild(svg); f = document.getElementById("sceneDuo");
    }
    // most scenes are dark, so the accent lands at about a third of the way up the brightness range
    ["R","G","B"].forEach((ch, i)=> f.querySelector("feFunc"+ch).setAttribute("tableValues", [bg[i], ac[i]*.55 + bg[i]*.45, ac[i], lt[i], lt[i]].map(v=>v.toFixed(3)).join(" ")));
    img.style.filter = vid.style.filter = "url(#sceneDuo)";
  }
  function renderSettings(){
    const custom = state.hole==="custom";
    $("sceneOpts").style.display = custom ? "" : "none";
    $("scenePrompt").value = promptFor($("sceneIdea").value, $("sceneStyle").value, $("sceneUseTheme").checked);
    $("sceneRemove").style.display = hasFile ? "" : "none";
    $("sceneMatch").style.display = hasFile ? "" : "none";
    $("sceneTintRow").style.display = hasFile ? "" : "none";
    $("sceneTintOn").checked = !!state.sceneTint;
    if(custom && !hasFile && !$("sceneMsg").textContent) $("sceneMsg").textContent = "No scene yet. The black hole stays until you choose a file.";
  }

  $("sceneIdea").addEventListener("input", renderSettings);
  $("sceneStyle").addEventListener("change", renderSettings);
  $("sceneUseTheme").addEventListener("change", renderSettings);
  // scene matches the theme: recolor it with your accent color (keeps its light and dark parts)
  $("sceneTintOn").addEventListener("change", async e=>{ state.sceneTint = e.target.checked; await save("sceneTint"); applyHoleTheme(); });

  // theme matches the scene: find the scene's main color and make it your accent
  function pickColor(el){
    const W = 96, H = 64, c = document.createElement("canvas"); c.width = W; c.height = H;
    const x = c.getContext("2d", {willReadFrequently:true}); x.drawImage(el, 0, 0, W, H);
    const px = x.getImageData(0, 0, W, H).data, bins = Array.from({length:24}, ()=>({w:0, r:0, g:0, b:0}));
    for(let i=0; i<px.length; i+=4){
      const r = px[i]/255, g = px[i+1]/255, b = px[i+2]/255, mx = Math.max(r,g,b), mn = Math.min(r,g,b), l = (mx+mn)/2, d = mx-mn;
      if(px[i+3] < 128 || d < .12 || l < .12 || l > .92) continue;           // skip grays, near-black, near-white
      const sat = d / (1 - Math.abs(2*l - 1));
      let h = mx===r ? ((g-b)/d) % 6 : mx===g ? (b-r)/d + 2 : (r-g)/d + 4; h = (h*60 + 360) % 360;
      const bin = bins[Math.floor(h/15)], w = sat * (0.4 + l);              // bright, colorful pixels count more
      bin.w += w; bin.r += px[i]*w; bin.g += px[i+1]*w; bin.b += px[i+2]*w;
    }
    const top = bins.reduce((a,b)=>b.w > a.w ? b : a);
    if(top.w < 1) return null;                                              // the scene is basically gray
    let [r,g,b] = [top.r, top.g, top.b].map(v=>v/top.w);
    // make it readable as an accent: not too dark, not washed out
    const mx = Math.max(r,g,b), k = mx < 170 ? 170/mx : 1; [r,g,b] = [r,g,b].map(v=>Math.min(255, Math.round(v*k)));
    return "#" + [r,g,b].map(v=>v.toString(16).padStart(2,"0")).join("");
  }
  $("sceneMatch").onclick = async ()=>{
    const vid = $("sceneVid"), el = vid.style.display==="block" ? vid : $("sceneImg");
    if(el===$("sceneImg") && !el.complete) await new Promise(res=>el.onload = res);
    let hex = null; try{ hex = pickColor(el); }catch(e){}
    if(!hex){ $("sceneMsg").textContent = "Couldn't find a clear color in your scene. Pick an accent above instead."; return; }
    const before = state.accent;
    if(state.sceneTint){ state.sceneTint = false; await save("sceneTint"); }  // a tinted scene would just copy the old accent
    await setAccent(hex);
    $("sceneMsg").innerHTML = `Your accent is now <b style="color:${hex}">${hex}</b>, from your scene ✓ <a href="#" id="sceneUndo">Undo</a>`;
    $("sceneUndo").onclick = async ev=>{ ev.preventDefault(); await setAccent(before); $("sceneMsg").textContent = "Back to your old accent."; };
  };
  $("sceneCopy").onclick = async ()=>{
    const t = $("scenePrompt"); t.value = promptFor($("sceneIdea").value, $("sceneStyle").value, $("sceneUseTheme").checked); t.select();
    try{ await navigator.clipboard.writeText(t.value); }catch(_){ document.execCommand("copy"); }
    $("sceneCopy").textContent = "Copied ✓"; setTimeout(()=>$("sceneCopy").textContent = "Copy prompt", 1600);
  };
  $("scenePick").onclick = ()=>$("sceneFile").click();
  $("sceneFile").onchange = async (e)=>{
    const f = e.target.files[0]; e.target.value = ""; if(!f) return;
    const okType = /^(image\/(svg\+xml|gif|webp|png|jpeg)|video\/(mp4|webm))$/.test(f.type) || /\.svg$/i.test(f.name);
    if(!okType){ $("sceneMsg").textContent = "That file type won't work. Use SVG, GIF, WebP, PNG, JPG, MP4 or WebM."; return; }
    if(f.size > 50*1024*1024){ $("sceneMsg").textContent = `That file is ${Math.round(f.size/1048576)} MB. Keep it under 50 MB.`; return; }
    const blob = /\.svg$/i.test(f.name) && f.type!=="image/svg+xml" ? new Blob([await f.arrayBuffer()], {type:"image/svg+xml"}) : f;
    try{
      await put(blob); hasFile = true;
      state.hole = "custom"; await save("hole");
      $("sceneMsg").textContent = `Using ${f.name} ✓`;
      applyHoleTheme();
    }catch(err){ $("sceneMsg").textContent = "Couldn't save that file. Try a smaller one."; }
  };
  $("sceneRemove").onclick = async ()=>{
    try{ await del(); }catch(e){}
    hasFile = false; $("sceneMsg").textContent = "Removed. The black hole is back.";
    state.hole = "original"; await save("hole"); applyHoleTheme();
  };

  return { show, renderSettings, promptFor };
})();
// this file loads after app.js; if your saved choice is "My own scene", show it now
if(typeof state!=="undefined" && state.hole==="custom") applyHoleTheme();
