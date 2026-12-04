const t = document.getElementById("t"), h = document.getElementById("h");
t.focus();
t.addEventListener("keydown", e=>{
  if(e.key==="Escape") window.close();
  if(e.key==="Enter" && t.value.trim()){
    chrome.runtime.sendMessage({type:"capture", text:t.value}, ()=>{ h.innerHTML = '<span class="ok">Added to Lock In ✓</span>'; t.disabled = true; setTimeout(()=>window.close(), 600); });
  }
});
