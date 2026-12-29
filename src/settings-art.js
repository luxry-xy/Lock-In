// Small pictures for each setting: layered cards with a soft shadow, and the part that changes
// glowing in your accent color. Drawn as SVG so they follow your theme. The website reuses this file.
const LOCKIN_ART = (()=>{
  const isMac = /Mac|iPhone|iPad/.test(navigator.platform || navigator.userAgent);
  const svg = (inner)=> `<svg viewBox="0 0 200 112" xmlns="http://www.w3.org/2000/svg" aria-hidden="true">${inner}</svg>`;
  const card = (x, y, w, h, extra="")=> `<rect class="k-card" x="${x}" y="${y}" width="${w}" height="${h}" rx="9" ${extra}/>`;
  const line = (x, y, w, o=1)=> `<rect class="k-line" x="${x}" y="${y}" width="${w}" height="5" rx="2.5" opacity="${o}"/>`;
  const arrow = (x1, x2, y)=> `<g class="k-arrow"><path d="M${x1} ${y}H${x2-4}"/><path d="M${x2-9} ${y-5}l6 5-6 5"/></g>`;
  const check = (cx, cy, r, hi=true)=> `<circle class="k-acc${hi?" k-hi":""}" cx="${cx}" cy="${cy}" r="${r}"/><path class="k-chk" d="M${cx-r*.45} ${cy}l${r*.32} ${r*.32} ${r*.58}-${r*.62}"/>`;
  const stars = (pts)=> pts.map(([x,y,r])=>`<circle class="k-star" cx="${x}" cy="${y}" r="${r||.9}"/>`).join("");

  return {
    // light and dark
    mode: svg(`
      <clipPath id="kmodeL"><rect x="0" y="0" width="100" height="112"/></clipPath>
      <clipPath id="kmodeR"><rect x="100" y="0" width="100" height="112"/></clipPath>
      <g clip-path="url(#kmodeL)"><rect class="k-card" x="22" y="14" width="156" height="72" rx="10" style="fill:#f4f5f8;stroke:#dfe2e8"/>
        <rect x="34" y="50" width="56" height="5" rx="2.5" fill="#c9ced8"/><rect x="34" y="62" width="40" height="5" rx="2.5" fill="#dde1e8"/>
        <circle cx="56" cy="32" r="7" fill="#f5b301"/>${[0,45,90,135,180,225,270,315].map(d=>`<path d="M56 32m${(Math.cos(d*Math.PI/180)*10).toFixed(1)} ${(Math.sin(d*Math.PI/180)*10).toFixed(1)}l${(Math.cos(d*Math.PI/180)*3).toFixed(1)} ${(Math.sin(d*Math.PI/180)*3).toFixed(1)}" stroke="#f5b301" stroke-width="2" stroke-linecap="round"/>`).join("")}</g>
      <g clip-path="url(#kmodeR)"><rect class="k-card" x="22" y="14" width="156" height="72" rx="10" style="fill:#171a21;stroke:#2a2f39"/>
        <rect x="110" y="50" width="56" height="5" rx="2.5" fill="#3a404c"/><rect x="110" y="62" width="40" height="5" rx="2.5" fill="#2c313b"/>
        <path d="M150 24a9 9 0 1 0 6 15a7 7 0 1 1-6-15z" fill="#e8eaf0"/></g>
      <path d="M100 14v72" stroke="var(--accent)" stroke-width="1.5" stroke-dasharray="3 3"/>
      <rect x="78" y="92" width="44" height="14" rx="7" class="k-line"/>
      <circle class="k-acc k-hi" cx="114" cy="99" r="5.5"/>`),

    // move sections around: one card lifts out of its column and slides to another
    layout: svg(`
      <rect class="k-card" x="20" y="10" width="160" height="16" rx="6"/>
      ${card(20,32,48,70)}${card(76,32,48,32)}${card(76,70,48,32,'opacity=".45" stroke-dasharray="4 3"')}${card(132,32,48,70)}
      ${line(28,42,30)}${line(28,54,22,.5)}${line(84,42,30)}${line(140,42,30)}${line(140,54,22,.5)}
      <g transform="translate(112 58) rotate(-6)"><rect class="k-card" x="0" y="0" width="48" height="30" rx="9" style="filter:drop-shadow(0 6px 8px rgba(0,0,0,.35))"/>
        <rect class="k-acc k-hi" x="8" y="10" width="30" height="5" rx="2.5"/><rect class="k-line" x="8" y="19" width="20" height="5" rx="2.5" opacity=".5"/></g>
      <path class="k-arrow" d="M102 86q6 6 12 0" fill="none"/>`),

    // buttons, checks and highlights change color
    accent: svg(`
      ${card(36,14,104,70,'opacity=".5"')}
      ${card(22,24,110,74)}
      ${check(40,44,7)}${line(54,41,58)}
      ${line(36,60,76,.55)}${line(36,70,54,.55)}
      <rect class="k-acc k-hi" x="34" y="80" width="42" height="11" rx="5.5"/>
      <g transform="translate(160 0)">
        <circle cx="0" cy="26" r="6" fill="#f05252"/><circle cx="0" cy="46" r="6" class="k-acc"/>
        <circle cx="0" cy="66" r="6" fill="#5ec8f0"/><circle cx="0" cy="86" r="6" fill="#5ee0a8"/>
        <circle class="k-ring k-hi" cx="0" cy="46" r="10"/></g>`),

    // the black hole turns into anything you want
    hole: svg(`
      ${stars([[14,20],[30,92,1.2],[70,18],[78,96],[8,64],[62,40,.7]])}
      <g transform="rotate(-16 44 58)"><ellipse cx="44" cy="58" rx="32" ry="8.5" fill="none" stroke="#c084fc" stroke-width="5"/></g>
      <circle cx="44" cy="58" r="13" fill="#000" stroke="#f5d0fe" stroke-width="1.4"/>
      <g transform="rotate(-16 44 58)"><path d="M12 58A32 8.5 0 0 0 76 58" fill="none" stroke="#fbcfe8" stroke-width="5"/></g>
      ${arrow(88,118,56)}
      ${card(126,20,60,72)}
      <rect class="k-dash k-hi" x="131" y="25" width="50" height="62" rx="7"/>
      <text class="k-big" x="156" y="68" text-anchor="middle">?</text>
      <path class="k-spark" d="M176 30l1.5 4 4 1.5-4 1.5-1.5 4-1.5-4-4-1.5 4-1.5z"/>
      <path class="k-spark" d="M138 78l1 2.6 2.6 1-2.6 1-1 2.6-1-2.6-2.6-1 2.6-1z"/>`),

    // fine-tune each color
    colors: svg(`
      ${card(18,18,118,78)}
      <text class="k-txt k-clock" x="34" y="52">9:41</text>
      ${line(34,64,82)}${line(34,74,60,.5)}
      <rect class="k-line" x="26" y="84" width="102" height="6" rx="3" opacity=".25"/>
      <g class="k-pins">
        <path d="M134 40H152"/><path d="M118 66H152"/></g>
      <circle class="k-txtc k-hi" cx="162" cy="40" r="9"/>
      <circle class="k-mutc" cx="162" cy="66" r="9"/>
      <circle class="k-cardc" cx="162" cy="90" r="9"/>`),

    // what's behind everything
    background: svg(`
      ${card(14,12,172,90)}
      <circle cx="24" cy="21" r="2.3" class="k-mutf"/><circle cx="31" cy="21" r="2.3" class="k-mutf"/><circle cx="38" cy="21" r="2.3" class="k-mutf"/>
      <clipPath id="kbgclip"><rect x="20" y="30" width="160" height="66" rx="6"/></clipPath>
      <g clip-path="url(#kbgclip)">
        <rect x="20" y="30" width="160" height="66" class="k-bgf"/>
        <rect x="100" y="30" width="80" height="66" class="k-accsoft"/>
        <circle cx="160" cy="46" r="7" class="k-acc k-hi"/>
        <path d="M100 96l24-30 16 18 10-10 30 22z" class="k-acc" opacity=".55"/>
        <path d="M20 96l30-26 22 26z" class="k-line" opacity=".7"/></g>
      <rect x="98" y="30" width="4" height="66" class="k-txtf"/>
      <circle cx="100" cy="63" r="6" class="k-card"/>`),

    // your own fonts: a big "Aa" in your heading font, with a subheading and body lines under it
    fonts: svg(`
      ${card(18,12,164,90)}
      <text x="34" y="62" style="font-family:var(--font-head);font-weight:700;font-size:40px;fill:var(--text)">Aa</text>
      <text x="96" y="40" style="font-family:var(--font-sub);font-weight:600;font-size:12px;fill:var(--muted)">Subheading</text>
      ${line(96,50,70)}${line(96,60,56,.6)}
      ${line(34,78,132,.8)}${line(34,88,96,.5)}
      <rect x="30" y="66" width="52" height="3" rx="1.5" class="k-acc k-hi"/>`),

    // got home late? the rest of the day slides over
    home: svg(`
      ${card(14,14,172,84)}
      <rect class="k-line" x="28" y="32" width="144" height="4" rx="2"/>
      <rect class="k-acc" x="28" y="32" width="88" height="4" rx="2" opacity=".6"/>
      <circle class="k-acc k-hi" cx="116" cy="34" r="7"/>
      <text class="k-small" x="116" y="54" text-anchor="middle">5:30</text>
      <rect class="k-line" x="28" y="66" width="34" height="18" rx="4" opacity=".35"/>
      <rect class="k-line" x="66" y="66" width="34" height="18" rx="4" opacity=".35"/>
      <rect class="k-acc" x="52" y="66" width="34" height="18" rx="4" opacity=".85"/>
      <rect class="k-acc" x="90" y="66" width="34" height="18" rx="4" opacity=".55"/>
      ${arrow(132,170,75)}`),

    // bedtime and balance: the day's work ends before the moon, the rest stays free
    balance: svg(`
      ${card(14,14,172,84)}
      <rect class="k-acc" x="28" y="34" width="38" height="16" rx="4" opacity=".85"/>
      <rect class="k-acc" x="70" y="34" width="30" height="16" rx="4" opacity=".55"/>
      <rect class="k-line" x="104" y="34" width="40" height="16" rx="4" opacity=".25"/>
      <path d="M148 26v52" stroke="var(--accent)" stroke-width="1.5" stroke-dasharray="3 3"/>
      <path class="k-acc k-hi" d="M168 36a8 8 0 1 1-8.5-8.5a6.2 6.2 0 0 0 8.5 8.5z"/>
      <rect class="k-line" x="28" y="62" width="70" height="5" rx="2.5" opacity=".6"/>
      <rect class="k-line" x="28" y="74" width="46" height="5" rx="2.5" opacity=".35"/>
      <text class="k-small" x="160" y="62" text-anchor="middle">bed</text>`),

    // add a task from any website
    quickadd: svg(`
      ${card(12,10,150,84,'opacity=".7"')}
      ${line(24,26,90,.4)}${line(24,38,120,.3)}${line(24,50,70,.3)}${line(24,62,104,.3)}
      ${card(70,48,118,40)}
      <rect class="k-bgf" x="78" y="57" width="80" height="22" rx="5"/>
      ${line(84,65.5,44,.8)}
      <circle class="k-acc k-hi" cx="172" cy="68" r="9"/><path class="k-chk" d="M168 68h8M172 64v8"/>
      <g transform="translate(14 74)"><rect class="k-key" width="${isMac?24:34}" height="22" rx="5"/><text class="k-keyt" x="${isMac?12:17}" y="15" text-anchor="middle">${isMac?"⌘":"Ctrl"}</text></g>
      <g transform="translate(${isMac?42:52} 74)"><rect class="k-key k-hi" width="22" height="22" rx="5"/><text class="k-keyt" x="11" y="15" text-anchor="middle">B</text></g>`),

    // focus session switches the blocker on
    lockin: svg(`
      <circle cx="54" cy="56" r="30" fill="none" class="k-ringbg"/>
      <circle cx="54" cy="56" r="30" fill="none" class="k-ringfg k-hi" stroke-dasharray="132 189" transform="rotate(-90 54 56)"/>
      <text class="k-txt k-mid" x="54" y="61" text-anchor="middle">25:00</text>
      ${arrow(92,116,56)}
      ${card(124,22,64,68)}
      ${line(134,36,40,.35)}${line(134,46,30,.35)}
      <circle cx="156" cy="68" r="13" fill="none" class="k-ringfg k-hi"/>
      <path d="M147 77l18-18" class="k-ringfg"/>`),



    // Start fades the timer into the black hole, full screen
    easy: svg(`
      ${card(14,22,172,68)}
      ${check(32,42,6,false)}${line(46,39,64)}
      <rect class="k-acc k-hi" x="26" y="60" width="62" height="18" rx="9"/><path d="M36 64.5l7 4.5-7 4.5z" fill="#fff"/><text class="k-tiny" x="49" y="72.5" style="fill:#fff">5 min</text>
      <rect class="k-line" x="98" y="67" width="76" height="4" rx="2" opacity=".5"/>`),
    lockart: svg(`
      <circle cx="44" cy="56" r="26" fill="none" class="k-ringbg"/>
      <circle cx="44" cy="56" r="26" fill="none" class="k-ringfg k-hi" stroke-dasharray="110 164" transform="rotate(-90 44 56)"/>
      <text class="k-txt k-mid" x="44" y="61" text-anchor="middle">25:00</text>
      ${arrow(78,102,56)}
      <rect x="110" y="14" width="80" height="84" rx="9" fill="#07060f" stroke="#2a2f39"/>
      ${stars([[120,26],[178,30],[124,86],[182,84,1.1],[150,22,.7]])}
      <g transform="rotate(-14 150 56)"><ellipse cx="150" cy="56" rx="30" ry="7" fill="none" class="k-ringfg k-hi" style="stroke-width:4"/></g>
      <circle cx="150" cy="55" r="9" fill="#000" stroke="#fff6fd" stroke-width="1.2"/>
      <g transform="rotate(-14 150 56)"><path d="M120 56 A30 7 0 0 0 180 56" fill="none" class="k-ringfg k-hi" style="stroke-width:4"/></g>`),

    // search bar suggestions
    search: svg(`
      ${card(20,14,160,26)}
      <circle cx="36" cy="27" r="5" fill="none" class="k-ringbg" style="stroke-width:2"/><path d="M39.5 30.5l4 4" class="k-ringbg" style="stroke-width:2"/>
      ${line(50,24.5,60)}
      ${card(20,46,160,54)}
      <rect class="k-accsoft k-hi" x="26" y="51" width="148" height="14" rx="4"/>
      ${line(34,55.5,74)}${line(34,72,96,.5)}${line(34,86,60,.5)}`),

    // classes, and which ones are big
    classes: svg(`
      ${card(22,10,156,26)}<text class="k-small k-txt" x="34" y="27">Math</text>
      <rect class="k-acc k-hi" x="134" y="16" width="34" height="14" rx="7"/><text class="k-tiny" x="151" y="26" text-anchor="middle">BIG</text>
      ${card(22,43,156,26)}<text class="k-small k-txt" x="34" y="60">History</text>
      <rect class="k-line" x="104" y="51" width="26" height="10" rx="5"/><rect class="k-line" x="134" y="51" width="34" height="10" rx="5"/>
      ${card(22,76,156,26)}<text class="k-small k-txt" x="34" y="93">Science</text>
      <rect class="k-line" x="120" y="84" width="48" height="10" rx="5"/>`),

    // a checklist block: one schedule block with a few things to check off
    routines: svg(`
      ${card(36,8,128,96)}
      <rect class="k-acc k-hi" x="36" y="8" width="4" height="96" rx="2"/>
      <text class="k-small k-txt" x="50" y="27">Daily routine</text><text class="k-tiny k-mutt" x="150" y="27" text-anchor="end">2/3</text>
      ${check(56,46,6)}${line(68,43.5,60,.9)}
      ${check(56,66,6)}${line(68,63.5,44,.9)}
      <circle class="k-line" cx="56" cy="86" r="6" opacity=".55"/>${line(68,83.5,52,.55)}`),

    // types of blocks in your schedule
    blocks: svg(`
      ${card(30,8,140,96)}
      ${[22,42,62,82].map(y=>`<text class="k-tiny k-mutt" x="40" y="${y+4}">${(y-2)/20+3}</text>`).join("")}
      <rect class="k-acc k-hi" x="56" y="16" width="104" height="17" rx="4"/>
      <text class="k-small k-on" x="64" y="28">Study</text>
      <rect class="k-line" x="56" y="37" width="104" height="17" rx="4"/>
      <text class="k-small k-mutt" x="64" y="49">Practice</text>
      <rect class="k-line" x="56" y="58" width="104" height="17" rx="4" opacity=".55"/>
      <text class="k-small k-mutt" x="64" y="70">Break</text>
      <rect class="k-line" x="56" y="79" width="104" height="17" rx="4"/>
      <text class="k-small k-mutt" x="64" y="91">Homework</text>`),

    // a Google calendar feeds your Coming up list
    todo: svg(`
      ${card(10,18,74,76)}
      <rect class="k-acc" x="10" y="18" width="74" height="12" rx="9" opacity=".25"/>
      ${[0,1,2,3].map(r=>[0,1,2,3,4].map(c=>`<rect class="k-line" x="${16+c*13}" y="${36+r*13}" width="10" height="10" rx="2" opacity="${(r*5+c)%6===2?1:.35}"/>`).join("")).join("")}
      <rect class="k-acc k-hi" x="42" y="49" width="10" height="10" rx="2"/>
      ${arrow(90,116,56)}
      ${card(122,18,68,76)}
      <text class="k-tiny k-mutt" x="130" y="32">COMING UP</text>
      ${check(134,48,5)}${line(144,45.5,36)}
      <circle cx="134" cy="64" r="5" fill="none" class="k-ringbg" style="stroke-width:1.5"/>${line(144,61.5,30,.6)}
      <circle cx="134" cy="80" r="5" fill="none" class="k-ringbg" style="stroke-width:1.5"/>${line(144,77.5,26,.6)}`),

    // Lock In and Google, both ways
    // a missed one that comes back until it's right
    mistakes: svg(`
      ${card(14,16,82,80)}
      ${[30,50].map(y=>`<path d="M24 ${y-4}l8 8M32 ${y-4}l-8 8" stroke="var(--muted)" stroke-width="2.2" stroke-linecap="round"/>`).join("")}${line(40,27.5,44)}${line(40,47.5,34,.7)}
      ${check(28,74,6)}${line(40,71.5,40)}
      <g class="k-arrow k-hi"><path d="M128 38a26 26 0 1 1-5 34"/><path d="M129 28v11h11"/></g>
      <text class="k-small" x="146" y="60" text-anchor="middle">again</text>`),
    // planned vs how long it really took
    guesses: svg(`
      ${card(14,14,172,84)}
      <text class="k-tiny k-mutt" x="26" y="32">PLANNED</text><rect class="k-line" x="26" y="38" width="76" height="10" rx="5"/>
      <text class="k-tiny k-mutt" x="26" y="66">REALLY TOOK</text><rect class="k-line" x="26" y="72" width="76" height="10" rx="5"/>
      <rect class="k-acc k-hi" x="98" y="72" width="38" height="10" rx="5"/><text class="k-small k-acct" x="144" y="81">+15 min</text>`),
    // your week in one card
    recap: svg(`
      ${card(14,14,172,84)}
      <text class="k-small" x="26" y="32">Your week</text>
      ${[14,24,18,30,22,34,12].map((h,i)=>`<rect class="${i===5?"k-acc k-hi":"k-line"}" x="${26+i*11}" y="${84-h}" width="7" height="${h}" rx="2.5"/>`).join("")}
      ${check(122,46,5,false)}${line(132,43.5,40)}${check(122,62,5,false)}${line(132,59.5,30,.7)}
      <circle cx="122" cy="78" r="5" fill="none" class="k-ringbg" style="stroke-width:1.5"/>${line(132,75.5,36,.5)}`),
    // days off, light plan, back to school
    schoolbreaks: svg(`
      ${card(14,14,172,84)}
      <rect class="k-acc" x="14" y="14" width="172" height="14" rx="9" opacity=".25"/>
      ${[0,1,2].map(r=>[0,1,2,3,4,5,6].map(c=>{ const n = r*7+c, off = n>=5 && n<=15; return `<rect class="${off?"k-accsoft":"k-line"}" x="${25+c*22}" y="${37+r*19}" width="18" height="14" rx="4" ${off?"":'opacity=".45"'}/>`; }).join("")).join("")}
      <g class="k-hi" stroke="var(--accent)" stroke-width="2" stroke-linecap="round"><circle class="k-acc" cx="100" cy="63" r="5.5"/>${[0,45,90,135,180,225,270,315].map(d=>{ const c=Math.cos(d*Math.PI/180), s=Math.sin(d*Math.PI/180); return `<path d="M${(100+c*9).toFixed(1)} ${(63+s*9).toFixed(1)}L${(100+c*12).toFixed(1)} ${(63+s*12).toFixed(1)}"/>`; }).join("")}</g>`),
    // backup: your schedule copied into a safe file
    backup: svg(`
      ${card(18,18,74,76)}${line(28,32,40)}${line(28,44,52,.7)}${line(28,56,46,.7)}${line(28,68,34,.5)}
      ${arrow(98,124,56)}
      <path class="k-card" d="M132 22h36l14 14v54a6 6 0 0 1-6 6h-44a6 6 0 0 1-6-6V28a6 6 0 0 1 6-6z"/>
      <path class="k-line" d="M168 22v14h14" style="fill:none;stroke:currentColor;opacity:.3"/>
      <path class="k-acc k-hi" d="M155 46l15 6v10c0 9-6.5 15-15 18-8.5-3-15-9-15-18V52z"/>
      <path class="k-chk" d="M148.5 62l4.5 4.5 9-9.5"/>`),
    phone: svg(`
      ${card(14,24,92,64)}${line(26,36,40)}${check(31,54,5)}${line(42,51.5,44,.6)}${check(31,72,5,false)}${line(42,69.5,34,.6)}
      ${arrow(110,134,56)}
      <rect class="k-card k-hi" x="140" y="10" width="46" height="92" rx="10"/>
      ${line(148,24,22)}${check(152,44,4)}${line(160,41.5,18,.6)}${check(152,60,4,false)}${line(160,57.5,16,.6)}
      <rect class="k-line" x="153" y="93" width="20" height="3" rx="1.5" opacity=".5"/>`),
    gsync: svg(`
      ${card(12,24,62,64)}
      ${check(26,42,5,false)}${line(36,39.5,28)}
      ${check(26,58,5,false)}${line(36,55.5,22)}
      <circle cx="26" cy="74" r="5" fill="none" class="k-ringbg" style="stroke-width:1.5"/>${line(36,71.5,26,.6)}
      <g class="k-arrow k-hi"><path d="M82 46H118"/><path d="M113 41l6 5-6 5"/><path d="M118 68H82"/><path d="M87 63l-6 5 6 5"/></g>
      ${card(126,24,62,64)}
      <rect class="k-acc" x="126" y="24" width="62" height="12" rx="9" opacity=".25"/>
      ${[0,1,2].map(r=>[0,1,2,3].map(c=>`<rect class="k-line" x="${133+c*13}" y="${42+r*14}" width="10" height="10" rx="2" opacity=".45"/>`).join("")).join("")}
      <rect class="k-acc" x="146" y="56" width="10" height="10" rx="2"/>`),


    // other calendars show up in your day
    calendars: svg(`
      ${card(22,12,60,52,'opacity=".6"')}
      ${card(12,24,60,52)}
      <rect class="k-acc" x="12" y="24" width="60" height="11" rx="9" opacity=".3"/>
      ${[0,1,2].map(r=>[0,1,2].map(c=>`<rect class="k-line" x="${20+c*16}" y="${41+r*11}" width="12" height="7" rx="2" opacity=".45"/>`).join("")).join("")}
      ${arrow(84,112,56)}
      ${card(118,20,72,74)}
      <rect class="k-accsoft k-hi" x="124" y="28" width="60" height="16" rx="4"/>
      <text class="k-tiny k-acct" x="129" y="39">4:00</text>${line(150,33.5,28)}
      <text class="k-tiny k-mutt" x="129" y="58">6:30</text>${line(150,52.5,24,.6)}
      ${check(132,74,5,false)}${line(142,71.5,36,.6)}`),

    // the guided tour
    tour: svg(`
      ${card(12,12,176,88,'opacity=".55"')}
      ${line(26,28,60,.4)}${line(26,40,90,.3)}${line(26,80,70,.3)}
      <rect class="k-dash k-hi" x="96" y="44" width="70" height="30" rx="8"/>
      ${line(104,56,48)}
      ${card(30,52,58,32)}${line(38,61,40)}${line(38,71,26,.5)}
      <path class="k-arrowf" d="M88 64l7-4v8z"/>`)
  };
})();
