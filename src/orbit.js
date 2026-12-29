// Pixel-art black hole (or neutron star) for the space under Notes, drawn in code (no images) at low resolution and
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
  let BASE = [10,8,22], WHITE = false, ACC = null;
  // click → quasar: jets of light blast out of both poles and a glowing ring of matter races outward across the disk
  let qStart = 0, ejecta = [], JETC = [190,215,255];
  const easeOut = (x)=> 1 - Math.pow(1 - x, 3);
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
  // the noise only ever lands on a small grid of whole-number corners, so their random values are worked out once (same picture, much faster)
  const LAT = 16, LN = LAT*2 + 2, lat = new Float64Array(LN*LN);
  for(let y=-LAT; y<=LAT+1; y++) for(let x=-LAT; x<=LAT+1; x++) lat[(y+LAT)*LN + x+LAT] = vhash(x, y);
  const lh = (x, y)=> (x >= -LAT && x <= LAT+1 && y >= -LAT && y <= LAT+1) ? lat[(y+LAT)*LN + x+LAT] : vhash(x, y);
  function vnoise(x, y){
    const xi = Math.floor(x), yi = Math.floor(y), xf = x-xi, yf = y-yi, u = xf*xf*(3-2*xf), v = yf*yf*(3-2*yf);
    const a = lh(xi,yi), b = lh(xi+1,yi), c = lh(xi,yi+1), d = lh(xi+1,yi+1);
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
      let r = BASE[0] + (HAZE[0]-BASE[0])*k, g = BASE[1] + (HAZE[1]-BASE[1])*k, b = BASE[2] + (HAZE[2]-BASE[2])*k;   // deep navy (or pale sky) → haze
      const i = (y*SW + x)*3; sky[i] = r; sky[i+1] = g; sky[i+2] = b;
    }
    const n = Math.round(SW*SH/420);                               // a few faint ones baked in; the rest are loose specks
    for(let j=0; j<n; j++){
      const x = Math.floor(Math.random()*SW), y = Math.floor(Math.random()*SH), i = (y*SW + x)*3;
      const c = Math.random()<.12 ? STARS[0] : Math.random()<.15 ? STARS[1] : [230,236,255];
      const b = .35 + Math.random()*.65;
      sky[i] += (c[0]-sky[i])*b; sky[i+1] += (c[1]-sky[i+1])*b; sky[i+2] += (c[2]-sky[i+2])*b;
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

  // ===== NEUTRON STAR (light mode) =====
  // A tiny, super-dense star: blue-white, with a swirling surface and glowing poles, in deep blue space.
  //   pulsar    — two beams out of its magnetic poles that sweep around like a lighthouse (brightest as they face you)
  //   magnetar  — huge magnetic field loops from pole to pole, with sparks flowing along them
  //   both      — a pulsar-magnetar: beams and field loops, turning together
  let NS = "both";
  const NS_ORIGINAL = {core:[255,255,255], edge:[150,200,255], glow:[120,180,255], line:[130,215,255], beam:[200,230,255],
                       base:[5,12,30], haze:[30,55,120], stars:[[200,225,255],[160,190,255]], spark:["#e6f6ff","#9fdcff","#ffffff"],
                       disk:[[70,10,12],[170,45,20],[240,120,45],[255,205,150],[255,245,230]], stream:["#ffe8d0","#ffffff"]};
  // the X-ray burst's disk in your colors: your accent turned a little around the color wheel, so it stands apart from the star
  function shiftHue(c, deg){
    const [r, g, b] = c.map(v=>v/255), mx = Math.max(r,g,b), mn = Math.min(r,g,b), l = (mx+mn)/2, d = mx-mn;
    let h = 0, s = 0;
    if(d){ s = d/(1 - Math.abs(2*l - 1)); h = mx===r ? ((g-b)/d) % 6 : mx===g ? (b-r)/d + 2 : (r-g)/d + 4; h *= 60; }
    h = (h + deg + 360) % 360; s = Math.max(s, .55);
    const C = (1 - Math.abs(2*l - 1))*s, X = C*(1 - Math.abs((h/60) % 2 - 1)), m = l - C/2;
    const [a, bb, cc] = h < 60 ? [C,X,0] : h < 120 ? [X,C,0] : h < 180 ? [0,C,X] : h < 240 ? [0,X,C] : h < 300 ? [X,0,C] : [C,0,X];
    return [a, bb, cc].map(v=>Math.round((v + m)*255));
  }
  let NSC = NS_ORIGINAL;
  function nsFrom(acc){
    const w = [255,255,255], dk = [4,8,20];
    return {core:w, edge:mixRGB(acc,w,.45), glow:mixRGB(acc,w,.25), line:mixRGB(acc,w,.4), beam:mixRGB(acc,w,.65),
            base:mixRGB(acc,dk,.9), haze:mixRGB(acc,dk,.6), stars:[mixRGB(acc,w,.7), mixRGB(acc,w,.5)],
            spark:["#ffffff", toHex(mixRGB(acc,w,.55)), toHex(mixRGB(acc,w,.3))],
            disk:(()=>{ const h = shiftHue(acc, -35); return [mixRGB(h,dk,.78), mixRGB(h,dk,.45), h, mixRGB(h,w,.5), mixRGB(h,w,.88)]; })(),
            stream:[toHex(mixRGB(shiftHue(acc, -35),w,.7)), "#ffffff"]};
  }
  // click → pulsating ultraluminous X-ray source: a huge orange disk of gas forms around the star, bright
  // streams of matter curve from its inner edge onto the poles, and the star and a purple outflow throb with X-ray pulses (about once a second). ~7 s, then it fades.
  let ulxStart = 0;
  const U_ROT = -.22, U_TILT = .36, U_END = 7;
  function ulx(){ if(ulxStart && performance.now() - ulxStart < 2500) return; ulxStart = performance.now(); }
  function starFrame(t, dt){
    const rs = Math.max(4, Math.round(RH()*.62));
    const ut = ulxStart ? (performance.now() - ulxStart)/1000 : 99, uOn = ut < U_END;
    const U = uOn ? Math.min(1, ut/1.1) * (ut < 5.3 ? 1 : Math.max(0, 1 - (ut-5.3)/1.7)) : 0;     // how strong the burst is right now
    const P = .5 + .5*Math.pow(.5 + .5*Math.sin(ut*7.6), 3);                                     // the X-ray pulse
    const ucr = Math.cos(U_ROT), usr = Math.sin(U_ROT), uIn = rs*2.4, uOut = rs*11;
    const cx = W/2 + Math.sin(t*.08)*W*.04, cy = H/2 + Math.sin(t*.11 + 1)*H*.03;
    // where the magnetic axis points: a magnetar's barely moves; a pulsar's swings around its spin axis
    const spin = NS==="magnetar" ? 0 : t*1.5, incl = .62;
    const mx = Math.sin(incl)*Math.cos(spin), my = Math.cos(incl), mz = Math.sin(incl)*Math.sin(spin);
    const roll = -.32 + (NS==="magnetar" ? Math.sin(t*.25)*.06 : 0);
    const len2 = Math.hypot(mx, my), phi = roll + Math.atan2(mx, my);           // axis angle on screen (0 = straight up)
    const ax = Math.sin(phi), ay = -Math.cos(phi);                               // unit vector toward the north pole (beams)
    // the field loops: in Pulsar-Magnetar they turn much slower than the beams
    const lspin = NS==="both" ? t*.3 : spin, lphi = roll + Math.atan2(Math.sin(incl)*Math.cos(lspin), Math.cos(incl));
    const lax = NS==="both" ? Math.sin(lphi) : ax, lay = NS==="both" ? -Math.cos(lphi) : ay, flowSp = NS==="both" ? 1.1 : 3.2;
    const showBeams = NS!=="magnetar", showLines = NS!=="pulsar";
    const flash = showBeams ? Math.pow(Math.abs(mz)/Math.sin(incl), 8) : 0;     // a pulse each time a beam faces you
    const skyX = t*1.2 - cx*.5, skyY = t*.5 - cy*.5;
    const L = [1.7, 2.3, 3.1, 4.2, 5.6].map(k=>rs*k), far = Math.max(W, H)*.95;
    const C = NSC, d = img.data;
    for(let y=0; y<H; y++) for(let x=0; x<W; x++){
      const i = (y*W + x)*4, dith = BAYER[y&3][x&3]/16;
      const dx = x + .5 - cx, dy = y + .5 - cy, r = Math.hypot(dx, dy) || .001;
      const along = dx*ax + dy*ay, side = dx*ay - dy*ax;                         // along the magnetic axis / across it
      let R, G, B;
      if(r < rs){
        // the star: bright middle, bluer toward the edge, a slowly turning swirly surface, hot spots at the poles
        const k = Math.sqrt(1 - (r/rs)*(r/rs));
        const n = vnoise((dx*Math.cos(t*.2) - dy*Math.sin(t*.2))*.35 + t*.15, (dx*Math.sin(t*.2) + dy*Math.cos(t*.2))*.35);
        const m = Math.min(1, k*1.15) * (.82 + .3*n) + flash*.25;
        R = C.edge[0] + (C.core[0]-C.edge[0])*m; G = C.edge[1] + (C.core[1]-C.edge[1])*m; B = C.edge[2] + (C.core[2]-C.edge[2])*m;
        const pole = Math.max(0, Math.abs(along)/rs - .55)*2.2; R += (255-R)*Math.min(1,pole); G += (255-G)*Math.min(1,pole); B += (255-B)*Math.min(1,pole);
      } else {
        // space behind it
        const xi = ((Math.floor(x + skyX) % SW) + SW) % SW, yi = ((Math.floor(y + skyY) % SH) + SH) % SH, si = (yi*SW + xi)*3;
        R = sky[si]; G = sky[si+1]; B = sky[si+2];
        // the glow around the star (bigger when a beam faces you), stronger at the poles
        const pol = Math.abs(along)/r;
        const g = Math.min(1, Math.pow(rs*1.25/r, 2.2) * (.75 + .35*pol*pol + flash*.6));
        R += (C.glow[0]-R)*g; G += (C.glow[1]-G)*g; B += (C.glow[2]-B)*g;
        if(r < rs*1.18){ const rim = 1 - (r - rs)/(rs*.18); R += (255-R)*rim*.9; G += (255-G)*rim*.9; B += (255-B)*rim*.9; }
        // magnetic field loops: each one is a line where sin²θ / r stays the same (a dipole)
        if(showLines){
          const lalong = dx*lax + dy*lay, lside = dx*lay - dy*lax;
          const s = Math.abs(lside)/r, c = lalong/r, grad = s/(r*r) * Math.sqrt(s*s + 4*c*c) + 1e-6, q = s*s/r;
          let lk = 0;
          for(let j=0; j<L.length; j++){
            const dpx = Math.abs(q - 1/L[j]) / grad;                               // how far (in pixels) from loop j
            if(dpx < 1.8){
              const th = Math.acos(Math.max(-1, Math.min(1, c)));
              const flow = .55 + .45*Math.sin(th*7 - t*flowSp + j*1.7 + (lside > 0 ? 0 : 2));
              lk = Math.max(lk, Math.exp(-dpx*dpx/.55) * flow * (1 - j*.1));
            }
          }
          if(lk > .02){ R += (C.line[0]-R)*lk; G += (C.line[1]-G)*lk; B += (C.line[2]-B)*lk; }
        }
        // the beams: out of both poles, widening, each brightest while it sweeps toward you
        if(showBeams && Math.abs(along) > rs*.7){
          const w = rs*.22 + Math.abs(along)*.05, b = Math.exp(-(side*side)/(w*w));
          if(b > .01){
            const facing = along > 0 ? Math.max(0, mz) : Math.max(0, -mz);
            const reach = far*(.35 + .65*len2), fade = Math.max(0, 1 - Math.abs(along)/reach);
            const k = Math.min(1, b * fade * (.4 + .6*facing/Math.sin(incl)) * (.85 + .15*Math.sin(Math.abs(along)*.5 - t*14)));
            R += (C.beam[0]-R)*k; G += (C.beam[1]-G)*k; B += (C.beam[2]-B)*k;
            if(b > .6){ const h = (b-.6)*1.6*k; R += (255-R)*h; G += (255-G)*h; B += (255-B)*h; }
          }
        }
      }
      if(U > 0){
        const ux = dx*ucr + dy*usr, uy = -dx*usr + dy*ucr, rr = Math.hypot(ux, uy/U_TILT);
        // the throbbing purple-white outflow, out of the top
        if(uy < 0){
          const w = rs*1.2 + (-uy)*.45, k = Math.exp(-(ux*ux)/(w*w)) * Math.max(0, 1 + uy/(H*.9)) * U * (.35 + .5*P);
          R += (225-R)*k*.8; G += (190-G)*k*.8; B += (255-B)*k*.8;
        }
        if(r < rs*1.3){ const k = U*P*.7*(1 - r/(rs*1.3)); R += (255-R)*k; G += (255-G)*k; B += (255-B)*k; }
        // the gap around the star: deep blue, where the field holds the gas back
        if(rr < uIn && r > rs){ const k = U*.55*(1 - rr/uIn); R += (8-R)*k; G += (30-G)*k; B += (75-B)*k; }
        // the swirling orange-red disk (the near half covers the star's lower edge)
        if(rr > uIn*.85 && rr < uOut && (uy > 0 || r > rs*1.05)){
          const f = (rr - uIn)/(uOut - uIn), a = Math.atan2(uy/U_TILT, ux) + ut*(2.6/Math.max(.25, f + .15));
          const arms = .55 + .45*Math.sin(a*2 - Math.log(rr/rs)*4.5);
          const clump = vnoise(Math.cos(a)*3 + rr*.06, Math.sin(a)*3 + ut*.3);
          const heat = Math.max(0, Math.min(.999, Math.pow(Math.max(0, 1 - f), 1.4)*(.55 + .55*arms*clump) + P*.12*(1-f)));
          const stops = NSC.disk;
          const q = heat*(stops.length-1), qi = q|0, qk = q - qi, A = stops[qi], Z = stops[qi+1];
          const edge = Math.min(1, (rr - uIn*.85)/(rs*.9)) * Math.min(1, (uOut - rr)/(rs*3));
          const k = Math.min(1, U*edge*(.75 + .35*clump));
          R += (A[0] + (Z[0]-A[0])*qk - R)*k; G += (A[1] + (Z[1]-A[1])*qk - G)*k; B += (A[2] + (Z[2]-A[2])*qk - B)*k;
        }
      }
      d[i] = R + (dith-.5)*4; d[i+1] = G + (dith-.5)*4; d[i+2] = B + (dith-.5)*4; d[i+3] = 255;
    }
    ctx.putImageData(img, 0, 0);
    drawSpecks(dt, t, (x, y)=>{ const ddx = x - cx, ddy = y - cy, r2 = ddx*ddx + ddy*ddy;
      if(r2 < rs*rs*2) return true;
      if(U > .2){ const ux = ddx*ucr + ddy*usr, uy = -ddx*usr + ddy*ucr; return Math.hypot(ux, uy/U_TILT) < uOut*.9; }
      return false; });
    if(U > 0) drawUlx(cx, cy, rs, ax, ay, ut, U, P, ucr, usr, uIn);
    // sparks: flowing along the field loops (magnetar) or shooting out along the beams (pulsar)
    for(let pi=0; pi<parts.length; pi+=2){
      const p = parts[pi];
      if(p.ns==null){ p.ns = Math.floor(Math.random()*5); p.th = rnd(.2, Math.PI-.2); p.sd = Math.random()<.5 ? -1 : 1; p.bd = rnd(rs, far*.5); p.c = C.spark[pi % 3]; }
      let x, y;
      const onBeam = showBeams && (!showLines || pi % 4 === 0);
      if(onBeam){
        p.bd += dt*(40 + p.bd*.6); if(p.bd > far*.7){ p.bd = rs*rnd(.9, 1.3); p.sd = -p.sd; }
        const off = Math.sin(p.bd*.2 + pi)*rs*.15;
        x = cx + ax*p.sd*p.bd + ay*off; y = cy + ay*p.sd*p.bd - ax*off;
      } else if(showLines){
        p.th += dt*(NS==="both" ? .2 : .55)*p.w; if(p.th > Math.PI-.15){ p.th = .15; p.ns = Math.floor(Math.random()*5); p.sd = -p.sd; }
        const rr = L[p.ns]*Math.pow(Math.sin(p.th), 2); if(rr < rs*1.05) continue;
        const a = Math.cos(p.th)*rr, sdv = p.sd*Math.sin(p.th)*rr;
        x = cx + lax*a + lay*sdv; y = cy + lay*a - lax*sdv;
      } else continue;
      ctx.fillStyle = p.c; ctx.fillRect(Math.round(x), Math.round(y), 1, 1);
    }
  }

  function drawUlx(cx, cy, rs, ax, ay, ut, U, P, ucr, usr, uIn){
    const toScreen = (u, v)=>[cx + u*ucr - v*usr, cy + u*usr + v*ucr];
    // two bright streams of matter, from the disk's inner edge curving down onto the north and south poles
    for(const sgn of [1, -1]){
      const th = ut*1.6 + (sgn > 0 ? 0 : Math.PI);
      const [sx, sy] = toScreen(Math.cos(th)*uIn*1.35, Math.sin(th)*uIn*1.35*U_TILT);
      const ex = cx + ax*rs*.9*sgn, ey = cy + ay*rs*.9*sgn;
      const mx = (sx + ex)/2 + ax*rs*2.8*sgn, my = (sy + ey)/2 + ay*rs*2.8*sgn;     // bowed out along the field
      for(let s=0; s<=1; s+=.012){
        const x = (1-s)*(1-s)*sx + 2*(1-s)*s*mx + s*s*ex, y = (1-s)*(1-s)*sy + 2*(1-s)*s*my + s*s*ey;
        const w = 2 + Math.round((1-s)*2 + Math.sin(s*Math.PI)*1.5);
        ctx.globalAlpha = Math.min(1, U*(.55 + .45*P));
        ctx.fillStyle = s > .7 ? NSC.stream[1] : NSC.stream[0];
        ctx.fillRect(Math.round(x - w/2), Math.round(y - w/2), w, w);
      }
    }
    ctx.globalAlpha = 1;
  }

  function frame(now){
    raf = requestAnimationFrame(frame);
    if(!visible || document.hidden || now - last < 66) return;
    const dt = last ? Math.min(.12, (now-last)/1000) : 0; last = now;
    const t = (now - t0)/1000, rh = RH();
    if(WHITE) return starFrame(t, dt);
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
    // quasar burst: how far along it is (0 … 5 s)
    // 0–0.35 s jets shoot out · rings rush out and settle · they linger while the jets fire ·
    // at 4.5 s the jets die down from the core and the rings fly off together · all gone by 6.2 s
    const Q_HOLD = 4.5, Q_END = 6.2;
    const qt = qStart ? (now - qStart)/1000 : 99, qOn = qt < Q_END;
    if(!qOn && ejecta.length) ejecta = [];
    const qGrow = Math.min(1, qt/.35), qFade = qt < Q_HOLD ? 1 : Math.max(0, 1 - (qt-Q_HOLD)/1.5), qI = qOn ? qGrow*qFade : 0;
    const off = Math.max(0, qt - Q_HOLD);                                 // how long since the rings started flying off
    const ringR = outer*(1 + 1.0*easeOut(Math.min(1, qt/1.3)) + .25*Math.min(1, Math.max(0, qt-1.3)/(Q_HOLD-1.3)) + 2.6*off*off);
    const ringA = qOn ? (qt < Q_HOLD ? 1 : Math.max(0, 1 - off/1.6)) : 0;
    const ringTh = rh*(.55 + .7*Math.min(1, qt/1.3) + 1.2*off);
    const jetL = qGrow * Math.hypot(W, H) * (qt < Q_HOLD ? 1 : 1 + off*.6), jetBase = rh*(qt < Q_HOLD ? 0 : off*off*9);   // the jets leave from the core outward
    const qHeat = qI*.22;
    // disk brightness: hotter toward the middle, with rotating streaks (inner parts spin faster)
    const diskAt = (r, a, dith)=>{
      if(r < inner || r > outer) return -1;
      const f = (r - inner)/(outer - inner);                       // 0 inside … 1 outside
      const spin = a + t*(1.6/Math.max(.35, f+.2));
      const streak = Math.sin(spin*3 + r*.9)*.5 + Math.sin(spin*7 - r*.35)*.25 + (hash(Math.floor(r*1.3))-.5)*.4;
      let v = (1 - f)*1.05 + streak*.22 - Math.max(0, f-.75)*1.2 + qHeat;
      return Math.max(0, Math.min(.999, v + (dith-.5)*.18));
    };
    for(let y=0; y<H; y++) for(let x=0; x<W; x++){
      const i = (y*W + x)*4;
      const dx = x + .5 - cx, dy = y + .5 - cy;
      const dist = Math.hypot(dx, dy);
      // rotate into the disk's frame, then undo the tilt to get disk-plane coordinates
      const ux = dx*cr + dy*sr, uy = (-dx*sr + dy*cr);
      const rr = Math.hypot(ux, uy/TILT), ang = Math.atan2(uy/TILT, ux);
      const dith = BAYER[y&3][x&3]/16;
      let col = null;
      if(uy > 0){                                                   // near half of the disk: in front of everything
        const v = diskAt(rr, ang, dith); if(v >= 0) col = DISK[Math.floor(v*DISK.length)];
      }
      if(!col && dist < rh) col = [0,0,0];                          // the hole
      if(!col && dist < rh + 1.25) col = DISK[(Math.sin(Math.atan2(dy,dx)*5 + t*2) > -.6) ? 7 : 6];   // photon ring
      if(!col && uy <= 0){                                          // far half of the disk (hidden behind the hole)
        const v = diskAt(rr, ang, dith); if(v >= 0) col = DISK[Math.floor(v*DISK.length)];
      }
      if(!col){
        // the sky behind it, bent by gravity: close to the hole you see light from further out, pulled around it
        const bend = dist > 0 ? Math.max(0, dist - rh*rh*2.2/dist) / dist : 0;
        const sx = cx + dx*bend + skyX, sy = cy + dy*bend + skyY;
        const xi = ((Math.floor(sx) % SW) + SW) % SW, yi = ((Math.floor(sy) % SH) + SH) % SH, si = (yi*SW + xi)*3;
        let R = sky[si], G = sky[si+1], B = sky[si+2];
        if(dist < rh*2.8){                                             // faint purple glow around the hole
          const g = Math.max(0, 1 - (dist - rh)/(rh*1.8))*.55;
          if(g > dith*.8){ R += (GLOW[0]-R)*g; G += (GLOW[1]-G)*g; B += (GLOW[2]-B)*g; }
        }
        if(!qOn){ d[i] = R; d[i+1] = G; d[i+2] = B; d[i+3] = 255; continue; }
        col = [R, G, B];
      }
      if(qOn){
        let R = col[0], G = col[1], B = col[2];
        const inHole = dist < rh*.95;
        // the ring: a wave of glowing matter rushing out through the disk's plane
        if(ringA > 0 && !inHole){
          // a big clumpy ring of glowing matter, with a fainter echo right behind it
          const dr = (rr - ringR)/ringTh, dr2 = (rr - ringR*.62)/(ringTh*.7);
          let k = 0;
          if(dr > -2.6 && dr < 2.6) k = Math.exp(-dr*dr);
          if(dr2 > -2.6 && dr2 < 2.6) k = Math.max(k, Math.exp(-dr2*dr2)*.5);
          if(k > .01){
            const clump = vnoise(Math.cos(ang)*3 + qt*.6, Math.sin(ang)*3 + rr*.05);
            k *= ringA * (.45 + .75*clump) * (dith*.25 + .85);
            const c = dr < 0 ? DISK[7] : DISK[5];                          // hotter on the inside edge
            R += (c[0]-R)*Math.min(1,k); G += (c[1]-G)*Math.min(1,k); B += (c[2]-B)*Math.min(1,k);
          }
        }
        // the jets: two beams out of the poles, pulsing with bright knots, widening as they go
        const au = Math.abs(uy);
        if(qI > 0 && au < jetL && au > jetBase){
          const w = rh*.2 + au*.035, j = Math.exp(-(ux*ux)/(w*w));
          if(j > .01){
            const knots = .72 + .28*Math.sin(au*.45 - qt*30), tip = Math.min(1, (jetL - au)/(rh*1.5)), tail = Math.min(1, (au - jetBase)/(rh*1.2) + (jetBase ? 0 : 1));
            // near the hole the jet churns: it flickers and swirls into the edge instead of stopping at a line
            const near = Math.max(0, 1 - Math.abs(dist - rh)/(rh*1.1));
            const churn = near ? .7 + .6*vnoise(ux*.35 + qt*4, au*.3 - qt*9) : 1;
            const into = inHole ? Math.max(0, (dist - rh*.35)/(rh*.6)) : 1;          // fades into the dark middle
            const k = Math.min(1, j*knots*qI*tip*tail*churn*into*1.4);
            R += (JETC[0]-R)*k; G += (JETC[1]-G)*k; B += (JETC[2]-B)*k;
            const hot = Math.max(0, j - .55)*2.2*qI*tip*tail*into; R += (255-R)*hot; G += (255-G)*hot; B += (255-B)*hot;
          }
        }
        // where the jets meet the hole: a swirl of light bleeding over its edge, top and bottom
        if(qI > 0 && dist < rh*2.2){
          const a = Math.atan2(dy, dx), base = Math.exp(-(ux*ux + (au - rh*.95)*(au - rh*.95))/(rh*rh*.32));
          const swirl = .6 + .4*Math.sin(a*5 - qt*7 + dist*.4);
          const k = Math.min(.95, base*swirl*qI*(inHole ? .8 : 1));
          const c = DISK[6]; R += (c[0]-R)*k*.6; G += (c[1]-G)*k*.6; B += (c[2]-B)*k*.6;
          R += (JETC[0]-R)*k*.5; G += (JETC[1]-G)*k*.5; B += (JETC[2]-B)*k*.5;
        }
        // a flash right at the start
        if(qt < .9 && !inHole){ const f = (1 - qt/.9) * Math.max(0, 1 - (dist - rh)/(rh*3.5)); R += (255-R)*f*.85; G += (255-G)*f*.85; B += (255-B)*f*.85; }
        d[i] = R; d[i+1] = G; d[i+2] = B; d[i+3] = 255; continue;
      }
      d[i] = col[0]; d[i+1] = col[1]; d[i+2] = col[2]; d[i+3] = 255;
    }
    ctx.putImageData(img, 0, 0);
    drawSpecks(dt, t, (x, y)=>{ const ddx = x - cx, ddy = y - cy;
      if(ddx*ddx + ddy*ddy < rh*rh*1.6) return true;
      const ux = ddx*cr + ddy*sr, uy = -ddx*sr + ddy*cr; return Math.hypot(ux, uy/TILT) < outer*.95; });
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
    if(qOn && ejecta.length) drawEjecta(dt, cx, cy, cr, sr, rh, qt);
  }

  function drawEjecta(dt, cx, cy, cr, sr, rh, qt){
    const a = qt < 4.5 ? 1 : Math.max(0, 1 - (qt-4.5)/1.6);
    ctx.globalAlpha = a;
    for(const p of ejecta){
      let x, y, px, py;
      if(p.jet){
        p.d += p.v*dt; const wob = Math.sin(p.d*.3 + p.off*9)*rh*.08;
        const u1 = p.off + wob, v1 = p.s*p.d, v0 = p.s*(p.d - Math.min(6, p.v*.05));
        x = cx + u1*cr - v1*sr; y = cy + u1*sr + v1*cr; px = cx + u1*cr - v0*sr; py = cy + u1*sr + v0*cr;
      } else {
        if(qt > 4.5) p.v += dt*120;                                        // flung off with the rings
        else if(qt > 1.3) p.v *= .96;
        p.r += p.v*dt;
        const u1 = Math.cos(p.a)*p.r, v1 = Math.sin(p.a)*p.r*TILT, u0 = Math.cos(p.a)*(p.r-3), v0 = Math.sin(p.a)*(p.r-3)*TILT;
        x = cx + u1*cr - v1*sr; y = cy + u1*sr + v1*cr; px = cx + u0*cr - v0*sr; py = cy + u0*sr + v0*cr;
      }
      ctx.fillStyle = p.c;
      const n = Math.max(1, Math.ceil(Math.hypot(x-px, y-py)));
      for(let j=0;j<=n;j++) ctx.fillRect(Math.round(px+(x-px)*j/n), Math.round(py+(y-py)*j/n), 1, 1);
    }
    ctx.globalAlpha = 1;
  }
  function quasar(){
    if(qStart && (performance.now() - qStart) < 2500) return;      // let one burst get going first
    qStart = performance.now();
    const rh = RH(), outer = rh*4.3, white = "#ffffff", jc = toHex(JETC.map(Math.round));
    ejecta = [];
    for(let k=0; k<46; k++) ejecta.push({jet:true, s: k%2 ? 1 : -1, d: rnd(rh*.8, rh*1.6), v: rnd(55, 150), off: rnd(-1, 1)*rh*.18, c: Math.random()<.5 ? white : jc});
    for(let k=0; k<90; k++) ejecta.push({jet:false, a: rnd(0, Math.PI*2), r: outer*rnd(.6, 1), v: rnd(18, 48), c: Math.random()<.5 ? toHex(DISK[6]) : toHex(DISK[7])});
  }

  // loose star specks: each at its own depth, drifting a little differently, and twinkling — so the sky flows naturally
  let specks = [];
  function makeSpecks(){
    specks = Array.from({length: Math.round(W*H/160)}, ()=>{
      const z = Math.pow(Math.random(), 1.6)*.9 + .1;                 // most are far away (slow, dim), a few close
      return {x: rnd(0, W), y: rnd(0, H), z, vx: -(.5 + z*4.2)*rnd(.7, 1.3), vy: rnd(-.6, .6)*z, ph: rnd(0, 6.3), tw: rnd(.5, 2.2), big: z > .8 && Math.random() < .35, c: Math.random()};
    });
  }
  function drawSpecks(dt, t, hidden){                 // hidden(x, y) → true where something is in front (the hole, the disk, the star)
    for(const s of specks){
      s.x += s.vx*dt; s.y += s.vy*dt;
      if(s.x < -2) s.x += W + 4; if(s.x > W + 2) s.x -= W + 4; if(s.y < -2) s.y += H + 4; if(s.y > H + 2) s.y -= H + 4;
      if(hidden && hidden(s.x, s.y)) continue;
      const a = (.25 + .7*s.z) * (.55 + .45*Math.sin(t*s.tw + s.ph));
      const col = s.c < .12 ? STARS[0] : s.c < .25 ? STARS[1] : [235,240,255];
      ctx.globalAlpha = a; ctx.fillStyle = `rgb(${col[0]|0},${col[1]|0},${col[2]|0})`;
      ctx.fillRect(Math.round(s.x), Math.round(s.y), s.big ? 2 : 1, s.big ? 2 : 1);
    }
    ctx.globalAlpha = 1;
  }

  function resize(){
    const rect = cv.getBoundingClientRect();
    // big (full screen): use chunkier pixels so it draws about as many as the card does and stays smooth
    const px = Math.max(PX, Math.sqrt(rect.width*rect.height/60000));
    const w = Math.max(40, Math.round(rect.width/px)), h = Math.max(30, Math.round(rect.height/px));
    if(w===W && h===H) return;
    W = w; H = h; cv.width = W; cv.height = H; img = ctx.createImageData(W, H); last = 0; buildSky(); makeSpecks();
    const m = (getComputedStyle(cv.parentElement).backgroundColor||"").match(/\d+/g);
    if(m) bgRGB = m.slice(0,3).map(Number);
    parts = Array.from({length: Math.round(W*H/110)}, ()=>spawn({}, true));
  }
  function setTheme(acc){                     // acc = [r,g,b] to match your theme, or null for the original colors
    ACC = acc;
    const p = acc ? themeFrom(acc) : ORIGINAL;
    JETC = acc ? mixRGB(acc, [255,255,255], .55) : [190,215,255];
    DISK = p.disk; GLOW = p.glow; HAZE = p.haze; PCOLS = p.parts; STARS = p.stars; BASE = p.base || [10,8,22];
    NSC = acc ? nsFrom(acc) : NS_ORIGINAL;
    if(WHITE){ BASE = NSC.base; HAZE = NSC.haze; STARS = NSC.stars; }
    if(W){ buildSky(); parts.forEach(q=>{ q.c = Math.random() < .5 ? PCOLS[0] : Math.random() < .5 ? PCOLS[1] : PCOLS[2]; }); }
  }
  // light mode: the very same black hole with every color flipped (black ↔ white), so it becomes a white hole
  // light mode shows the neutron star instead of the black hole
  function setWhite(on){ on = !!on; if(on===WHITE) return; WHITE = on; if(cv) cv.style.filter = ""; setTheme(ACC); parts.forEach(q=>{ q.ns = null; }); }
  function setStar(type){ NS = ["pulsar","magnetar","both"].includes(type) ? type : "both"; parts.forEach(q=>{ q.ns = null; }); }
  return {
    setTheme, setWhite, setStar, quasar, ulx,
    start(canvas){
      // start in the colors you picked last time (saved by the page), before your settings have even loaded
      try{ WHITE = localStorage.getItem("lockin-hole-white")==="1"; setStar(localStorage.getItem("lockin-nstar")); const c = localStorage.getItem("lockin-hole"); setTheme(c ? JSON.parse(c) : null); }catch(e){}
      cv = canvas; ctx = cv.getContext("2d"); t0 = performance.now(); setWhite(WHITE);
      cv.style.cursor = "pointer"; cv.title = "Click me";
      cv.addEventListener("click", ()=>{ if(WHITE) ulx(); else quasar(); });
      resize();
      new ResizeObserver(()=>resize()).observe(cv);
      new IntersectionObserver(es=>{ visible = es.some(e=>e.isIntersecting); }, {threshold:0}).observe(cv);
      raf = requestAnimationFrame(frame);
    }
  };
})();
// start only once its card is about to come into view (it sits below the search bar), so opening a tab never waits on it
(()=>{
  const c = document.getElementById("orbitCanvas"); if(!c) return;
  let on = false;
  const go = ()=>{ if(on) return; on = true; io && io.disconnect(); OrbitScene.start(c); };
  const io = window.IntersectionObserver ? new IntersectionObserver(es=>{ if(es.some(e=>e.isIntersecting)) go(); }, {rootMargin:"300px"}) : null;
  if(io) io.observe(c); else (window.requestIdleCallback || ((f)=>setTimeout(f, 600)))(go, {timeout:1500});
})();
