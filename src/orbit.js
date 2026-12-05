// Pixel-art black hole for the space under Notes, drawn in code (no images) at low resolution and
// scaled up with crisp pixels. A tilted accretion disk (white-hot inside, pink, then purple) wraps
// around the hole; the far side of the disk is bent up and over the top by the hole's gravity, the way
// real black holes look. Streaks in the disk rotate, loose particles spiral in and vanish, and the whole
// thing drifts slowly around the card. No background. Only animates while it's on screen (~15 fps).
const OrbitScene = (()=>{
  const PX = 2;                                            // one art pixel = 2 screen pixels (finer than before)
  // disk colors from outside in, plus the photon ring
  const hexRGB = (h)=>[parseInt(h.slice(1,3),16),parseInt(h.slice(3,5),16),parseInt(h.slice(5,7),16)];
  const ORIGINAL = {
    disk: ["#2c1d55","#4a2a86","#7a37a8","#b44bbf","#e070d0","#ff9fe0","#ffd2f2","#fff6fd"].map(hexRGB),
    glow: [90,45,150], haze: [44,26,92], parts: ["#ffd2f2","#b9a6ff","#ffffff"], stars: [[255,155,232],[170,160,255]]
  };
  let DISK = ORIGINAL.disk, GLOW = ORIGINAL.glow, HAZE = ORIGINAL.haze, PCOLS = ORIGINAL.parts, STARS = ORIGINAL.stars;
  // "Match my theme": the same look, built from your accent color — dark at the edge, your accent in the middle, white-hot inside
  const mixRGB = (a, b, k)=> a.map((v,i)=>Math.round(v + (b[i]-v)*k));
  const toHex = (c)=> "#" + c.map(v=>v.toString(16).padStart(2,"0")).join("");
  function themeFrom(acc){
    const dark = [12,8,26], white = [255,255,255];
    return {
      disk: [mixRGB(acc,dark,.78), mixRGB(acc,dark,.6), mixRGB(acc,dark,.4), mixRGB(acc,dark,.18), acc, mixRGB(acc,white,.38), mixRGB(acc,white,.68), mixRGB(acc,white,.93)],
      glow: mixRGB(acc,dark,.45), haze: mixRGB(acc,[10,8,22],.62),
      parts: [toHex(mixRGB(acc,white,.7)), toHex(mixRGB(acc,white,.45)), "#ffffff"], stars: [mixRGB(acc,white,.35), mixRGB(acc,white,.6)]
    };
  }
  const BAYER = [[0,8,2,10],[12,4,14,6],[3,11,1,9],[15,7,13,5]];
  const TILT = .30, ROT = -.38;                            // disk seen almost edge-on, tipped diagonally
  let cv, ctx, img, W = 0, H = 0, raf = 0, last = 0, t0 = 0, visible = false, bgRGB = [23,26,33];
  let parts = [], sky = null, SW = 0, SH = 0;
  // ---- moving background: a dim nebula + stars, a bit bigger than the card, that drifts and wraps ----
  const vhash = (x,y)=>{ const s = Math.sin(x*127.1 + y*311.7)*43758.5453; return s - Math.floor(s); };
  function vnoise(x, y){
    const xi = Math.floor(x), yi = Math.floor(y), xf = x-xi, yf = y-yi, u = xf*xf*(3-2*xf), v = yf*yf*(3-2*yf);
    const a = vhash(xi,yi), b = vhash(xi+1,yi), c = vhash(xi,yi+1), d = vhash(xi+1,yi+1);
    return a + (b-a)*u + (c-a)*v + (a-b-c+d)*u*v;
  }
  function buildSky(){
    SW = Math.round(W*1.5); SH = Math.round(H*1.5); sky = new Uint8ClampedArray(SW*SH*3);
    for(let y=0; y<SH; y++) for(let x=0; x<SW; x++){
      // seamless: blend noise sampled at wrapped positions so the edges tile
      const fx = x/SW, fy = y/SH, sc = 3.2;
      const n = (vnoise(fx*sc*4, fy*sc*4)*(1-fx)*(1-fy) + vnoise((fx-1)*sc*4, fy*sc*4)*fx*(1-fy) + vnoise(fx*sc*4, (fy-1)*sc*4)*(1-fx)*fy + vnoise((fx-1)*sc*4, (fy-1)*sc*4)*fx*fy);
      const m = Math.max(0, n - .45)*1.6, dith = BAYER[y&3][x&3]/16 - .5;
      const k = Math.max(0, Math.min(1, m + dith*.06));
      let r = 10 + (HAZE[0]-10)*k, g = 8 + (HAZE[1]-8)*k, b = 22 + (HAZE[2]-22)*k;       // deep navy → haze
      const i = (y*SW + x)*3; sky[i] = r; sky[i+1] = g; sky[i+2] = b;
    }
    const n = Math.round(SW*SH/90);
    for(let j=0; j<n; j++){
      const x = Math.floor(Math.random()*SW), y = Math.floor(Math.random()*SH), i = (y*SW + x)*3;
      const c = Math.random()<.12 ? STARS[0] : Math.random()<.15 ? STARS[1] : [230,236,255];
      const b = .35 + Math.random()*.65;
      sky[i] = c[0]*b; sky[i+1] = c[1]*b; sky[i+2] = c[2]*b;
    }
  }
  function skyAt(x, y){
    const xi = ((Math.floor(x) % SW) + SW) % SW, yi = ((Math.floor(y) % SH) + SH) % SH, i = (yi*SW + xi)*3;
    return [sky[i], sky[i+1], sky[i+2]];
  }
  const rnd = (a, b)=> a + Math.random()*(b-a);
  const hash = (x)=>{ const s = Math.sin(x*127.1)*43758.5453; return s - Math.floor(s); };

  const RH = ()=> Math.max(5, Math.round(Math.min(W*.15, H*.13)));   // event horizon radius (art pixels): sized to fill the card, the disk tips may run off the sides
  function spawn(p, anywhere){
    const rh = RH();
    p.r = anywhere ? rnd(rh*1.3, rh*7) : rnd(rh*4.5, rh*7.5);
    p.a = rnd(0, Math.PI*2); p.w = rnd(.75, 1.3); p.px = null; p.py = null;
    p.c = Math.random() < .5 ? PCOLS[0] : Math.random() < .5 ? PCOLS[1] : PCOLS[2];
    return p;
  }

  function frame(now){
    raf = requestAnimationFrame(frame);
    if(!visible || document.hidden || now - last < 66) return;
    const dt = last ? Math.min(.12, (now-last)/1000) : 0; last = now;
    const t = (now - t0)/1000, rh = RH();
    // drift slowly around the card
    const inner = rh*1.55, outer = rh*4.3;
    // drift slowly around the card, but keep the whole disk on screen
    const ax = Math.max(0, W/2 - outer - 3), ay = Math.max(0, H/2 - outer*.62 - 3);
    const cx = W/2 + (Math.sin(t*.09)*.82 + Math.sin(t*.23)*.18)*ax;
    const cy = H/2 + Math.sin(t*.14 + 1)*ay;
    const cr = Math.cos(ROT), sr = Math.sin(ROT);
    // the background drifts on its own and shifts with the hole (it moves with it, a bit slower)
    const skyX = t*1.6 - cx*.55, skyY = t*.6 - cy*.55;
    const d = img.data;
    for(let y=0; y<H; y++) for(let x=0; x<W; x++){
      const i = (y*W + x)*4;
      const dx = x + .5 - cx, dy = y + .5 - cy;
      const dist = Math.hypot(dx, dy);
      // rotate into the disk's frame, then undo the tilt to get disk-plane coordinates
      const ux = dx*cr + dy*sr, uy = (-dx*sr + dy*cr);
      const rr = Math.hypot(ux, uy/TILT), ang = Math.atan2(uy/TILT, ux);
      const dith = BAYER[y&3][x&3]/16;
      let col = null;
      // disk brightness: hotter toward the middle, with rotating streaks (inner parts spin faster)
      const diskAt = (r, a)=>{
        if(r < inner || r > outer) return -1;
        const f = (r - inner)/(outer - inner);                       // 0 inside … 1 outside
        const spin = a + t*(1.6/Math.max(.35, f+.2));
        const streak = Math.sin(spin*3 + r*.9)*.5 + Math.sin(spin*7 - r*.35)*.25 + (hash(Math.floor(r*1.3))-.5)*.4;
        let v = (1 - f)*1.05 + streak*.22 - Math.max(0, f-.75)*1.2;
        return Math.max(0, Math.min(.999, v + (dith-.5)*.18));
      };
      if(uy > 0){                                                   // near half of the disk: in front of everything
        const v = diskAt(rr, ang); if(v >= 0) col = DISK[Math.floor(v*DISK.length)];
      }
      if(!col && dist < rh) col = [0,0,0];                          // the hole
      if(!col && dist < rh + 1.25) col = DISK[(Math.sin(Math.atan2(dy,dx)*5 + t*2) > -.6) ? 7 : 6];   // photon ring
      if(!col && uy <= 0){                                          // far half of the disk (hidden behind the hole)
        const v = diskAt(rr, ang); if(v >= 0) col = DISK[Math.floor(v*DISK.length)];
      }
      if(!col){
        // the sky behind it, bent by gravity: close to the hole you see light from further out, pulled around it
        const bend = dist > 0 ? Math.max(0, dist - rh*rh*2.2/dist) / dist : 0;
        const sx = cx + dx*bend + skyX, sy = cy + dy*bend + skyY;
        col = skyAt(sx, sy);
        if(dist < rh*2.8){                                              // faint purple glow around the hole
          const g = Math.max(0, 1 - (dist - rh)/(rh*1.8))*.55;
          if(g > dith*.8) col = [col[0] + (GLOW[0]-col[0])*g, col[1] + (GLOW[1]-col[1])*g, col[2] + (GLOW[2]-col[2])*g];
        }
      }
      d[i] = col[0]; d[i+1] = col[1]; d[i+2] = col[2]; d[i+3] = 255;
    }
    ctx.putImageData(img, 0, 0);
    // loose particles: orbit in the disk's plane and spiral in — faster the closer they get
    for(const p of parts){
      const k = Math.max(.2, p.r/rh);
      p.a += dt*p.w*2.4/Math.pow(k, 1.15);
      p.r -= dt*(2.5 + 40/Math.pow(k, 1.5))*p.w;
      if(p.r < rh*1.05){ spawn(p, false); continue; }
      const ux = Math.cos(p.a)*p.r, uy = Math.sin(p.a)*p.r*TILT;
      const x = cx + ux*cr - uy*sr, y = cy + ux*sr + uy*cr;
      const hidden = Math.sin(p.a) < 0 && Math.hypot(x-cx, y-cy) < rh;   // behind the hole
      if(!hidden){
        ctx.fillStyle = p.c;
        if(p.px!=null && Math.hypot(x-p.px, y-p.py) < 6){                 // tiny trail
          const n = Math.ceil(Math.hypot(x-p.px, y-p.py));
          for(let j=0;j<=n;j++) ctx.fillRect(Math.round(p.px+(x-p.px)*j/n), Math.round(p.py+(y-p.py)*j/n), 1, 1);
        } else ctx.fillRect(Math.round(x), Math.round(y), 1, 1);
      }
      p.px = x; p.py = y;
    }
  }

  function resize(){
    const rect = cv.getBoundingClientRect();
    const w = Math.max(40, Math.round(rect.width/PX)), h = Math.max(30, Math.round(rect.height/PX));
    if(w===W && h===H) return;
    W = w; H = h; cv.width = W; cv.height = H; img = ctx.createImageData(W, H); last = 0; buildSky();
    const m = (getComputedStyle(cv.parentElement).backgroundColor||"").match(/\d+/g);
    if(m) bgRGB = m.slice(0,3).map(Number);
    parts = Array.from({length: Math.round(W*H/110)}, ()=>spawn({}, true));
  }
  function setTheme(acc){                     // acc = [r,g,b] to match your theme, or null for the original colors
    const p = acc ? themeFrom(acc) : ORIGINAL;
    DISK = p.disk; GLOW = p.glow; HAZE = p.haze; PCOLS = p.parts; STARS = p.stars;
    if(W){ buildSky(); parts.forEach(q=>{ q.c = Math.random() < .5 ? PCOLS[0] : Math.random() < .5 ? PCOLS[1] : PCOLS[2]; }); }
  }
  return {
    setTheme,
    start(canvas){
      // start in the colors you picked last time (saved by the page), before your settings have even loaded
      try{ const c = localStorage.getItem("lockin-hole"); if(c) setTheme(JSON.parse(c)); }catch(e){}
      cv = canvas; ctx = cv.getContext("2d"); t0 = performance.now();
      resize();
      new ResizeObserver(()=>resize()).observe(cv);
      new IntersectionObserver(es=>{ visible = es.some(e=>e.isIntersecting); }, {threshold:0}).observe(cv);
      raf = requestAnimationFrame(frame);
    }
  };
})();
// start once the page is idle, so it never slows down opening a tab
(window.requestIdleCallback || ((f)=>setTimeout(f, 600)))(()=>{ const c = document.getElementById("orbitCanvas"); if(c) OrbitScene.start(c); }, {timeout:1500});
