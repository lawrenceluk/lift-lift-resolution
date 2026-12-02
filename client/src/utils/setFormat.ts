import type { SetResult, LoadUnit } from '@/types/workout';

// Read-time defaults only: never migrate or rewrite historical records.
export const measureOf = (set: SetResult) => set.measure ?? 'reps';
export const unitOf = (set: SetResult): LoadUnit => set.unit ?? (set.weightUnit === 'kg' ? 'kg' : 'lb');
export const setAmount = (set: SetResult) => measureOf(set) === 'seconds' ? set.seconds : set.reps;
// Preserve historical spelling as well as historical numbers.
export const weightLabel = (set: SetResult) => set.unit ?? set.weightUnit ?? 'lbs';
export const convertWeight = (weight: number, from: LoadUnit, to: LoadUnit) =>
  from === to ? weight : Math.round((from === 'lb' ? weight * 0.45359237 : weight / 0.45359237) * 100) / 100;

/** Duration and mixed units must never be counted as rep-volume. */
export function totalVolume(sets: SetResult[]): string {
  const completed = sets.filter(s => s.completed);
  if (completed.some(s => measureOf(s) !== 'reps')) return '—';
  const units = new Set(completed.filter(s => s.weight).map(unitOf));
  if (units.size > 1) return 'Mixed units';
  const total = completed.reduce((n, s) => n + s.reps * (s.weight || 0), 0);
  if (!total) return completed.some(s => !s.weight) ? 'BW only' : '-';
  return `${total.toLocaleString()} ${weightLabel(completed.find(s => s.weight)!)}`;
}
