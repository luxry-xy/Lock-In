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
// Your own block types (Homework, Practice, Break…) — made in the setup tour or ⚙︎ Settings → Block types.
// kind: "study" = work time (tasks get slotted in) · "rest" = breaks · "free" = time off
let CATEGORIES = [];
const CAT_KINDS = {study:"Study", rest:"Break", free:"Free time"};
const CAT_SUGGEST = [
  {name:"Homework", kind:"study"}, {name:"Study", kind:"study"}, {name:"Practice", kind:"study"}, {name:"Reading", kind:"study"},
  {name:"Break", kind:"rest"}, {name:"Dinner", kind:"rest"}, {name:"Gym", kind:"rest"}, {name:"Work", kind:"rest"},
  {name:"Free time", kind:"free"}];
const CLASS_SUGGEST = [
  {name:"Math", level:"big"}, {name:"History", level:"big"}, {name:"Science", level:"medium"}, {name:"English", level:"medium"},
  {name:"Chemistry", level:"medium"}, {name:"Biology", level:"medium"}, {name:"Spanish", level:"minor"}, {name:"Art", level:"minor"},
  {name:"Computer Science", level:"minor"}, {name:"Club", level:"club"}];
const catOf = (subj)=> CATEGORIES.find(c=>c.name===subj);
// The schedule dropdown only shows what YOU added: your classes, your block types, and "Other"
const blockTypes = ()=> [...CLASSES.map(c=>c.name), ...CATEGORIES.map(c=>c.name), "Other"];
const levelOf = (subj)=> (CLASSES.find(c=>c.name===subj)||{}).level;

const KIND = (subj)=>{
  const cat = catOf(subj);
  if(cat && !CLASSES.some(c=>c.name===subj)) return {study:"medium", rest:"rest", free:"free"}[cat.kind] || "easy";
  if(String(subj||"").startsWith("routine:")) return "routine";   // a checklist block (Settings → Planner → Checklist blocks)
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
  "Free": "Free time. Fully off, nothing to catch up on."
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

// New installs start with an empty schedule — the Schedule card shows "Start adding!" until you build one.
// (If "Got home at" is turned on in Settings, it shifts any blocks from your usual time home on.)
function defaultBlocks(dow){ return []; }

