// ===== Default weekly plan. You can change any day from the page (✎ Edit) — no need to edit this file. =====
// Default classes for a new install — everyone edits these in ⚙︎ Settings → Classes.
// Big = gets the deep study blocks · Medium = done in Flex · Minor = homework only · Club = activities.
// "keys" are words in task names that mean that class (used to match tasks and suggestions).
const DEFAULT_CLASSES = [
  {name:"Math",     level:"big",    keys:"math, algebra, geometry, calc, calculus, precalc, stats, statistics, trig"},
  {name:"History",  level:"big",    keys:"history, hist, gov, government, civics, econ"},
  {name:"Science",  level:"medium", keys:"science, bio, biology, chem, chemistry, physics, lab"},
  {name:"English",  level:"medium", keys:"english, essay, reading, lit, literature, writing"},
  {name:"Elective", level:"minor",  keys:"elective, art, music, pe, health"},
  {name:"Club",     level:"club",   keys:"club, team, practice, meeting"},
];
let CLASSES = DEFAULT_CLASSES.map(c=>({...c}));
const LEVELS = {big:"Big", medium:"Medium", minor:"Minor", club:"Club"};
const subjects = ()=> CLASSES.map(c=>c.name).concat("Other");
const blockTypes = ()=> ["Big class","Homework","Flex", ...CLASSES.map(c=>c.name), "Other","Free","Break","Reset","Shutdown"];
const levelOf = (subj)=> (CLASSES.find(c=>c.name===subj)||{}).level;

const KIND = (subj)=>{
  if(subj==="Big class") return "heavy";
  if(subj==="Flex") return "medium";
  if(subj==="Free") return "free";
  if(["Break","Reset","Shutdown"].includes(subj)) return "rest";
  return {big:"heavy", medium:"medium", club:"club"}[levelOf(subj)] || "easy";
};

const LEVEL_TIPS = {
  big: "Active recall: close your notes and test yourself first (practice problems or blurting), then check and fix gaps. Stuck on an idea? Feynman it — explain it simply out loud.",
  medium: "Work in a sprint with a clear output (\"finish 2 problems\", \"outline the essay\"). Practice > rereading.",
  minor: "Just get it done — no studying, no perfectionism. One 25-minute sprint.",
  club: "Work backwards from the deadline and do the next concrete piece."
};

// Study tips for block types
const TIPS = {
  "Homework": "Only what's due tomorrow, quickest first. Minor classes get DONE, not studied — no perfectionism.",
  "Flex": "Pick whatever is due soonest from your medium classes or clubs. Nothing pressing? Get ahead on a big class — or call it early.",
  "Easy batch": "Batch the small stuff. Only what's due soon. One 25-minute sprint each — done beats perfect.",
  "Break": "Stand up, water, walk. No short-form video — it's how 10 minutes turns into 2 AM.",
  "Reset": "Snack, change, decompress. Set a timer — when it rings, you start your first block. No negotiating.",
  "Shutdown": "Check off what you finished, move leftovers to tomorrow, glance at Coming up, pack your bag.",
  "Free": "Free time. You earned it. Fully off."
};
// Study tips by kind of subject — matched against a class's name and keywords
const SUBJECT_TIPS = [
  {match:/math|algebra|geometry|calc|stat|trig/i, tip:"Practice > rereading. Close the notes and do problems first, check after. Mix problem types (interleaving). Keep an error log and redo those problems at the end of the week. Stuck on a concept? Feynman it: explain WHY it works out loud, simply."},
  {match:/hist|gov|civics|econ|social/i, tip:"Active recall + spaced repetition. Read a section, close the book, and blurt everything you remember onto paper, then fill gaps in a different color. Key terms → flashcards reviewed daily. Link causes → effects → significance."},
  {match:/bio|chem|physics|science|lab/i, tip:"Worked example → try a similar one yourself → no-notes problem. Always show units. For concepts, use Feynman: explain it simply, find the gap, go back to the notes."},
  {match:/english|essay|writing|lit|reading|seminar|research/i, tip:"Work in sprints with a clear output (\"finish 2 paragraphs\", \"annotate 3 sources\"). Outline before writing. If you can't explain your claim + evidence in 3 sentences, it isn't clear yet."},
  {match:/spanish|french|german|chinese|japanese|latin|language/i, tip:"Short daily reps beat long sessions. Flashcards with spaced repetition, then say full sentences out loud."},
  {match:/club|team|practice|competition|meeting/i, tip:"Work backwards from the deadline: list the deliverables, then do the next concrete piece. Check the rules/rubric before building anything."},
];

const B = (s,e,what,subj)=>({s,e,what,subj});

// Times are for getting home at 4:00 — the "Home at" slider shifts everything from 4:00 on.
// "Big class" blocks are filled in automatically with your Big classes (whichever has something due first).
function defaultBlocks(dow){
  if(dow>=1 && dow<=4) return [
    B("16:00","17:20","Break","Break"),
    B("17:20","18:00","Deep block 1","Big class"),
    B("18:00","19:00","Deep block 2","Big class"),
    B("19:00","20:00","Dinner + free","Free"),
    B("20:00","21:00","Homework due tomorrow","Homework"),
    B("21:00","21:45","Flex: whatever's due soonest","Flex"),
    B("21:45","21:55","Shutdown — plan tomorrow","Shutdown"),
    B("21:55","23:00","Free time","Free"),
  ];
  if(dow===5) return [
    B("16:00","16:45","Reset","Reset"),
    B("16:45","17:30","Catch-up: anything due Monday","Homework"),
    B("17:30","23:30","Free night 🎉","Free"),
  ];
  if(dow===6) return [
    B("10:00","11:30","Flex: clubs / catch-up (only if something's due)","Flex"),
    B("11:30","23:00","Free day","Free"),
  ];
  return [
    B("15:00","15:50","Big class review","Big class"),
    B("15:50","16:00","Break","Break"),
    B("16:00","16:50","Big class review","Big class"),
    B("16:50","17:20","Plan the week: check Coming up","Shutdown"),
    B("17:20","23:00","Free","Free"),
  ];
}

