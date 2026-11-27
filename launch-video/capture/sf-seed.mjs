// Synthetic StudyFlow data — not anyone's real study log.
export function buildSeed(todayStr) {
  const subjects = [
    { id: 101, name: 'Data Structures', color: '#4f46e5', weeklyGoal: 8 },
    { id: 102, name: 'System Design', color: '#0284c7', weeklyGoal: 5 },
    { id: 103, name: 'Linear Algebra', color: '#d97706', weeklyGoal: 4 },
    { id: 104, name: 'Interview Prep', color: '#047857', weeklyGoal: 4 },
    { id: 105, name: 'Side Project', color: '#7c3aed', weeklyGoal: 3 },
  ].map(s => ({ ...s, dailyGoal: 0, totalTimeSpent: 0 }));
  let seed = 7;
  const rnd = () => (seed = (seed * 16807) % 2147483647) / 2147483647;
  const today = new Date(todayStr + 'T12:00:00');
  const ds = d => d.toISOString().slice(0, 10);
  const sessions = []; let id = 1;
  const notes = ['Graphs — BFS/DFS drills', 'Read DDIA ch. 5', 'Eigenvectors problem set', 'Mock interview, 2 mediums', 'Auth flow + tests', 'Heaps & priority queues', 'Caching patterns', 'Dynamic programming review', ''];
  for (let back = 70; back >= 0; back--) {
    const d = new Date(today); d.setDate(d.getDate() - back);
    const ramp = 0.55 + 0.45 * (1 - back / 70);
    if (rnd() < 0.12 && back > 9) continue; // a few rest days, but a live streak
    const n = 1 + Math.floor(rnd() * 3 * ramp + 0.6);
    let hour = 8 + Math.floor(rnd() * 3);
    for (let i = 0; i < n; i++) {
      const s = subjects[Math.floor(rnd() * subjects.length)];
      const mins = [25, 45, 50, 60, 75, 90][Math.floor(rnd() * 6)];
      const st = new Date(d); st.setHours(hour, Math.floor(rnd() * 4) * 15, 0, 0);
      if (back === 0 && hour > 14) break;
      const en = new Date(st.getTime() + mins * 60000);
      sessions.push({ id: 1e12 + id++, subjectId: s.id, subjectName: s.name, subjectColor: s.color,
        duration: mins, durationSeconds: mins * 60, focusRating: 3 + Math.floor(rnd() * 3),
        notes: notes[Math.floor(rnd() * notes.length)], distractions: Math.floor(rnd() * 3),
        startedAt: st.getTime(), endedAt: en.getTime(), date: ds(st) });
      hour += Math.ceil(mins / 60) + 1 + Math.floor(rnd() * 3);
    }
  }
  sessions.reverse();
  // plan this week (Sun..Sat)
  const plan = []; const dow = today.getDay();
  for (let k = 0; k < 7; k++) {
    const d = new Date(today); d.setDate(d.getDate() - dow + k);
    subjects.forEach((s, j) => {
      const h = [[1.5,1,0.5,1,0.5],[1,1,0.5,0.5,0],[1.5,0.5,1,0.5,0.5],[1,1,0.5,1,0.5],[1.5,0.5,0.5,0.5,1],[2,1,1,0,0.5],[0,1,0,1,0.5]][k][j];
      if (h > 0) plan.push({ id: 2e12 + k * 10 + j, subjectId: String(s.id), scope: 'once', day: null, date: ds(d), hours: h });
    });
  }
  return { subjects, sessions, plan };
}
