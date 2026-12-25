import type { ExerciseSession } from '../types/simulation';

const INDEX_KEY = 'kriz_egzersizi_index_v1';
const ITEM_PREFIX = 'kriz_egzersizi_session_';

export function generateExerciseId(date = new Date()): string {
  const pad = (n: number) => String(n).padStart(2, '0');
  const yyyy = date.getFullYear();
  const mm = pad(date.getMonth() + 1);
  const dd = pad(date.getDate());
  const hh = pad(date.getHours());
  const min = pad(date.getMinutes());
  return `KE-${yyyy}${mm}${dd}_${hh}${min}`;
}

export function saveExerciseSession(session: ExerciseSession): void {
  const updated: ExerciseSession = {
    ...session,
    updatedAt: new Date().toISOString(),
  };
  localStorage.setItem(`${ITEM_PREFIX}${updated.exerciseId}`, JSON.stringify(updated));

  const ids = loadExerciseIdIndex();
  const nextIds = [updated.exerciseId, ...ids.filter((id) => id !== updated.exerciseId)];
  localStorage.setItem(INDEX_KEY, JSON.stringify(nextIds));
}

export function loadExerciseIdIndex(): string[] {
  try {
    const raw = localStorage.getItem(INDEX_KEY);
    if (!raw) return [];
    const parsed = JSON.parse(raw);
    return Array.isArray(parsed) ? parsed.filter((x): x is string => typeof x === 'string') : [];
  } catch {
    return [];
  }
}

export function loadExerciseSession(exerciseId: string): ExerciseSession | null {
  try {
    const raw = localStorage.getItem(`${ITEM_PREFIX}${exerciseId}`);
    if (!raw) return null;
    return JSON.parse(raw) as ExerciseSession;
  } catch {
    return null;
  }
}

export function loadAllExerciseSessions(): ExerciseSession[] {
  const ids = loadExerciseIdIndex();
  const sessions: ExerciseSession[] = [];
  for (const id of ids) {
    const item = loadExerciseSession(id);
    if (item) sessions.push(item);
  }
  return sessions.sort((a, b) => (b.updatedAt || '').localeCompare(a.updatedAt || ''));
}

export function deleteExerciseSession(exerciseId: string): void {
  localStorage.removeItem(`${ITEM_PREFIX}${exerciseId}`);
  const ids = loadExerciseIdIndex().filter((id) => id !== exerciseId);
  localStorage.setItem(INDEX_KEY, JSON.stringify(ids));
}
