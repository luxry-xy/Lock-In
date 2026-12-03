// Tall, thin, rounded clock digits (drawn as SVG lines so they look the same on every computer)
const ClockFace = (()=>{
  const W = 60, H = 180, GAP = 16, COLON = 26, SW = 6;
  const D = {
    "0": "M30 4 C10 4 4 18 4 36 V144 C4 162 10 176 30 176 C50 176 56 162 56 144 V36 C56 18 50 4 30 4 Z",
    "1": "M18 30 L40 6 V176",
    "2": "M6 38 C6 16 16 4 30 4 C46 4 54 16 54 36 V52 C54 66 50 76 44 90 L6 174 H56",
    "3": "M6 34 C6 14 16 4 30 4 C46 4 54 14 54 34 V58 C54 78 44 88 28 88 H22 M28 88 C46 88 56 100 56 120 V146 C56 166 46 176 30 176 C14 176 4 166 4 146",
    "4": "M44 176 V6 L5 124 V128 H58",
    "5": "M53 6 H11 L8 84 C14 74 22 70 31 70 C47 70 55 82 55 100 V146 C55 166 46 176 30 176 C14 176 5 166 5 148",
    "6": "M50 26 C46 12 39 4 30 4 C14 4 5 18 5 40 V144 C5 164 14 176 30 176 C46 176 55 164 55 144 V112 C55 90 46 78 30 78 C14 78 5 90 5 110",
    "7": "M5 6 H55 L19 176",
    "8": "M30 4 C15 4 8 14 8 30 V58 C8 74 16 82 30 82 C44 82 52 74 52 58 V30 C52 14 45 4 30 4 Z M30 82 C13 82 4 94 4 112 V144 C4 164 13 176 30 176 C47 176 56 164 56 144 V112 C56 94 47 82 30 82 Z",
    "9": "M10 154 C14 168 21 176 30 176 C46 176 55 162 55 140 V36 C55 16 46 4 30 4 C14 4 5 16 5 36 V68 C5 90 14 102 30 102 C46 102 55 90 55 70",
  };
  function svg(text){
    let x = 0, parts = [];
    for(const ch of text){
      if(ch===":"){
        parts.push(`<circle cx="${x+COLON/2}" cy="52" r="5.5"/><circle cx="${x+COLON/2}" cy="128" r="5.5"/>`);
        x += COLON + GAP;
      } else if(D[ch]){
        parts.push(`<path transform="translate(${x} 0)" d="${D[ch]}"/>`);
        x += W + GAP;
      }
    }
    x -= GAP;
    return `<svg viewBox="${-SW} ${-SW} ${x+SW*2} ${H+SW*2}" xmlns="http://www.w3.org/2000/svg" aria-hidden="true">
      <g fill="none" stroke="currentColor" stroke-width="${SW}" stroke-linecap="round" stroke-linejoin="round">${parts.join("")}</g>
      <g fill="currentColor">${parts.filter(p=>p.startsWith("<circle")).join("")}</g></svg>`;
  }
  return {svg};
})();
