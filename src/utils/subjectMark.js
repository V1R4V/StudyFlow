// Picks a desk-object mark for a subject from its name. Display only: nothing is saved,
// and a name with no match keeps its coloured letter.
const MARKS = [
  ['briefcase', /\b(job|jobs|career|intern|internship|interview|application|applications|resume|work)\b/],
  ['database', /\b(database|databases|db|sql|cs\s?564)\b/],
  ['code-keycap', /\b(cs|code|coding|programming|react|oop|software|web|dsa|algo|algorithms?|leetcode|js|python|java)\b|^cs\d/],
  ['ruler-chart', /\b(stat|stats|statistics|math|calc|calculus|econ|economics|data|analytics|finance)\b|^(stat|math|econ)\d/],
  ['flask', /\b(chem|chemistry|bio|biology|lab|physics|phys|science)\b|^(chem|bio|phys)\d/],
  ['book', /\b(read|reading|lit|literature|english|hist|history|phil|philosophy|law)\b|^(phil|hist|engl?)\d/],
  ['globe', /\b(geo|geography|world|language|spanish|french|german|travel|international)\b/],
  ['pencil', /\b(write|writing|essay|art|draw|drawing|sketch)\b/],
  ['compass', /\b(design|geometry|architecture|engineering|cad)\b/],
  ['mic', /\b(speech|speaking|comm|communication|podcast|music|presentation)\b/],
  ['calendar', /\b(plan|planning|schedule|admin|errands)\b/],
  ['bulb', /\b(idea|ideas|research|thesis|project|projects)\b/],
];

export function subjectMark(name) {
  const text = String(name || '').toLowerCase().replace(/^old:\s*/, '').replace(/[|/_-]+/g, ' ');
  return MARKS.find(([, pattern]) => pattern.test(text))?.[0] ?? null;
}
