import { useMemo } from 'react';
import { useStudyData } from '../context/StudyDataContext';
import { useTheme } from '../context/ThemeContext';
import { displaySubjects, useChartColors } from '../utils/subjectColors';

// Display-only colour for a subject, or for anything that points at one (session, habit, to-do).
// Follows the "Desk colours" switch. Never save what this returns.
export function useSubjectPaint() {
  const { subjects, sessions } = useStudyData();
  const { theme } = useTheme();
  const mode = useChartColors();
  return useMemo(() => {
    const byId = new Map();
    for (const s of displaySubjects(subjects, mode, theme, sessions)) {
      if (s.id !== undefined) byId.set(String(s.id), s.color);
      if (s.firestoreId !== undefined) byId.set(String(s.firestoreId), s.color);
    }
    return target => {
      if (!target) return undefined;
      // Things that point at a subject carry subjectId; only subjects themselves are matched by their own id.
      const id = 'subjectId' in target ? target.subjectId : (target.firestoreId ?? target.id);
      return (id !== undefined && id !== null && byId.get(String(id))) || target.color || target.subjectColor;
    };
  }, [subjects, sessions, mode, theme]);
}
