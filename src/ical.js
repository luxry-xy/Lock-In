// Minimal iCalendar (.ics) parser with recurrence expansion for Google Calendar feeds.
(function(root){
  function unfold(text){ return text.replace(/\r\n/g,"\n").replace(/\n[ \t]/g,""); }
  function unesc(v){ return v.replace(/\\n/gi,"\n").replace(/\\([,;\\])/g,"$1"); }

  // Convert a wall-clock time in an IANA zone to a Date
  function zonedToDate(y,mo,d,h,mi,s,tz){
    const guess = Date.UTC(y,mo,d,h,mi,s);
    if(!tz) return new Date(y,mo,d,h,mi,s);
    try{
      const f = new Intl.DateTimeFormat("en-US",{timeZone:tz,hourCycle:"h23",year:"numeric",month:"numeric",day:"numeric",hour:"numeric",minute:"numeric",second:"numeric"});
      const off = (t)=>{ const p={}; f.formatToParts(new Date(t)).forEach(x=>p[x.type]=x.value);
        return Date.UTC(+p.year,+p.month-1,+p.day,+p.hour%24,+p.minute,+p.second) - t; };
      let t = guess - off(guess); t = guess - off(t);
      return new Date(t);
    }catch(e){ return new Date(y,mo,d,h,mi,s); }
  }

  function parseDate(val, params){
    const m = val.match(/^(\d{4})(\d{2})(\d{2})(?:T(\d{2})(\d{2})(\d{2})(Z)?)?$/);
    if(!m) return null;
    const [_,y,mo,d,h,mi,s,z] = m;
    if(h===undefined) return {date:new Date(+y,+mo-1,+d), allDay:true};
    if(z) return {date:new Date(Date.UTC(+y,+mo-1,+d,+h,+mi,+s)), allDay:false};
    return {date:zonedToDate(+y,+mo-1,+d,+h,+mi,+s, params.TZID), allDay:false};
  }

  function parseLine(line){
    const i = line.indexOf(":"); if(i<0) return null;
    const left = line.slice(0,i), value = line.slice(i+1);
    const parts = left.split(";"); const name = parts.shift().toUpperCase();
    const params = {}; parts.forEach(p=>{ const [k,v]=p.split("="); params[k.toUpperCase()] = (v||"").replace(/"/g,""); });
    return {name, params, value};
  }

  function parse(text){
    const lines = unfold(text).split("\n");
    const events = []; let ev = null; let depth = 0;
    for(const raw of lines){
      const line = raw.trim(); if(!line) continue;
      if(line==="BEGIN:VEVENT"){ ev = {exdates:[]}; depth=0; continue; }
      if(!ev) continue;
      if(line.startsWith("BEGIN:")){ depth++; continue; }
      if(line.startsWith("END:") && line!=="END:VEVENT"){ depth--; continue; }
      if(line==="END:VEVENT"){ if(ev.start) events.push(ev); ev=null; continue; }
      if(depth>0) continue; // skip VALARM etc.
      const p = parseLine(line); if(!p) continue;
      switch(p.name){
        case "UID": ev.uid = p.value; break;
        case "SUMMARY": ev.title = unesc(p.value); break;
        case "DESCRIPTION": ev.desc = unesc(p.value); break;
        case "LOCATION": ev.location = unesc(p.value); break;
        case "STATUS": ev.status = p.value; break;
        case "DTSTART": { const r=parseDate(p.value,p.params); if(r){ev.start=r.date; ev.allDay=r.allDay;} break; }
        case "DTEND": { const r=parseDate(p.value,p.params); if(r) ev.end=r.date; break; }
        case "RRULE": ev.rrule = Object.fromEntries(p.value.split(";").map(kv=>kv.split("="))); break;
        case "EXDATE": p.value.split(",").forEach(v=>{ const r=parseDate(v,p.params); if(r) ev.exdates.push(r.date.getTime()); }); break;
        case "RECURRENCE-ID": { const r=parseDate(p.value,p.params); if(r) ev.recurId=r.date.getTime(); break; }
      }
    }
    return events;
  }

  const DAYS = {SU:0,MO:1,TU:2,WE:3,TH:4,FR:5,SA:6};

  function expand(events, from, to){
    const out = [];
    const overrides = {};
    events.filter(e=>e.recurId!=null).forEach(e=>{ overrides[e.uid+"|"+e.recurId]=e; });
    const push = (e, start)=>{
      const dur = (e.end ? e.end - e.start : (e.allDay ? 864e5 : 36e5));
      const end = new Date(start.getTime()+dur);
      if(end > from && start < to && e.status!=="CANCELLED")
        out.push({uid:e.uid, title:e.title||"(no title)", start, end, allDay:e.allDay, location:e.location, desc:e.desc});
    };
    for(const e of events){
      if(e.recurId!=null){ push(e, e.start); continue; }
      if(!e.rrule){ push(e, e.start); continue; }
      const r = e.rrule, freq = r.FREQ, interval = +(r.INTERVAL||1);
      const count = r.COUNT ? +r.COUNT : Infinity;
      const until = r.UNTIL ? parseDate(r.UNTIL,{}).date : null;
      const byday = r.BYDAY ? r.BYDAY.split(",").map(x=>DAYS[x.slice(-2)]) : null;
      let n = 0, guard = 0;
      const emit = (d)=>{
        if(until && d > until) return false;
        if(n >= count) return false;
        n++;
        const key = e.uid+"|"+d.getTime();
        if(!e.exdates.includes(d.getTime()) && !overrides[key]) push(e, d);
        return true;
      };
      const base = new Date(e.start);
      if(freq==="WEEKLY" && byday){
        const weekStart = new Date(base); weekStart.setDate(base.getDate()-base.getDay());
        for(let w=0; guard<5000; w+=interval){
          const ws = new Date(weekStart); ws.setDate(weekStart.getDate()+w*7);
          if(ws > to) break;
          let stop=false;
          for(const wd of byday.slice().sort()){
            guard++;
            const d = new Date(ws); d.setDate(ws.getDate()+wd);
            d.setHours(base.getHours(),base.getMinutes(),base.getSeconds());
            if(d < base) continue;
            if(!emit(d)){ stop=true; break; }
          }
          if(stop) break;
        }
      } else {
        for(let i=0; guard<5000; i+=interval, guard++){
          const d = new Date(base);
          if(freq==="DAILY") d.setDate(base.getDate()+i);
          else if(freq==="WEEKLY") d.setDate(base.getDate()+i*7);
          else if(freq==="MONTHLY") d.setMonth(base.getMonth()+i);
          else if(freq==="YEARLY") d.setFullYear(base.getFullYear()+i);
          else { push(e,base); break; }
          if(d > to) break;
          if(!emit(d)) break;
        }
      }
    }
    return out.sort((a,b)=>a.start-b.start);
  }

  root.ICal = {parse, expand};
  if(typeof module!=="undefined") module.exports = root.ICal;
})(typeof window!=="undefined"?window:globalThis);
