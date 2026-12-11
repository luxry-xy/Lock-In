// The fallback quick-add window (for pages extensions can't draw on): just the bar, filling the window.
chrome.storage.local.get("accent").then(({accent})=>window.__lockinQuickBar({accent, window:true}));
window.addEventListener("blur", ()=>setTimeout(()=>{ if(!document.hasFocus()) window.close(); }, 150));
