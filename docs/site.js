// Shared script for the Lock In website (index.html and guide.html)

// ▼▼ Change this to your GitHub username/repository ▼▼
const REPO = "luxry-xy/Lock-In";
// ▲▲ That's the only line you need to edit ▲▲

const GH = `https://github.com/${REPO}`;
const dl = (b)=> `${GH}/releases/latest/download/lock-in-${b}.zip`;
const NAMES = {chrome:"Chrome", brave:"Brave", edge:"Edge", opera:"Opera", firefox:"Firefox"};
const EXT = {chrome:"chrome://extensions", brave:"brave://extensions", edge:"edge://extensions", opera:"opera://extensions"};

document.querySelectorAll("[data-repo-link]").forEach(a=>{
  const p = a.dataset.path || "";
  a.href = GH + p;
  a.target = "_blank"; a.rel = "noopener";
});
document.querySelectorAll("[data-dl]").forEach(a=> a.href = dl(a.dataset.dl));

// figure out which browser you're on
function detect(){
  const ua = navigator.userAgent;
  if(/Firefox\//.test(ua)) return "firefox";
  if(/OPR\/|Opera/.test(ua)) return "opera";
  if(/Edg\//.test(ua)) return "edge";
  if(navigator.brave) return "brave";
  return "chrome";
}
const mine = detect();
document.querySelectorAll("[data-dl-mine]").forEach(a=>{ a.textContent = `Download for ${NAMES[mine]}`; a.href = dl(mine); });
const card = document.querySelector(`.bcard[data-b="${mine}"]`);
if(card){ card.classList.add("mine"); card.querySelector(".tag").textContent = "Your browser"; card.parentNode.prepend(card); }
const ff = document.getElementById("stepsFirefox"), cr = document.getElementById("stepsChromium"), ext = document.getElementById("extUrl");
if(mine==="firefox" && ff && cr){ ff.hidden = false; cr.hidden = true; }
else if(ext) ext.textContent = EXT[mine];

// nav border + reveal on scroll
const nav = document.getElementById("nav");
addEventListener("scroll", ()=> nav.classList.toggle("scrolled", scrollY > 10), {passive:true});
const io = new IntersectionObserver(es=>es.forEach(e=>{ if(e.isIntersecting){ e.target.classList.add("in"); io.unobserve(e.target); } }), {threshold:.12});
document.querySelectorAll(".reveal").forEach(el=>io.observe(el));
