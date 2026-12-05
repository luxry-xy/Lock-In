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
  function promptFor(idea, style){
    idea = String(idea||"").trim() || "a calm night sky with a slowly drifting moon and twinkling stars";
    return `Make me an animated SVG scene for a small widget on my study dashboard. Follow every rule below exactly and don't ask me any questions.

WHAT IT SHOWS
${idea}

STYLE
${STYLES[style] || STYLES.pixel}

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
        return true;
      }
    }
    img.style.display = "none"; vid.style.display = "none"; vid.pause(); cv.style.display = "";
    return false;
  }
  function renderSettings(){
    const custom = state.hole==="custom";
    $("sceneOpts").style.display = custom ? "" : "none";
    $("scenePrompt").value = promptFor($("sceneIdea").value, $("sceneStyle").value);
    $("sceneRemove").style.display = hasFile ? "" : "none";
    if(custom && !hasFile && !$("sceneMsg").textContent) $("sceneMsg").textContent = "No scene yet. The black hole stays until you choose a file.";
  }

  $("sceneIdea").addEventListener("input", renderSettings);
  $("sceneStyle").addEventListener("change", renderSettings);
  $("sceneCopy").onclick = async ()=>{
    const t = $("scenePrompt"); t.value = promptFor($("sceneIdea").value, $("sceneStyle").value); t.select();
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
