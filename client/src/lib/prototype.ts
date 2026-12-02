import type { ProgramEnvelope } from '@/types/workout';

export const isPrototype = import.meta.env?.VITE_PROTOTYPE === 'true';
// Deliberately synthetic. No personal history or access credentials in this build.
export const prototypeProgram: ProgramEnvelope = {
  schema: 2, generation: 2, defaults: { unit: 'kg' }, generatedAt: '2026-12-02T12:00:00Z', basedOn: [],
  changelog: 'Prototype · sample workouts only', block: { focus: 'Prototype' },
  queue: [{
    id: 'prototype-workout', theme: 'full', name: 'Try a timed set',
    notes: 'Sample data. Seconds and kg come from the plan. Exercise options hold the rare override. Nothing is sent to Point One.',
    exercises: [
      { id: 'prototype-hold', name: 'Suitcase Hold', warmupSets: 0, workingSets: 3, measure: 'seconds', reps: '30s/side', targetLoad: 'comfortable hold', restSeconds: 60, sets: [] },
      { id: 'prototype-squat', name: 'Goblet Squat', unit: 'lb', warmupSets: 0, workingSets: 3, reps: '10-12', targetLoad: '2 RIR', restSeconds: 60, sets: [] },
    ],
  }],
  history: [{
    id: 'prototype-old', theme: 'full', name: 'Earlier workout (sample)', performedDate: '2026-11-25', sealed: 'departure',
    exercises: [{ id: 'prototype-old-squat', name: 'Goblet Squat', warmupSets: 0, workingSets: 2, reps: '10-12', targetLoad: '2 RIR', restSeconds: 60,
      sets: [
        { setNumber: 1, reps: 12, weight: 40, weightUnit: 'lbs', rir: 2, completed: true },
        { setNumber: 2, reps: 10, weight: 40, weightUnit: 'lbs', rir: 2, completed: true },
      ],
    }],
  }],
};
