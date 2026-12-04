// Picks a desk-object mark for a subject from its name. Display only: nothing is saved,
// and a name with no match keeps its coloured letter.
const MARKS = [
  ['briefcase', /\b(job|jobs|career|intern|internship|interview|application|applications|resume|work)\b/],
  ['database', /\b(database|databases|db|sql|cs\s?564)\b/],
  ['lock', /\b(security|cyber|cybersecurity|crypto|cryptography|privacy)\b/],
  ['router', /\b(network|networks|networking|internet)\b/],
  ['server', /\b(cloud|devops|distributed|backend|servers?)\b/],
  ['terminal', /\b(os|operating systems?|linux|unix|shell|systems)\b/],
  ['chip', /\b(hardware|circuits?|embedded|ece|architecture|electronics)\b|^ece\d/],
  ['bug', /\b(debug|debugging|testing|qa)\b/],
  ['code-keycap', /\b(cs|code|coding|programming|react|oop|software|web|dsa|algo|algorithms?|leetcode|js|python|java)\b|^cs\d/],
  ['robot', /\b(ai|ml|machine learning|deep learning|robotics|nlp)\b/],
  ['calculator', /\b(math|calc|calculus|algebra|accounting)\b|^math\d/],
  ['ruler-chart', /\b(stat|stats|statistics|econ|economics|data|analytics|finance)\b|^(stat|econ)\d/],
  ['microscope', /\b(bio|biology|anatomy|genetics|micro|microbiology)\b|^bio\d/],
  ['molecule', /\b(chem|chemistry|organic)\b|^chem\d/],
  ['flask', /\b(lab|physics|phys|science)\b|^phys\d/],
  ['scales', /\b(law|legal|ethics|polisci|politics|government)\b/],
  ['column', /\b(hist|history|classics|ancient)\b|^hist\d/],
  ['book', /\b(read|reading|lit|literature|english|phil|philosophy)\b|^(phil|engl?)\d/],
  ['globe', /\b(geo|geography|world|language|spanish|french|german|travel|international)\b/],
  ['palette', /\b(art|arts|draw|drawing|painting|sketch)\b/],
  ['pencil', /\b(write|writing|essay|essays)\b/],
  ['gears', /\b(engineering|mechanical|mech|robots?)\b/],
  ['compass', /\b(design|geometry|cad)\b/],
  ['headphones', /\b(music|listening|audio|podcast)\b/],
  ['mic', /\b(speech|speaking|comm|communication|presentation)\b/],
  ['flashcards', /\b(vocab|vocabulary|flashcards?|memorize|exam|exams|review|mcat|gre|lsat|sat)\b/],
  ['clipboard', /\b(homework|assignments?|tasks?|todo)\b/],
  ['stopwatch', /\b(focus|pomodoro|deep work)\b/],
  ['calendar', /\b(plan|planning|schedule|admin|errands)\b/],
  ['magnifier', /\b(research|reading list)\b/],
  ['bulb', /\b(idea|ideas|thesis|project|projects)\b/],
];

export function subjectMark(name) {
  const text = String(name || '').toLowerCase().replace(/^old:\s*/, '').replace(/[|/_-]+/g, ' ');
  return MARKS.find(([, pattern]) => pattern.test(text))?.[0] ?? null;
}
