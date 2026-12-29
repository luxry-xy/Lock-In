// ===== How to USE a study technique in the class you're in =====
// "Active recall" means something different in chemistry than in history. This file turns a technique + a class + a topic
// into: steps to do right now, a filled-in example, and sentence starters for a blank page. No AI, nothing leaves your computer.
// Shared by Lock In (study plans, suggestions, task pop-ups) and Locked (sessions).
//   Apply.get({tech, cls, name, topic, kind, subj, mode}) → {subj, mode, steps, ex, starters, ask, better, line}
//   Apply.worked({subj, mode, topic}) → solved problems to learn from, closest to the topic first
// A topic also has a TYPE (mode), because a chem topic you calculate is studied differently than one you explain.
const Apply = (()=>{
  const MODES = {
    calc:{t:"Problems", s:"You solve something"}, idea:{t:"How it works", s:"You explain something"}, facts:{t:"Memorize", s:"Terms, names, dates"},
    event:{t:"What happened", s:"Causes and effects"}, essay:{t:"Essay", s:"You argue something"}, text:{t:"Reading", s:"You analyze a text"}, gram:{t:"Grammar", s:"Rules and endings"},
  };
  // rx: finds the class · def: the usual type of topic · modes: words in a topic that mean a different type
  const SUBJ = {
    lang:{t:"Language", rx:/^(?!.*literature).*(?:spanish|french|german|chinese|mandarin|japanese|korean|\blatin\b|italian|arabic|hindi|portuguese|russian|\basl\b|world lang)/i, def:"facts",
      modes:{gram:/grammar|tense|conjugat|preterite|imperfect|subjunctive|\bverbs?\b|pronoun|ending|gender|commands?\b/i, essay:/essay|email|composition/i, facts:null}},
    cs:{t:"Coding", nat:["math"], rx:/computer|cyber|coding|program|software|\bcs\b|comp ?sci|\bjava\b|python/i, def:"calc", modes:{idea:/concept|internet|big o|ethic|network/i, facts:/vocab|terms/i, calc:null}},
    chem:{t:"Chemistry", nat:["science"], rx:/chem/i, def:"idea",
      modes:{facts:/polyatomic|nomencl|naming|solubility rules?|element symbols|vocab|terms\b|memoriz/i,
        calc:/stoich|\bmoles?\b|molar|gas laws?|ideal gas|\bphs?\b|titrat|calorim|heat transfer|enthalp|balanc|percent|limiting|empirical|concentration|dilution|density|conversion|sig(nificant)? fig|half-?li(fe|ves)|equilibrium constant|rate law|electron config|gases|electrochem|\bk and q\b|problems?\b/i, idea:null}},
    physics:{t:"Physics", nat:["math","science"], rx:/physics/i, def:"calc", modes:{idea:/concept|theory|nature of|explain/i, facts:/vocab|formula sheet|units? of measure/i, calc:null}},
    math:{t:"Math", nat:["math"], rx:/math|calc|algebra|geometr|trig|\bstats?\b|statistic|accounting/i, def:"calc", modes:{idea:/proof|concept|meaning of/i, facts:/unit circle|identit(y|ies)|formulas|vocab|terms\b/i, calc:null}},
    history:{t:"History", nat:["memory"], rx:/hist|apush|civiliz|\beuro\b|african american/i, def:"event", modes:{essay:/\bdbqs?\b|\bleqs?\b|\bsaqs?\b|essay|thesis|document/i, facts:/vocab|terms\b|\bdates\b|presidents|amendments|\bmaps?\b/i, event:null}},
    bio:{t:"Biology", nat:["science"], rx:/bio|anatomy|physiol|health/i, def:"idea", modes:{calc:/punnett|genetics problem|hardy|chi.?square|probabilit|pedigree/i, facts:/vocab|terms\b|bones|muscles|taxonom|label/i, idea:null}},
    social:{t:"Social science", nat:["memory"], rx:/psych|sociol|\bgov|civics|econ|geograph|marketing|business|politic|religion/i, def:"idea", modes:{essay:/essay|\bfrqs?\b|argument/i, facts:/vocab|terms\b|amendments|court cases|people|capitals/i, idea:null}},
    sci:{t:"Science", nat:["science"], rx:/science|earth|environment|astro|geolog|ecolog/i, def:"idea", modes:{calc:/calculat|problems?\b|density|formula/i, facts:/vocab|terms\b/i, idea:null}},
    english:{t:"English", nat:["writing"], rx:/english|\blit\b|literature|rhetoric|composition|poetry|novel|reading|writing|seminar|\blang\b/i, def:"text", modes:{essay:/essay|synthesis|argument|thesis|paper|timed writ/i, facts:/vocab|devices|terms\b/i, text:null}},
    general:{t:"Any class", rx:null, def:"idea", modes:{calc:/problems?\b|equation|formula|calculat/i, essay:/essay|thesis|paper\b/i, facts:/vocab|terms\b|definitions|\bdates\b/i, idea:null}},
  };
  const KIND_MODE = {math:"calc", science:"idea", memory:"facts", writing:"essay"};
  const FROM_KIND = {math:["math"], science:["sci"], memory:["general","facts"], writing:["english","essay"], language:["lang"], general:["general"]};

  // ----- sentence starters: what to write when the page is blank -----
  const START = {
    calc:["What it's asking for:", "What I'm given:", "The formula or rule:", "The steps, in order:", "The mistake people make:"],
    idea:["What it is, in one sentence:", "The parts or steps, in order:", "What causes it:", "If one thing changed:", "A real example:"],
    facts:["The groups they fall into:", "Ones I know for sure:", "Ones I mix up:", "My trick for the hard ones:"],
    event:["Who, where and when:", "What caused it:", "What happened, in order:", "What changed because of it:", "What stayed the same:", "Specific evidence I could name:"],
    essay:["The prompt in my own words:", "My claim:", "Evidence 1 (specific):", "How that proves my claim:", "Evidence 2 (specific):", "The other side would say:"],
    text:["What's literally happening:", "The author's choice (word, image, structure):", "The exact words that show it:", "What it makes the reader think or feel:", "How it connects to the theme:"],
    gram:["The rule in my own words:", "When you use it:", "The pattern or endings:", "Exceptions:", "Two sentences of my own:"],
    "chem.calc":["What the problem gives me (with units):", "The balanced equation or formula:", "Each step, with units:", "How I check it (units, sig figs, does it make sense):", "The mistake people make:"],
    "chem.idea":["What the particles are doing:", "The charge or force behind it:", "What you'd see happen:", "If I changed one thing:", "An example with a real substance:"],
    "bio.idea":["Where it happens:", "What goes in and what comes out:", "The steps, in order:", "If one part stopped working:", "Why the cell or body needs it:"],
    "physics.calc":["Sketch it: what's moving or pushing:", "What I'm given (with units):", "The equation that fits and why:", "The steps:", "Does the answer make sense:"],
    "cs.calc":["What goes in and what comes out:", "The steps in plain English:", "The code or structure I'd use:", "An edge case that could break it:", "Trace it with a small example:"],
  };
  // what "ask why" sounds like for each type of topic
  const ASK = {calc:"Why does this work, and when would you use it instead of something else?", idea:"What makes this happen? What would be different if it didn't?", facts:"What does it go with, and what could you link it to so it sticks?",
    event:"What caused this, and what did it lead to?", essay:"How does this prove a claim? What would the other side say?", text:"Why did the author do it this way? What does it do to the reader?", gram:"Why this form and not another one?"};

  // ----- steps: technique → what to do, by type of topic. {t} = your topic. -----
  const HOW = {
    learn:{any:["Pick one small piece of {t}, about a page or one section.", "Read or watch it once, no highlighting. Stop and say what each part means as you go.", "Close it and write what you got. Then reopen it and add what you missed in a different color."],
      calc:["Find one solved example for {t} in your notes, book or a video.", "Copy it line by line. Next to each line write why they did it.", "Cover it and redo the same problem from scratch. If you get stuck, peek at one line only."],
      event:["Read one section on {t}. Skip the small details the first time.", "Fill in four things: what led to it, what happened, what changed, who cared.", "Close the book and tell it as a story, out loud, in under a minute."],
      facts:["Take only 8 to 10 new ones, not the whole list.", "Sort them into groups that make sense before you memorize anything.", "Cover the answers and go through them once. Circle the ones you missed and do those again."]},
    map:{any:["Set 5 minutes. Write every topic on this test from memory.", "Under each one, write 2 or 3 things you know. Leave it blank if you've got nothing.", "Compare with your study guide. Blank ones are what you study first."],
      calc:["List every type of problem that could be on this test.", "Next to each, write the formula or the first step from memory.", "No first step? Star it. The starred ones are what you study first."],
      event:["Draw a line for a timeline. Put on every event you remember.", "Draw arrows for which event caused which.", "Check your notes. Missing events and missing arrows are what you study first."]},
    recall:{any:["Close your notes. Answer one question about {t} at a time, on paper or out loud.", "Stuck? Wait 10 seconds and write a guess before you look.", "Check it, fix it, and put a mark by the misses. End by redoing only those."],
      calc:["Write the name of a problem type, like the ones in {t}.", "From memory, write the formula, when you use it and the first step. Don't solve it yet.", "Check it. Then solve one real problem for each one you missed."],
      event:["Ask yourself cause and effect questions about {t}, not just “when was it”.", "Answer each with one specific fact: a law, a person, a number or a place.", "Check. If your answer had no specific fact in it, count it as a miss."],
      text:["Close the book. Say what happens in one section and the most important line in it.", "Name one choice the author made there and what it does.", "Open it and check the wording of the quote."]},
    blurt:{any:["Set 5 minutes. Write everything you know about {t}. Messy is fine.", "Out of ideas? Use the starters below the box.", "Check your notes and add what you missed in a different color. That's your list for tomorrow."],
      calc:["Pick one problem type in {t}. Write its formula, what each letter means and the units.", "Write the steps like a recipe, then make up a tiny problem and solve it.", "Check against a solved example. Fix the first step that's different."],
      event:["Set 5 minutes. Write the story of {t}: before, during, after.", "Then add specifics: names, laws, places, numbers.", "Check your notes. Missing causes and effects matter more than missing dates."],
      facts:["Write the group names first, then fill in every one you remember.", "Leave gaps for the ones you know are missing.", "Check. Make cards for only the gaps."]},
    feynman:{any:["Explain {t} in 4 or 5 sentences to someone who's never taken the class.", "Circle every fancy word you used. Swap it or explain it.", "Where did you say “it just does”? Reread only that part, then explain it again."],
      calc:["Don't explain the numbers. Explain why the method works for {t}.", "Use a real thing: recipes, money, a car trip.", "Then solve one problem while talking through it. Where you go quiet is your gap."],
      event:["Tell {t} like gossip: who wanted what, who got mad, what they did about it.", "Add “because” or “so” between every part. If you can't, that's your gap.", "Look up just that link, then tell it again with one real detail."]},
    flash:{any:["Make cards for {t}: one question, one short answer each.", "Say the answer before you flip. Every time.", "Be honest: missed cards go back in the pile, easy ones wait a few days."],
      calc:["Don't put whole problems on cards. Put “which formula?” and “what's the first step?”.", "Front: a one-line problem from {t}. Back: the formula and first step.", "Say it before you flip, then do 2 full problems on paper."],
      idea:["Make “why” and “what happens if” cards for {t}, not only definitions.", "Keep the answer to one sentence.", "Say it before you flip. If you only got part of it, call it Almost."],
      event:["Make cards that ask why it matters, not just when it happened.", "Front: the event or person. Back: one cause, one effect.", "Say both before you flip. Got only one? That's Almost."],
      gram:["Front: a sentence with a blank. Back: the right form.", "Say the whole sentence out loud, not just the ending.", "Missed one? Make a new sentence with it before you move on."]},
    cornell:{any:["Fold your notes on {t} or cover the right side.", "In the margin, turn each chunk into a question a teacher could ask.", "Cover the notes and answer your own questions. Star the misses."],
      calc:["Next to each example in your notes, write what type of problem it is and how you can tell.", "Cover the solution. Say the first step, then solve it.", "Star any where you picked the wrong first step."],
      event:["In the margin, write “Why?” and “So what?” questions next to each paragraph.", "Cover the notes and answer with a specific fact each time.", "Star the ones you answered vaguely."]},
    practice:{any:["Pick 5 to 10 questions on {t}. Put your notes out of reach.", "Do one, check it right away, then do the next.", "Got one wrong? Write one line on why, then redo it without looking."],
      calc:["Before each problem, write what you're given and what you need, with units.", "Solve it with no notes. Stuck for 3 minutes? Look at one step only, then keep going.", "Check right away. Redo the misses from scratch at the end."],
      event:["Use short-answer questions on {t}. Answer each in 2 or 3 sentences.", "Every answer needs one specific fact and a “because”.", "Check it. No specific fact means no point, so add one."],
      gram:["Do 10 fill-in-the-blank sentences with no chart.", "Say why you picked each ending.", "Rewrite the misses as full sentences."]},
    interleave:{any:["Pick 2 or 3 topics, not just {t}, and shuffle their questions.", "Before you answer, say which topic it's from and what it needs.", "It'll feel slower. That's the point: picking the right idea is the skill."],
      calc:["Take 2 problems each from 3 different sections and mix them up.", "Before you solve, write which method it needs and what gave it away.", "Picked the wrong method? That's the thing to fix, more than the math."],
      event:["Mix questions from {t} with ones from an earlier unit.", "For each, say the time period first, then answer.", "Then link them: how did the earlier thing lead to the later one?"]},
    elab:{any:["Take one fact about {t}. Ask “why is that true?”", "Answer with “because…”, then ask why again. Go two whys deep.", "Check your notes. End with “this is like…” and something you already know."],
      calc:["Take one rule from {t}. Ask why it works, not how to use it.", "Test it with easy numbers, like 1, 2 and 10.", "Say when it doesn't work. That's usually the trick question."],
      event:["Take one event in {t}. Ask why it happened, then why that happened.", "Then go forward: “so what changed?” Name who won and who lost.", "Check your notes for one piece of evidence for each link."],
      facts:["Take one fact. Ask why it's called that, or what it goes with.", "Link it to something you already know, even something silly.", "Say the fact and the link together, twice."]},
    selfexp:{any:["Take one worked answer or diagram from {t}.", "At each step say what changed and why it had to.", "Cover it and redo it, saying the reasons out loud."],
      calc:["Open one solved problem from {t}.", "At every line, finish: “They did this because…”", "Can't finish the sentence? That line is your gap. Ask about it or look it up, then do a similar one."],
      essay:["Take one strong sample paragraph.", "Label each sentence: claim, evidence or explanation.", "Say what would break if you deleted each one."]},
    dual:{any:["Draw {t} as boxes and arrows. No full sentences.", "Write a verb on every arrow: makes, causes, blocks, turns into.", "Hide your notes and explain the drawing out loud."],
      calc:["Sketch the situation or the graph for one problem in {t}.", "Label what you know and put a ? on what you want.", "Point to where each part of the formula shows up in the picture."],
      event:["Draw a timeline for {t} with 4 to 6 events.", "Above the line: causes. Below it: effects. Connect them with arrows.", "Cover it and redraw it from memory."],
      facts:["Sort them into a table or a map instead of a list.", "Give each group a color or a small doodle.", "Cover one column and fill it back in."],
      text:["Draw the characters or ideas as circles.", "Connect them with what changes between them.", "Put one short quote on each line that proves it."]},
    examples:{any:["Write the idea from {t} in one line.", "Find two real examples of it that look different from each other.", "For each, finish: “This is an example because…” Then name one thing that's not an example."],
      event:["Write the big claim about {t} in one line.", "Find two specific examples: a law, a protest, a person, a number.", "For each, finish: “This shows it because…”"]},
    worked:{any:["Find one finished, good answer for {t}.", "Cover it and guess the next step before you uncover each line.", "Then do a similar one alone, right away."],
      calc:["Read the solved problem one step at a time. Guess the next step first.", "Say why each step happens.", "Then do the twin problem alone, right away. Same method, new numbers."],
      essay:["Read a strong sample answer one sentence at a time.", "Guess what the next sentence has to do: claim, evidence or explain.", "Then write your own for a similar prompt."]},
    mistakes:{any:["Get out your last quiz, homework or practice on {t}.", "For each miss, pick one: didn't know it, mixed it up, or rushed.", "Redo it without looking. Then do one more like it tomorrow."],
      calc:["Take a problem you got wrong in {t}. Find the first line that went wrong.", "Name it: wrong method, setup, units or arithmetic.", "Redo it from that line. Then do one more of the same type."],
      event:["Take a question you missed about {t}.", "Was it a missing fact, the wrong time period, or no “because”?", "Rewrite the answer in 2 sentences with one specific fact."]},
    test:{any:["Set a timer, put notes and phone away, and use real questions.", "Skip what you're stuck on and come back, like on the real thing.", "Grade it. For every miss, write what you'd need to know to get it right."],
      calc:["Make a mini test: 6 to 8 mixed problems, timed, with only what you get on the real one.", "Show your work, because that's where the points are.", "Grade it. Redo every miss from a blank page."],
      event:["Mix it like the real one: some multiple choice, 2 short answers, 1 thesis.", "Time it. Move on when time's up.", "Grade your short answers: a claim, a specific fact and a “because” in each."]},
    review:{any:["Look at only your mistakes and missed cards on {t}. 15 minutes, tops.", "Say each one from memory before you look.", "Pack your stuff and go to sleep. That helps more than another hour."]},
    outline:{any:["Take one prompt about {t}. Underline what it's really asking you to do.", "In 8 minutes write a one-sentence claim and 2 or 3 points under it.", "Give every point one specific piece of evidence. No full paragraphs."],
      event:["Turn {t} into a prompt: “How much did it change…?”", "Write a claim that takes a side, then 2 reasons.", "Under each reason write 2 specific facts and what they prove."]},
    essay:{any:["Spend the first 5 minutes on a claim and a quick outline.", "Write it without stopping. Forgot something? Put ** and keep going.", "Save 3 minutes to check that every paragraph points back to your claim."]},
    rubric:{any:["Put your essay next to the rubric.", "For each row, underline the exact sentence that earns the point. No sentence, no point.", "Rewrite just the weakest paragraph."]},
    evidence:{any:["Pick 2 or 3 big themes for {t}.", "Under each, write 2 or 3 specific facts, quotes or examples.", "Next to each, finish: “This proves…” Then cover it and say them back."],
      text:["Pick 2 or 3 themes in {t}.", "Find 2 short quotes for each, 8 words or less so you can remember them.", "Next to each: who says it, when, and what it proves."]},
    produce:{any:["Look at the English and say the word or sentence first.", "Make 5 sentences of your own with {t}. Make them about your real life.", "Check them, fix them and say the fixed ones out loud."],
      gram:["Pick one form from {t}.", "Say the same sentence for I, you, they and we.", "Write 5 true sentences about your week with it, then check the endings."]},
  };

  // ----- filled-in examples: one topic per class + type, shown with every technique, so you can see how they differ -----
  const EX = {
    "chem.calc":{on:"grams of water from 8.0 g of hydrogen", tech:{
      learn:[["Copied line","8.0 g H₂ ÷ 2.02 g/mol = 3.96 mol H₂"],["Why, next to it","Equations count in moles, not grams, so I switch first."],["Then","Covered it and redid the whole thing with nothing open."]],
      map:[["Problem type","Grams to grams"],["First step from memory","Balance it, then grams → moles."],["Starred","Limiting reactant. I couldn't think of a first step."]],
      recall:[["Asked myself","Grams of one thing to grams of another. What's the plan?"],["Said","Grams → moles → mole ratio → grams."],["Checked","Right order, but I forgot the ratio comes from the balanced equation."]],
      blurt:[["Wrote from memory","2H₂ + O₂ → 2H₂O. Grams ÷ molar mass = moles. Use the ratio. Moles × molar mass = grams."],["Tiny problem","4 g H₂ is about 2 mol, so 2 mol water, so about 36 g."],["Added after checking","Which reactant runs out matters if they give you both."]],
      feynman:[["Not this","“You do stoichiometry with the molar ratio.”"],["This","“It's a recipe. The equation says 2 scoops of hydrogen make 2 scoops of water. A mole is just the scoop. The scale reads grams, so I turn grams into scoops, use the recipe, and turn it back.”"]],
      flash:[["Not this","Front: the whole word problem"],["This","Front: You have grams and want grams of something else. First step? Back: Divide by molar mass to get moles."]],
      practice:[["Before solving","Given: 8.0 g H₂. Need: g H₂O. Path: g → mol → mol → g."],["Work","8.0 ÷ 2.02 = 3.96 mol H₂ → 3.96 mol H₂O → × 18.02 = 71 g"],["Check","More water than hydrogen? Yes, oxygen adds mass."]],
      interleave:[["Mixed set","1 grams to grams, 1 molarity, 1 gas law, 1 limiting reactant"],["Before solving","“It gives liters and moles, so it's molarity.”"],["What it trains","Spotting the type, which the test never tells you."]],
      elab:[["Fact","You have to balance the equation first."],["Why?","Because atoms don't disappear, so both sides need the same number."],["Why does that matter here?","Because the mole ratio comes from those numbers. Wrong balance, wrong answer."]],
      selfexp:[["Line","3.96 mol H₂ × (2 mol H₂O / 2 mol H₂)"],["They did this because…","the equation says 2 H₂ make 2 H₂O, and H₂ goes on the bottom so it cancels."]],
      dual:[["Draw","g H₂ →[÷ 2.02]→ mol H₂ →[ratio 2:2]→ mol H₂O →[× 18.02]→ g H₂O"],["Say it","“Down to moles, across the bridge, back up to grams.”"]],
      examples:[["Idea","The mole ratio comes from the balanced equation."],["Example 1","2H₂ + O₂ → 2H₂O: 2 to 2, so the moles match."],["Example 2","N₂ + 3H₂ → 2NH₃: 3 to 2, so they don't."]],
      cornell:[["Notes","Worked example: 8.0 g H₂ → 71 g H₂O"],["Margin question","How can I tell this is grams to grams? What's step 1?"]],
      worked:[["Uncovered","8.0 g H₂ ÷ 2.02 = 3.96 mol H₂"],["Guessed next","“Now the ratio from the equation.”"],["Twin problem","Grams of CO₂ from 12.0 g of carbon"]],
      mistakes:[["Wrong","8.0 g H₂ × (2/2) = 8.0 g H₂O"],["First wrong line","Used the mole ratio on grams."],["Rule for next time","Ratios only work on moles. Convert first."]],
      test:[["Mini test","7 mixed problems, 20 minutes, periodic table and calculator only"],["After","Missed 2: one setup, one sig figs. Redid both on a blank page."]],
      review:[["The night before","Say the 3 steps out loud, redo 1 old mistake, sleep."]]}},
    "chem.idea":{on:"why salt melts at 801 °C but candle wax melts so easily", tech:{
      learn:[["Read","One section on ionic bonding"],["Closed it, wrote","Salt is made of + and − ions that hold on tight in a grid."],["Added in blue","It's the attraction between ions you have to overcome, not “breaking molecules”."]],
      map:[["Topic","Types of bonding"],["What I know","Ionic = metal + nonmetal. Covalent = sharing."],["Blank","How bonding explains melting point. That's first."]],
      recall:[["Asked myself","Why does salt need so much heat to melt?"],["Wrote","Strong pull between Na⁺ and Cl⁻ in every direction."],["Checked","Right. I left out that wax only has weak forces between its molecules."]],
      blurt:[["Particles","Na⁺ and Cl⁻ ions packed in a grid, every + next to a −"],["Force behind it","Opposite charges attract, and it's strong"],["If I changed one thing","Bigger charges, like Mg²⁺ and O²⁻, melt even higher"],["Missed (in blue)","Melted salt conducts because the ions can move"]],
      feynman:[["Not this","“NaCl has a high melting point due to electrostatic forces in the lattice.”"],["This","“Salt is like a wall of magnets, every one stuck to the ones around it. To melt it you have to pull a lot of magnets loose. Wax is more like a pile of spaghetti. The strands barely hold on to each other.”"]],
      flash:[["Not this","Front: Ionic bond. Back: a definition you copied"],["This","Front: Why does salt melt so much higher than wax? Back: Ions attract strongly; wax molecules only have weak forces between them."]],
      practice:[["Question","Which melts higher, NaCl or MgO?"],["Answer","MgO, because 2+ and 2− pull harder than 1+ and 1−."],["Check","I said why, not just which one."]],
      interleave:[["Mixed set","1 melting point, 1 conductivity, 1 molecule shape"],["Before answering","“This one's about particles being free to move, so it's conductivity.”"]],
      elab:[["Fact","Salt melts at 801 °C."],["Why?","Because its ions are held together strongly."],["Why strongly?","Because + and − attract, and each ion is surrounded by opposite charges."],["Like","Pulling one magnet out of a whole box of them"]],
      selfexp:[["Diagram","Salt grid → heat → loose ions"],["Said","“Heat makes ions shake. Once they shake hard enough to slide past each other, it's a liquid.”"]],
      dual:[["Draw","+ − + − grid with thick lines. Next to it, long wax strands with thin dotted lines."],["Arrows","Heat → shakes ions → breaks up grid → liquid"],["Say it","“Thick lines take more heat to beat.”"]],
      examples:[["Idea","Stronger attraction means a higher melting point."],["Example 1","NaCl, 801 °C: ions"],["Example 2","Ice, 0 °C: weaker forces between water molecules"],["Not an example","Color. It says nothing about how tightly things hold on."]],
      cornell:[["Notes","Ionic solids: high melting point, conduct when melted"],["Margin question","Why do they conduct melted but not solid?"]],
      mistakes:[["My answer","“Wax melts by breaking its covalent bonds.”"],["What went wrong","Mixed up bonds inside a molecule with forces between molecules"],["Fixed","Melting wax only beats the forces between molecules."]],
      test:[["Mini test","8 mixed questions, at least 3 that say “explain why”"],["Grading","Did I name the particles and the force? Both, or no point."]]}},
    "chem.facts":{on:"polyatomic ions", tech:{
      learn:[["Not this","All 20 at once"],["This","8 today, grouped: nitrogen ones, sulfur ones, carbon ones"]],
      recall:[["Covered the formulas","Nitrate? NO₃⁻. Nitrite? NO₂⁻. Sulfate? SO₄²⁻."],["Marked","Forgot the charge on phosphate: PO₄³⁻"]],
      blurt:[["Group names first","Nitrogen: nitrate, nitrite, ammonium. Sulfur: sulfate, sulfite."],["Gap","Ammonium's charge. It's NH₄⁺, the common positive one."]],
      flash:[["Front","Sulfate"],["Back","SO₄²⁻ (say the charge too, or it's a miss)"],["Also flip it","See SO₄²⁻, say sulfate"]],
      elab:[["Fact","Nitrate is NO₃⁻ and nitrite is NO₂⁻."],["Pattern","-ate has one more oxygen than -ite"],["Works again","Sulfate SO₄²⁻, sulfite SO₃²⁻"]],
      dual:[["Draw a table","Rows: N, S, C, P. Columns: -ate, -ite."],["Cover","The -ate column, then fill it back in"]],
      practice:[["Use them","Write calcium nitrate: Ca²⁺ and NO₃⁻ → Ca(NO₃)₂"],["Why","Tests ask you to use the ions, not list them."]],
      mistakes:[["Wrong","Calcium nitrate = CaNO₃"],["Fixed","Charges have to add to zero, so you need two nitrates."]]}},
    "history.event":{on:"the Stamp Act crisis (1765)", tech:{
      learn:[["Led to it","Britain owed a lot after the French and Indian War"],["Happened","1765: a tax on printed paper. Colonists boycotted and protested."],["Changed","Repealed in 1766, but colonists had learned to act together"],["Who cared","Printers, lawyers and merchants, the people who used the most paper"]],
      map:[["Timeline","1763 war ends → 1764 Sugar Act → 1765 Stamp Act → 1766 repeal"],["Arrow","War debt → taxes"],["Missing","The Declaratory Act. Study that."]],
      recall:[["Not this","When was the Stamp Act?"],["This","Why did the Stamp Act make people angrier than earlier taxes?"],["Answer","It was a direct tax inside the colonies, on everyday paper, and they had no vote in Parliament."]],
      blurt:[["Before","War debt. Britain wants the colonies to help pay."],["During","Stamps on newspapers and legal papers. Boycotts. Stamp Act Congress."],["After","Repealed 1766. Declaratory Act the same year."],["Missed (in blue)","Sons of Liberty scared off the stamp collectors"]],
      feynman:[["Not this","“The Stamp Act caused colonial resistance due to taxation without representation.”"],["This","“Britain was broke from a war, so it taxed the colonists' paper. The colonists said: you never let us vote on this. So they quit buying British stuff until British merchants begged Parliament to drop it.”"]],
      flash:[["Not this","Front: Stamp Act. Back: 1765"],["This","Front: Stamp Act. Back: Cause: war debt. Effect: first big protest by many colonies together."]],
      cornell:[["Notes","1766: Parliament repeals it, passes Declaratory Act"],["Margin question","Why give in and then claim the right to tax anyway?"]],
      practice:[["Question","Explain one effect of the Stamp Act."],["Not this","“It made the colonists mad.”"],["This","“It pushed colonies to work together, because nine of them sent people to the Stamp Act Congress in 1765 to protest as a group.”"]],
      interleave:[["Mixed set","1 on the Stamp Act, 1 on Jamestown, 1 on the Constitution"],["Say first","“1760s, right after the war with France.”"],["Link","Fear of faraway power in 1765 → limits on power in 1787"]],
      elab:[["Event","Colonists boycotted British goods."],["Why?","Because they couldn't vote the tax out."],["Why did it work?","Because British merchants lost money and pushed Parliament to repeal it."],["So what changed?","Colonists saw that acting together worked, and did it again after 1767."]],
      selfexp:[["Take","A cause and effect paragraph in your book"],["At each sentence","“This is here because it shows why merchants cared.”"]],
      dual:[["Timeline","1763 — 1764 — 1765 — 1766"],["Above (causes)","War debt → need money"],["Below (effects)","Boycotts → repeal → Declaratory Act"],["Then","Cover it and redraw it"]],
      examples:[["Claim","Colonists got better at resisting together."],["Example 1","The Stamp Act Congress, 1765: nine colonies"],["Example 2","Boycotts of British goods in several port cities"],["Because","Both needed people in different colonies to agree."]],
      outline:[["Prompt","How much did British taxes change how colonists saw Britain, 1763–1776?"],["Claim","A lot: colonists went from proud British subjects to seeing Parliament as a threat, though many still hoped to stay."],["Point 1","Stamp Act 1765 → “no taxation without representation”"],["Point 2","Olive Branch Petition 1775 → many still wanted peace"]],
      evidence:[["Theme","Colonists resisting British power"],["Fact","Stamp Act Congress, 1765"],["This proves…","colonies could organize together before the war."]],
      mistakes:[["My answer","“The Stamp Act started the Revolution.”"],["What went wrong","Skipped 10 years and had no “because”"],["Fixed","“It started a pattern of organized protest that grew into the Revolution by 1775.”"]],
      test:[["Mini test","10 multiple choice, 2 short answers, 1 thesis, 30 minutes"],["Grading","Short answer 2 had no specific fact. Added the Stamp Act Congress."]],
      review:[["The night before","Say 5 cause → effect chains out loud. Then sleep."]]}},
    "history.essay":{on:"“How much did the French and Indian War change Britain and its colonies?”", tech:{
      learn:[["Find","One essay that got a good score"],["Mark","Circle the claim, box each fact, underline each “this shows”"]],
      evidence:[["Theme: money","War debt → Sugar Act 1764, Stamp Act 1765"],["Theme: land","Proclamation of 1763 → colonists couldn't settle past the Appalachians"],["This proves…","Britain went from mostly leaving the colonies alone to controlling them."]],
      outline:[["Underline","How much did it CHANGE. So I need before and after."],["Claim","It changed a lot: Britain stopped leaving the colonies alone and started taxing and controlling them, even though most colonists still felt British."],["Point 1","Taxes: Sugar Act, Stamp Act"],["Point 2","Land: Proclamation of 1763"],["Stayed the same","Trade with Britain and loyalty to the king"]],
      worked:[["Uncovered","“Before 1763, Britain mostly let the colonies run themselves.”"],["Guessed next","“Now it needs what changed, with a fact.”"],["Then","Wrote my own for a different prompt"]],
      essay:[["First 5 minutes","Claim + 2 points + 4 facts"],["Middle","Forgot the year of the Proclamation, wrote ** and kept going"],["Last 3 minutes","Checked that each paragraph says how it changed things"]],
      rubric:[["Row","Uses evidence to support the argument"],["Sentence that earns it","“The Stamp Act taxed printed paper, which shows Britain now wanted money directly from colonists.”"],["Weakest","Paragraph 2 had a fact but no “which shows”. Rewrote it."]],
      blurt:[["Prompt","In my words: was it really different after the war?"],["Facts I can name","Debt, Proclamation of 1763, Sugar Act, Stamp Act"],["Missed","Anything that stayed the same"]],
      selfexp:[["Sentence","“The Proclamation blocked settlers from moving west.”"],["Label","Evidence. Delete it and the claim has nothing behind it."]],
      mistakes:[["My claim","“The war changed many things.”"],["What went wrong","Doesn't say what or how much"],["Fixed","“It ended Britain's hands-off approach, mostly through new taxes and limits on land.”"]],
      test:[["Do","One full prompt with the real time limit"],["After","Grade it with the rubric before you look at a sample"]]}},
    "bio.idea":{on:"photosynthesis", tech:{
      recall:[["Asked myself","Where does the oxygen a plant gives off come from?"],["Wrote","From water, split in the light reactions"],["Checked","Right. Most people say CO₂."]],
      blurt:[["Where","Chloroplast"],["In and out","Light, water, CO₂ in. Sugar and oxygen out."],["If one part stopped","No light means no ATP or NADPH, so soon no sugar"],["Missed (in blue)","The Calvin cycle happens in the stroma"]],
      feynman:[["Not this","“Light-dependent reactions produce ATP and NADPH for the Calvin cycle.”"],["This","“A leaf is a tiny kitchen. Sunlight charges the batteries first. Then the batteries run the oven that turns air into sugar.”"]],
      flash:[["Not this","Front: Chloroplast. Back: an organelle"],["This","Front: What happens to sugar-making if you turn off the light? Back: It stops soon, because ATP and NADPH run out."]],
      elab:[["Fact","Leaves are green."],["Why?","Because chlorophyll reflects a lot of green light."],["So?","Plants grow worse under only green light."]],
      dual:[["Draw","Light + water → light reactions → ATP and NADPH → Calvin cycle (+ CO₂) → sugar"],["Arrow words","splits, charges, builds"]],
      practice:[["Question","A plant is in the light with no CO₂. What happens?"],["Answer","Sugar-making stops, because the Calvin cycle has no carbon to build with."]],
      mistakes:[["My answer","“Plants do photosynthesis and animals do respiration.”"],["Fixed","Plants do both. They need respiration all day too."]]}},
    "math.calc":{on:"solving x² − 5x + 6 = 0", tech:{
      learn:[["Copied line","(x − 2)(x − 3) = 0"],["Why, next to it","−2 and −3 multiply to 6 and add to −5."],["Then","Covered it and redid it"]],
      recall:[["Asked myself","A quadratic equals zero. What are my options?"],["Said","Factor, quadratic formula, complete the square, graph"],["Then","When is factoring faster? When the numbers are small."]],
      blurt:[["Recipe","Get 0 on one side → factor → set each part to 0 → solve → check"],["Tiny problem","x² − 9 = 0 → x = 3 or −3"]],
      feynman:[["Not this","“You use the zero product property.”"],["This","“If two numbers multiply to zero, one of them has to be zero. So I split it into two easy ones.”"]],
      flash:[["Not this","Front: the whole problem"],["This","Front: x² − 5x + 6 = 0. First move? Back: Factor. Find two numbers that multiply to 6 and add to −5."]],
      practice:[["Before solving","It's a quadratic, already equal to 0, small numbers → factor"],["Work","(x − 2)(x − 3) = 0 → x = 2 or 3"],["Check","4 − 10 + 6 = 0 ✓"]],
      interleave:[["Mixed set","1 quadratic, 1 linear, 1 exponential"],["Before solving","“The x is in the exponent, so I need logs.”"]],
      elab:[["Rule","Set each factor equal to zero."],["Why?","Because only zero makes a product zero."],["When doesn't it work?","If it equals 6 instead of 0"]],
      selfexp:[["Line","x − 2 = 0 or x − 3 = 0"],["They did this because…","one of the two has to be zero for the product to be zero."]],
      dual:[["Sketch","A U shape crossing the x-axis at 2 and 3"],["Point to it","The answers are where the graph hits zero."]],
      worked:[["Uncovered","x² − 5x + 6 = 0"],["Guessed next","“Two numbers that multiply to 6 and add to −5.”"],["Twin problem","x² + 2x − 15 = 0"]],
      mistakes:[["Wrong","x(x − 5) = −6, so x = −6"],["First wrong line","Split it when it wasn't equal to 0"],["Rule for next time","Get zero on one side first."]],
      test:[["Mini test","8 mixed problems, 25 minutes"],["After","Missed 2. Both were sign errors, so I'll plug answers back in."]]}},
    "physics.calc":{on:"a 10 kg box pushed with 50 N, with 20 N of friction", tech:{
      practice:[["Sketch","Arrow right 50 N, arrow left 20 N"],["Given / need","m = 10 kg, need a"],["Work","Net force 30 N. a = 30 ÷ 10 = 3 m/s²"]],
      feynman:[["Not this","“F = ma.”"],["This","“Friction eats some of your push. Only what's left over speeds the box up.”"]],
      recall:[["Asked myself","When do I use F = ma?"],["Said","When forces don't cancel. F is the net force, not just the push."]],
      flash:[["Front","Pushed with 50 N, friction 20 N. First step?"],["Back","Find the net force: 30 N"]],
      dual:[["Draw","A box, long arrow right, short arrow left"],["Point to it","The extra length is the net force."]],
      mistakes:[["Wrong","a = 50 ÷ 10 = 5"],["First wrong line","Forgot friction"],["Rule for next time","Draw every force before any math."]]}},
    "social.idea":{on:"supply and demand", tech:{
      recall:[["Asked myself","A freeze ruins the orange crop. What happens to the price?"],["Said","Supply drops, so the price goes up."]],
      blurt:[["In one sentence","Prices move until buyers and sellers match"],["If one thing changed","More buyers, same supply → price up"],["Real example","Concert tickets"]],
      feynman:[["Not this","“Equilibrium shifts when supply is constrained.”"],["This","“If ten people want the last five pairs of shoes, the price goes up until only five still want them.”"]],
      examples:[["Idea","Less supply pushes prices up."],["Example 1","Oranges after a freeze"],["Example 2","Sold-out sneakers being resold"],["Not an example","A store having a sale to clear shelves"]],
      elab:[["Fact","Gas costs more in summer."],["Why?","Because more people drive."],["Why does that raise it?","Because demand grows faster than supply can."]],
      dual:[["Draw","Two crossing lines. Slide supply left, see where they cross now."],["Say it","“The crossing point went up, so the price did too.”"]],
      flash:[["Front","Supply goes down, demand stays the same. Price?"],["Back","Goes up, because fewer items for the same buyers"]]}},
    "english.text":{on:"“The fog comes on little cat feet.” (Carl Sandburg)", tech:{
      recall:[["Closed the book","The fog shows up like a cat, sits, and moves on."],["Author's choice","A metaphor, fog = cat"],["Checked","The exact words are “on little cat feet”."]],
      blurt:[["Literally","Fog rolls into a city"],["Choice","Compares it to a cat"],["Exact words","“little cat feet”"],["Effect","It feels quiet and sneaky, not scary"]],
      feynman:[["Not this","“The metaphor creates imagery.”"],["This","“He picks a cat because cats show up without a sound and leave when they want. So does fog.”"]],
      elab:[["Detail","He says “little” feet."],["Why?","Because it makes something huge feel soft."],["Without it?","“Cat feet” alone is less gentle."]],
      evidence:[["Theme","Nature is quiet but in charge"],["Quote","“on little cat feet”"],["This proves…","the fog arrives on its own terms, with no noise."]],
      dual:[["Circles","Fog, cat, city"],["Lines","Fog — cat: silent. Fog — city: looks over it, then leaves"]]}},
    "english.essay":{on:"“Should schools start later?”", tech:{
      outline:[["Underline","Should. So I have to pick a side."],["Claim","Yes: later start times help students learn because tired teens can't focus."],["Point 1","Sleep: teens' body clocks run late"],["Point 2","Grades and driving safety"],["Other side","Buses and sports. Answer: start 30 minutes later, not 2 hours"]],
      evidence:[["Theme","Sleep affects learning"],["Example","First period: half the class is half asleep"],["This proves…","the time is the problem, not the students."]],
      essay:[["First 5 minutes","Claim + 2 points + the other side"],["Middle","Couldn't remember a number, wrote ** and kept going"]],
      rubric:[["Row","Explains how the evidence supports the claim"],["Sentence that earns it","“This matters because a tired student misses the lesson even if they show up.”"]],
      worked:[["Uncovered","“Schools should start later.”"],["Guessed next","“Needs a because.”"],["Then","Wrote my own claim for a new prompt"]]}},
    "lang.facts":{on:"Spanish food words", tech:{
      learn:[["Not this","40 words in a row"],["This","10 today, grouped: fruit, drinks, things you order"]],
      flash:[["Front","apple"],["Say it out loud, then flip","la manzana (with the la)"],["Then","“Como una manzana.”"]],
      recall:[["Covered the Spanish","milk? la leche. bread? el pan."],["Marked","Said “el leche”. It's la."]],
      produce:[["Not this","Reading the list again"],["This","“Quiero un café con leche, por favor.” Said out loud, like I'm ordering."]],
      elab:[["Word","la cuchara (spoon)"],["Link","I scoop with a cuchara"],["Say both","twice"]]}},
    "lang.gram":{on:"the Spanish past tense of hablar", tech:{
      learn:[["Pattern","hablé, hablaste, habló, hablamos, hablaron"],["Then","Covered it and wrote it again with trabajar"]],
      practice:[["Sentence","Ayer yo ___ con mi abuela. (hablar)"],["Answer","hablé, because it's “I” and it's finished"]],
      flash:[["Front","Ayer nosotros ___ (hablar)"],["Back","hablamos. Say the whole sentence."]],
      produce:[["True sentences","“Ayer hablé con mi primo.” “Mis amigos hablaron en clase.”"],["Check","Accent on hablé. Without it, it's a different form."]],
      worked:[["Uncovered","hablar → habl-"],["Guessed next","“Add the ending for I: -é.”"],["Twin","Same thing with cantar"]],
      mistakes:[["Wrong","Yo habló"],["What went wrong","Used the he/she ending"],["Fixed","Yo hablé"]]}},
    "general.idea":{on:"why we have seasons", tech:{
      learn:[["Read","One page"],["Closed it, wrote","Earth is tilted, so each half gets more direct sun for part of the year."],["Added in blue","It's not about being closer to the sun."]],
      map:[["Topic","Seasons"],["What I know","Something about the tilt"],["Blank","Why it's opposite in Australia. That's first."]],
      recall:[["Asked myself","Why is it winter in Australia in July?"],["Wrote","Their half is tilted away from the sun."]],
      blurt:[["What it is","Changes in sunlight over the year"],["Cause","Earth's tilt"],["If one thing changed","No tilt → almost no seasons"]],
      feynman:[["Not this","“Axial tilt affects solar intensity.”"],["This","“Shine a flashlight straight at a wall, then at an angle. The angled one is dimmer. Winter is the angled one.”"]],
      elab:[["Fact","Summer days are longer."],["Why?","Because your half leans toward the sun."],["Like","Leaning toward a campfire"]],
      dual:[["Draw","Sun in the middle, a tilted Earth on each side"],["Arrow words","leans toward → summer, leans away → winter"]],
      examples:[["Idea","More direct light means more heat."],["Example 1","Noon is hotter than 6 pm"],["Example 2","The equator is hotter than the poles"]],
      flash:[["Front","If Earth had no tilt, what would happen to seasons?"],["Back","They'd mostly disappear"]],
      cornell:[["Notes","Tilt = about 23.5°"],["Margin question","What would change if it were 0?"]],
      mistakes:[["My answer","“Summer is when we're closest to the sun.”"],["Fixed","We're actually closest in early January. It's the tilt."]],
      interleave:[["Mixed set","1 on seasons, 1 on moon phases, 1 on tides"],["Before answering","“This is about the moon's position, not the tilt.”"]],
      test:[["Mini test","10 questions, 15 minutes, nothing open"],["After","Wrote what I'd need to know for each miss"]],
      selfexp:[["Diagram","Earth on the June side"],["Said","“The top leans in, so the north gets more direct light.”"]],
      practice:[["Question","Why are the poles cold all year?"],["Answer","Light always hits them at a low angle, so it's spread out."]],
      review:[["The night before","Say your 5 worst cards, then sleep."]]}},
    "general.facts":{on:"a list of 30 vocab terms", tech:{
      learn:[["Not this","All 30 at once"],["This","10 today, sorted into 3 groups"]],
      flash:[["Not this","Flipping right away and thinking “yeah, I knew that”"],["This","Say it first. Wrong or blank? Missed."]],
      recall:[["Covered the definitions","Said each one in my own words"],["Marked","4 misses. Did just those again."]],
      blurt:[["Group names first","Then every term I remember under each"],["Gap","2 missing from group 3. Those get cards."]],
      elab:[["Term","benevolent (kind)"],["Link","bene- means good, like benefit"]],
      dual:[["Table","Columns: term, my words, tiny doodle"],["Cover","The middle column and fill it back in"]]}},
  };

  // ----- solved problems with a twin to try alone. steps: [what they did, why] -----
  const WORKED = [
    {s:"chem", rx:/stoich|grams? to grams?|mole ratio|\bmoles?\b|reaction/i, t:"Grams to grams", q:"How many grams of water form when 8.0 g of H₂ burns in plenty of oxygen?", steps:[["Balance it: 2H₂ + O₂ → 2H₂O","The numbers in front give you the mole ratio, so this comes first."],["8.0 g H₂ ÷ 2.02 g/mol = 3.96 mol H₂","Equations count in moles, not grams."],["3.96 mol H₂ × (2 mol H₂O ÷ 2 mol H₂) = 3.96 mol H₂O","Use the ratio to cross from hydrogen to water."],["3.96 mol H₂O × 18.02 g/mol = 71 g H₂O","The question wants grams, so turn moles back. Round at the very end: 8.0 has 2 sig figs, so 71."]], twin:"How many grams of CO₂ form when 12.0 g of carbon burns in plenty of oxygen? (C + O₂ → CO₂)", a:"44.0 g. 12.0 g ÷ 12.01 = 1.00 mol C → 1.00 mol CO₂ → × 44.01 = 44.0 g"},
    {s:"chem", rx:/limiting|excess/i, t:"Limiting reactant", q:"5.0 mol of H₂ reacts with 2.0 mol of O₂. Which one runs out, and how many moles of water form?  (2H₂ + O₂ → 2H₂O)", steps:[["If all the H₂ reacts: 5.0 × (2 ÷ 2) = 5.0 mol H₂O","Pretend each one is used up and see how much it makes."],["If all the O₂ reacts: 2.0 × (2 ÷ 1) = 4.0 mol H₂O","Same thing for the other one."],["O₂ makes less, so O₂ runs out first","The one that makes LESS product is limiting."],["Answer: 4.0 mol H₂O","Once O₂ is gone, the reaction stops."]], twin:"2.0 mol of N₂ reacts with 3.0 mol of H₂. Which runs out, and how many moles of NH₃ form?  (N₂ + 3H₂ → 2NH₃)", a:"H₂ runs out. N₂ could make 4.0 mol, H₂ can only make 2.0 mol, so you get 2.0 mol NH₃."},
    {s:"chem", rx:/molar|concentration|solution|dilution/i, t:"Molarity", q:"You dissolve 5.85 g of NaCl to make 500. mL of solution. What's the molarity?", steps:[["Molarity = moles ÷ liters","Write what you need first. We have neither yet."],["5.85 g ÷ 58.44 g/mol = 0.100 mol","Grams to moles, like almost every chem problem."],["500. mL = 0.500 L","It has to be liters. This is the most common mistake."],["0.100 mol ÷ 0.500 L = 0.200 M","Now it's just dividing."]], twin:"You dissolve 4.00 g of NaOH (40.00 g/mol) to make 250. mL of solution. What's the molarity?", a:"0.400 M. 4.00 ÷ 40.00 = 0.100 mol, and 0.100 ÷ 0.250 L = 0.400 M"},
    {s:"chem", rx:/\bgas|pv ?=|boyle|charles/i, t:"Ideal gas law", q:"What volume does 0.50 mol of gas take up at 273 K and 1.0 atm?", steps:[["You have n, T and P, and you want V, so use PV = nRT","One set of conditions and moles means the ideal gas law."],["V = nRT ÷ P","Solve for the letter you want before you put in numbers."],["V = (0.50)(0.0821)(273) ÷ 1.0","R = 0.0821 because we're using L and atm. T has to be in kelvin."],["V = 11 L","Check: 1 mol is about 22.4 L here, so half of that makes sense."]], twin:"What's the pressure of 2.0 mol of gas in a 4.0 L tank at 300. K?", a:"12 atm. P = nRT ÷ V = (2.0)(0.0821)(300) ÷ 4.0 = 12.3, so 12 atm"},
    {s:"chem", rx:/\bph\b|acid|base|titrat/i, t:"pH", q:"What's the pH of 0.010 M HCl?", steps:[["HCl is a strong acid, so [H⁺] = 0.010 M","Strong acids split up all the way. Ask “strong or weak?” first."],["pH = −log[H⁺] = −log(0.010)","That's the definition."],["pH = 2.00","0.010 is 10⁻², so the log is −2. Below 7, so acidic. That fits."]], twin:"What's the pH of 0.0010 M NaOH at 25 °C?", a:"11.00. NaOH is a strong base, so [OH⁻] = 0.0010, pOH = 3.00 and pH = 14.00 − 3.00 = 11.00"},
    {s:"chem", rx:/balanc/i, t:"Balancing equations", q:"Balance: C₃H₈ + O₂ → CO₂ + H₂O", steps:[["Carbon: 3 on the left, so 3CO₂","Start with something that shows up once on each side."],["Hydrogen: 8 on the left, so 4H₂O","Same idea. 4 × 2 = 8."],["Oxygen: right side has 6 + 4 = 10, so 5O₂","Save oxygen for last because it's in more than one place."],["C₃H₈ + 5O₂ → 3CO₂ + 4H₂O","Count every atom one more time."]], twin:"Balance: Fe + O₂ → Fe₂O₃", a:"4Fe + 3O₂ → 2Fe₂O₃"},
    {s:"chem", rx:/calorim|heat|thermo|enthalp/i, t:"Heat (q = mcΔT)", q:"How much heat warms 50.0 g of water from 20.0 °C to 30.0 °C? (c = 4.18 J/g·°C)", steps:[["Mass, specific heat and a temperature change → q = mcΔT","Those three together always mean this formula."],["ΔT = 30.0 − 20.0 = 10.0 °C","Always final minus start."],["q = (50.0)(4.18)(10.0) = 2,090 J","Plug in and check that grams and °C cancel."],["Positive, so the water gained heat","The sign tells you the direction."]], twin:"100. g of water cools from 80.0 °C to 75.0 °C. What's q?", a:"−2,090 J. ΔT = −5.0 °C, so (100.)(4.18)(−5.0) = −2,090 J. The water lost heat."},
    {s:"chem", rx:/electron|configur|atomic structure|orbital/i, t:"Electron configuration", q:"Write the electron configuration of sulfur.", steps:[["Sulfur is number 16, so 16 electrons","Atomic number = protons = electrons in a neutral atom."],["Fill in order: 1s² 2s² 2p⁶ (10 so far)","s holds 2, p holds 6. Lowest energy first."],["3s² 3p⁴ (16)","Stop when you run out of electrons."],["1s² 2s² 2p⁶ 3s² 3p⁴","Check: the small numbers add to 16."]], twin:"Write the electron configuration of calcium.", a:"1s² 2s² 2p⁶ 3s² 3p⁶ 4s² (20 electrons, and 4s fills before 3d)"},
    {s:"chem", rx:/bond|lewis|vsepr|shape|geometry|molecul/i, t:"Lewis structure and shape", q:"What shape is NH₃?", steps:[["Count valence electrons: 5 + 3(1) = 8","Those are the only ones you draw."],["N in the middle, 3 single bonds. That uses 6.","Hydrogen only makes one bond, so it can't be in the middle."],["The last 2 are a lone pair on N","Now nitrogen has 8 around it."],["4 groups, 1 is a lone pair → trigonal pyramidal","The lone pair pushes the bonds down but isn't part of the shape's name."]], twin:"What shape is H₂O?", a:"Bent. 8 valence electrons, 2 bonds and 2 lone pairs on oxygen."},
    {s:"chem", rx:/naming|nomencl|polyatomic|formulas?\b|ionic compound/i, t:"Naming compounds", q:"Name Fe₂(SO₄)₃.", steps:[["SO₄ is sulfate, and it's 2−","Spot the polyatomic ion first."],["3 sulfates = 6−, so 2 irons = 6+, so each is 3+","Charges have to add to zero."],["Iron(III) sulfate","Iron can have different charges, so you have to say which one."]], twin:"Name Cu(NO₃)₂.", a:"Copper(II) nitrate. 2 nitrates = 2−, so the copper is 2+."},
    {s:"math", rx:/quadratic|factor|polynomial|zeros|roots/i, t:"Quadratic by factoring", q:"Solve x² − 5x + 6 = 0", steps:[["It's already equal to 0","Factoring only works with 0 on one side."],["Two numbers that multiply to 6 and add to −5: −2 and −3","That undoes the multiplying."],["(x − 2)(x − 3) = 0","Multiply it back out in your head to check."],["x = 2 or x = 3","One of the parts has to be zero."]], twin:"Solve x² + 2x − 15 = 0", a:"x = 3 or x = −5. It factors to (x − 3)(x + 5) = 0."},
    {s:"math", rx:/linear|equation|solving|algebra/i, t:"Linear equation", q:"Solve 3(x − 2) = 2x + 5", steps:[["3x − 6 = 2x + 5","Clear the parentheses first. The 3 hits both parts."],["x − 6 = 5","Get the x's on one side."],["x = 11","Undo the −6."],["Check: 3(9) = 27 and 2(11) + 5 = 27","Plugging it back in catches most mistakes."]], twin:"Solve 5(x + 1) = 3x + 13", a:"x = 4. 5x + 5 = 3x + 13 → 2x = 8"},
    {s:"math", rx:/\blog|exponential eq/i, t:"Log equation", q:"Solve log₂(x) + log₂(x − 2) = 3", steps:[["log₂(x(x − 2)) = 3","Adding logs with the same base means multiplying inside."],["x(x − 2) = 2³ = 8","Rewrite it without the log."],["x² − 2x − 8 = 0 → (x − 4)(x + 2) = 0","Now it's just a quadratic."],["x = 4 only","x = −2 would put a negative inside a log. Always check for this."]], twin:"Solve log₃(x) + log₃(x − 6) = 3", a:"x = 9. x² − 6x − 27 = 0 gives 9 and −3, and −3 doesn't work in a log."},
    {s:"math", rx:/trig|sin|cos|unit circle|radian/i, t:"Trig equation", q:"Solve 2 sin x − 1 = 0 for 0 ≤ x < 2π", steps:[["sin x = 1/2","Get the trig function alone, like you would with x."],["The basic angle is π/6","You know sin(π/6) = 1/2 from the unit circle."],["Sine is positive in quadrants 1 and 2","That's why there are two answers."],["x = π/6 or 5π/6","Quadrant 2 is π − π/6."]], twin:"Solve 2 cos x + 1 = 0 for 0 ≤ x < 2π", a:"x = 2π/3 or 4π/3. cos x = −1/2, and cosine is negative in quadrants 2 and 3."},
    {s:"math", rx:/exponential|growth|decay|interest/i, t:"Growth and decay", q:"$500 grows 3% a year. How much is there after 10 years?", steps:[["A percent change every year → A = P(1 + r)ᵗ","“Percent each year” means exponential, not adding the same amount."],["P = 500, r = 0.03, t = 10","Turn the percent into a decimal."],["A = 500(1.03)¹⁰ ≈ $671.96","Do the exponent first, then multiply."]], twin:"A $2,000 laptop loses 15% of its value each year. What's it worth after 3 years?", a:"$1,228.25. 2000(0.85)³, because losing 15% leaves 85%."},
    {s:"math", rx:/deriv|calculus|product rule|differentiat/i, t:"Derivative (product rule)", q:"Find the derivative of x²eˣ", steps:[["Two things multiplied that both have x → product rule","You can't just take each derivative and multiply."],["u = x², v = eˣ, so u′ = 2x, v′ = eˣ","Writing these down stops most mistakes."],["u′v + uv′ = 2xeˣ + x²eˣ","First one changes, then the second one changes."],["= xeˣ(x + 2)","Factor out what they share."]], twin:"Find the derivative of x sin x", a:"sin x + x cos x"},
    {s:"math", rx:/stat|z-?score|normal|standard dev/i, t:"Z-score", q:"Test scores have a mean of 70 and a standard deviation of 8. What's the z-score of an 86?", steps:[["z = (value − mean) ÷ standard deviation","It asks how many standard deviations away you are."],["86 − 70 = 16","How far above the mean."],["16 ÷ 8 = 2","So an 86 is 2 standard deviations above average."]], twin:"Mean 500, standard deviation 100. What's the z-score of a 350?", a:"−1.5. It's below the mean, so it's negative."},
    {s:"physics", rx:/force|newton|friction/i, t:"Net force", q:"A 10 kg box is pushed with 50 N. Friction is 20 N. What's its acceleration?", steps:[["Draw it: 50 N right, 20 N left","Every force gets an arrow before any math."],["Net force = 50 − 20 = 30 N","They point opposite ways, so subtract."],["a = F ÷ m = 30 ÷ 10","F in F = ma is the NET force."],["a = 3 m/s²","In the direction of the push."]], twin:"A 5 kg box is pushed with 30 N. Friction is 10 N. What's its acceleration?", a:"4 m/s². Net force is 20 N, and 20 ÷ 5 = 4."},
    {s:"physics", rx:/kinemat|motion|accelerat|velocity|projectile/i, t:"Motion", q:"A car starts from rest and speeds up at 3 m/s² for 4 s. How far does it go?", steps:[["v₀ = 0, a = 3, t = 4, want d","“From rest” means v₀ = 0. List what you have."],["d = v₀t + ½at²","Pick the equation with only what you have and what you want."],["d = 0 + ½(3)(4²)","Square the time first."],["d = 24 m","It ends at 12 m/s, so averages 6 m/s for 4 s. Checks out."]], twin:"A car going 20 m/s brakes at −5 m/s² until it stops. How far does it go?", a:"40 m. v² = v₀² + 2ad → 0 = 400 − 10d"},
    {s:"physics", rx:/energy|work|power|conserv/i, t:"Energy", q:"A ball is dropped from 5.0 m. How fast is it going when it lands? (no air resistance)", steps:[["Height energy turns into motion energy","Height and speed with no time given is a hint to use energy."],["mgh = ½mv²","Mass is on both sides, so it cancels."],["v = √(2gh) = √(2 × 9.8 × 5.0)","Solve for v first."],["v = 9.9 m/s","Heavy or light, same answer."]], twin:"A ball is dropped from 20. m. How fast is it going when it lands?", a:"20. m/s (19.8). √(2 × 9.8 × 20)"},
    {s:"bio", rx:/punnett|genetic|inherit|allele|cross/i, m:"calc", t:"Punnett square", q:"Two Aa parents have a child. What's the chance it shows the recessive trait?", steps:[["Each parent can give A or a","Aa means one of each."],["The square: AA, Aa, Aa, aa","4 equally likely boxes."],["Recessive only shows with aa","One A is enough to hide it."],["1 out of 4 = 25%","Each child is a new 25%, no matter what came before."]], twin:"One parent is Aa and the other is aa. What's the chance of the recessive trait?", a:"50%. The boxes are Aa, Aa, aa, aa."},
    {s:"history", rx:/thesis|essay|leq|dbq|extent|change/i, m:"essay", t:"Writing a thesis", q:"Prompt: How much did the French and Indian War change the relationship between Britain and its American colonies?", steps:[["“How much did it change” means I need before AND after","Find the job the prompt is giving you first."],["Before: mostly left alone. After: taxes and limits on land.","Jot the two sides down before you write a sentence."],["“It changed a lot, because Britain began taxing and controlling the colonies”","Take a side and say why. That's most of a thesis."],["“Although most colonists still felt British, the war changed the relationship a lot, because debt pushed Britain to tax the colonies and limit where they could settle.”","Adding “although” shows the other side, which makes it stronger. The two reasons are now your two paragraphs."]], twin:"Prompt: How much did new factories and canals change how Americans lived, 1800–1848?", a:"One good one: “Although most Americans still lived on farms, factories and canals changed daily life a lot in the North, because more people worked for wages and goods from far away got cheaper.” Check yours: does it take a side, give two reasons and mention the other side?"},
    {s:"history", rx:/document|sourc|primary|dbq|hipp/i, m:"essay", t:"Using a document", q:"Document: Thomas Paine's pamphlet Common Sense (January 1776) tells colonists to break away from Britain. How would you use it in an essay?", steps:[["What it says: independence is common sense","One short line in your own words. Don't copy the document."],["Who and when: a recent immigrant writing for regular people, months before the Declaration","Audience and timing are the easiest ones to talk about."],["Why that matters: he used plain words so everyone would be persuaded, not just lawyers","This is the part people skip, and it's where the points are."],["“This shows support for independence was growing beyond the leaders by early 1776.”","Tie it back to your claim every time."]], twin:"Document: a mill owner's letter from the 1830s saying factory work is good for young women. How would you use it?", a:"One good way: he says mill work is good for them, but he makes money from their work and wants more to come, so he's likely to leave out long hours and low pay. That supports a claim about factory owners defending the new system."},
    {s:"history", rx:null, m:"event", t:"A short answer", q:"Question: Explain ONE effect of the Stamp Act (1765).", steps:[["“It pushed the colonies to work together.”","Answer the question in the first sentence."],["“Nine colonies sent people to the Stamp Act Congress to protest.”","One specific fact. A name, a law or a number."],["“This mattered because the colonies had usually acted separately before.”","Say why the fact proves your answer. No “because”, no full credit."]], twin:"Question: Explain ONE cause of the Stamp Act.", a:"One good one: Britain needed money. The French and Indian War left it with a big debt and soldiers still in America to pay for, so Parliament taxed the colonies to help cover it."},
    {s:"english", rx:null, t:"An analysis paragraph", q:"Write about this line: “The fog comes on little cat feet.”", steps:[["Claim: Sandburg makes the fog feel gentle and secretive.","Say what the author does and the effect, not just “uses a metaphor”."],["Proof: he gives it “little cat feet”","Quote only the few words that matter."],["Explain: cats move without a sound, so the fog seems to sneak in","This should be your longest part."],["Tie it up: so nature feels quiet, but it does what it wants","Connect it to a bigger idea."]], twin:"Write 3 or 4 sentences about: “Hope is the thing with feathers.” (Emily Dickinson)", a:"One good way: Dickinson makes hope feel alive and light by comparing it to a bird. “Feathers” suggests something small that can still lift itself up. So hope seems delicate but hard to keep down."},
  ];

  const T_NAME = {learn:"Learn it", map:"Brain dump", recall:"Active recall", blurt:"Blurting", feynman:"Feynman", flash:"Flashcards", practice:"Practice questions", interleave:"Mixed practice", elab:"Ask why and how", selfexp:"Explain each step", dual:"Draw it", examples:"Real examples", cornell:"Quiz your notes", mistakes:"Fix your mistakes", test:"Practice test", worked:"Worked examples", outline:"Timed outlines", essay:"Timed essay", rubric:"Grade it", evidence:"Evidence bank", produce:"Say it"};
  // techniques that don't suit a type of topic, and what to do instead
  const POOR = {
    calc:[["blurt","feynman","outline","essay","rubric","evidence","produce"], "worked", "You learn this kind of topic by solving problems."],
    idea:[["outline","essay","rubric","produce","worked"], "feynman", "This topic is about understanding, so explaining it works better."],
    facts:[["feynman","worked","selfexp","outline","essay","rubric","interleave"], "flash", "This is mostly memorizing, so short card reviews work better."],
    event:[["selfexp","produce"], "elab", "History sticks when you chase causes and effects."],
    essay:[["flash","interleave","selfexp","produce","dual"], "outline", "Essays get better by planning and writing."],
    text:[["flash","interleave","worked","produce","selfexp"], "evidence", "For reading, collecting quotes and what they prove works better."],
    gram:[["feynman","essay","rubric","outline","evidence","map"], "produce", "Grammar sticks when you use it in sentences."],
  };
  const ALIAS = {teach:"feynman"};
  // the tiniest way in, for when starting is the hard part (Lock In's first step and "Just 5 min")
  const TINY = {
    any:{learn:"Read one page, then say it back in your own words", map:"List the topics you remember, nothing else", recall:"Close your notes and answer one question", blurt:"Close your notes and write 3 things you remember", feynman:"Explain one idea out loud in 2 sentences", flash:"Get through 5 cards", practice:"Do one question, even slowly",
      interleave:"Do 2 questions from 2 different topics", elab:"Pick one fact and ask why it's true", selfexp:"Say why for the first step of one answer", dual:"Draw 3 boxes and 2 arrows", examples:"Find one real example of one idea", cornell:"Turn one part of your notes into a question", mistakes:"Redo one thing you missed", test:"Do the first 3 questions, timed", worked:"Read the first step of one solved example",
      outline:"Write one messy claim", essay:"Write one messy claim", rubric:"Check one row of the rubric", evidence:"Write down one fact and what it proves", produce:"Say 2 sentences out loud", review:"Look over 3 old mistakes"},
    calc:{learn:"Copy one solved problem, line by line", recall:"Write one formula from memory", blurt:"Write one formula and what each letter means", practice:"Write what one problem gives you and what it wants", interleave:"Name the method for 3 problems. Don't solve them", mistakes:"Find the first wrong line in one old problem", dual:"Sketch one problem"},
    event:{learn:"Read one section and say what caused what", recall:"Name one event and one thing that caused it", blurt:"Write one cause and one effect", elab:"Pick one event and ask why it happened", dual:"Put 3 events on a timeline", practice:"Answer one short question in 2 sentences"},
    facts:{learn:"Pick 5 new ones and sort them into groups", recall:"Cover the answers and try 5", blurt:"Write the group names, then fill in what you can"},
    text:{evidence:"Find one short quote you like", learn:"Read one page and mark one line", blurt:"Write what happens in one scene"},
    gram:{learn:"Copy the endings once and say them out loud", practice:"Fill in 3 sentences"},
  };
  const LIKE = {text:"essay", gram:"calc"};                       // a type with no steps of its own borrows these

  function subject(o){
    if(SUBJ[o.subj]) return o.subj;
    for(const s of [o.cls, o.name]) if(s && s!=="Other") for(const k in SUBJ) if(SUBJ[k].rx && SUBJ[k].rx.test(s)) return k;
    return (FROM_KIND[String(o.kind||"").split("+")[0]] || FROM_KIND.general)[0];
  }
  function modeFor(sub, o){
    const S = SUBJ[sub], tech = ALIAS[o.tech] || o.tech; if(o.mode && o.mode in S.modes) return {mode:o.mode, sure:true};
    for(const s of [o.topic, o.name]) if(s) for(const m in S.modes) if(S.modes[m] && S.modes[m].test(s)) return {mode:m, sure:true};
    // the class is set to a type it usually isn't (Quantitative chem), or a mix: go with the one that suits this technique
    const kinds = String(o.kind||"").split("+"), ms = kinds.map(k=>KIND_MODE[k]).filter(m=>m && m in S.modes);
    if(ms.length && S.nat && kinds.some(k=>KIND_MODE[k] && !S.nat.includes(k))) return {mode:ms.find(m=>!(POOR[m] && POOR[m][0].includes(tech))) || ms[0], sure:false};
    const fk = FROM_KIND[String(o.kind||"").split("+")[0]] || [];
    if(fk[0]===sub && fk[1] in S.modes) return {mode:fk[1], sure:false};
    return {mode:S.def, sure:false};
  }
  function example(tech, sub, mode){
    const own = EX[sub+"."+mode]; if(own && own.tech[tech]) return {on:own.on, from:"", lines:own.tech[tech]};
    for(const k in EX) if(k.startsWith(sub+".") && EX[k].tech[tech]) return {on:EX[k].on, from:"", lines:EX[k].tech[tech]};      // same class, other type of topic
    for(const k in EX) if(k.endsWith("."+mode) && EX[k].tech[tech]) return {on:EX[k].on, from:SUBJ[k.split(".")[0]].t, lines:EX[k].tech[tech]};
    return null;
  }
  const tidyTopic = (t)=>{ t = String(t||"").replace(/\s+/g," ").trim(); return t.length > 70 ? t.slice(0, 68).replace(/\s\S*$/,"")+"…" : t; };
  function get(o){
    const tech = ALIAS[o.tech] || o.tech, H = HOW[tech]; if(!H) return null;
    const sub = subject(o), {mode, sure} = modeFor(sub, o), topic = tidyTopic(o.topic);
    const steps = (H[mode] || H[LIKE[mode]] || H.any).map(s=>s.replace(/\{t\}/g, topic || "your topic"));
    const p = POOR[mode], better = p && p[0].includes(tech) ? {tech:p[1], t:T_NAME[p[1]], why:p[2]} : null;
    return {tech, subj:sub, subjT:SUBJ[sub].t, mode, modeT:MODES[mode].t, sure, topic, steps, ex:example(tech, sub, mode), better,
      starters:START[sub+"."+mode] || START[mode], ask:ASK[mode], tiny:(TINY[mode]||{})[tech] || TINY.any[tech] || ""};
  }
  // solved problems for a class, the ones that match the topic first (hit = it really matches)
  function worked(o){
    const sub = subject(o), {mode} = modeFor(sub, o), txt = `${o.topic||""} ${o.name||""} ${o.cls||""}`;
    const all = WORKED.filter(w=>w.s===sub).map((w,i)=>({...w, i, hit:!!(w.rx && w.rx.test(txt)), m:w.m || ""}));
    return all.map(w=>({...w, sc:(w.hit ? 10 : 0) + (w.m && w.m===mode ? 3 : w.m ? -3 : 0)})).sort((a,b)=>b.sc-a.sc || a.i-b.i);
  }
  return {get, worked, SUBJ, MODES, HOW, EX, WORKED, STARTS:START};
})();
if(typeof module!=="undefined") module.exports = Apply;
