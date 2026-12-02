// Optional private corpus stays outside this public repository:
// LLR_HISTORY_FILE=/path/to/program.json npm run test:compat
import { readFileSync, mkdtempSync, rmSync, writeFileSync } from 'node:fs';
import { execFileSync } from 'node:child_process';
import { createHash } from 'node:crypto';
import path from 'node:path';
import assert from 'node:assert/strict';
import { build } from 'esbuild';
import React from 'react';
import { renderToStaticMarkup } from 'react-dom/server';
import { SetLogger } from '../client/src/components/SetLogger';
import { prototypeProgram } from '../client/src/lib/prototype';
import { convertWeight, measureOf, unitOf, totalVolume } from '../client/src/utils/setFormat';
import { lastPerformance } from '../client/src/utils/exerciseHistory';

const baseline = '66390269f05c54cb67e34562f4104d89321d8986';
const scratch = mkdtempSync(path.join(process.cwd(), 'node_modules/.compat-'));
try {
  const oldSource = execFileSync('git', ['show', `${baseline}:client/src/components/SetLogger.tsx`], { encoding: 'utf8' });
  await build({ stdin: { contents: oldSource, resolveDir: path.resolve('client/src/components'), loader: 'tsx' }, bundle: true, platform: 'node', format: 'esm', packages: 'external', jsx: 'automatic', outfile: `${scratch}/baseline.mjs`, tsconfig: 'tsconfig.json' });
  const Old = (await import(`${scratch}/baseline.mjs`)).SetLogger;
  const source = process.env.LLR_HISTORY_FILE;
  const program = source ? JSON.parse(readFileSync(source, 'utf8')) : prototypeProgram;
  const before = JSON.stringify(program);
  const roundTrip = JSON.parse(before);
  const noop = () => {};
  const snapshots: string[] = [];
  let exercises = 0, sets = 0;
  for (const session of roundTrip.history) for (const exercise of session.exercises) {
    const props = { exercise, readOnly: true, onAddSet: noop, onUpdateSet: noop, onDeleteSet: noop };
    const old = renderToStaticMarkup(React.createElement(Old, props));
    const current = renderToStaticMarkup(<SetLogger {...props} />);
    assert.equal(current, old, `Historical markup changed: ${session.id}/${exercise.id}`);
    snapshots.push(current); exercises++; sets += exercise.sets.length;
    const completed = exercise.sets.filter((s: any) => s.completed);
    const volume = completed.reduce((n: number, s: any) => n + (s.weight ? s.reps * s.weight : 0), 0);
    const expected = volume ? `${volume.toLocaleString()} ${completed.find((s: any) => s.weight)?.weightUnit || 'kg'}` : completed.some((s: any) => !s.weight) ? 'BW only' : '-';
    assert.equal(totalVolume(exercise.sets), expected, 'Historical volume changed');
  }
  assert.equal(JSON.stringify(roundTrip), before, 'Round trip mutated logs');
  const sampleExercise = { ...prototypeProgram.queue[0].exercises[0], unit: undefined };
  const inputMarkup = (defaultUnit?: 'lb' | 'kg', unit?: 'lb' | 'kg') => renderToStaticMarkup(<SetLogger exercise={{ ...sampleExercise, unit }} defaultUnit={defaultUnit} onAddSet={noop} onUpdateSet={noop} onDeleteSet={noop} />);
  // React inserts comment boundaries between text chunks; compare the visible text.
  const text = (html: string) => html.replace(/<[^>]*>/g, '');
  assert.match(text(inputMarkup('kg')), /Weight \(kg\)/);
  assert.match(text(inputMarkup('kg', 'lb')), /Weight \(lb\)/);
  assert.match(text(inputMarkup()), /Weight \(lb\)/);
  assert.equal(measureOf({ reps: 30 } as any), 'reps');
  assert.equal(unitOf({ weightUnit: 'kg' } as any), 'kg');
  assert.equal(convertWeight(100, 'lb', 'kg'), 45.36);
  const timed = { setNumber: 1, reps: 0, seconds: 30, measure: 'seconds', weight: 20, unit: 'kg', completed: true } as const;
  assert.equal(totalVolume([timed]), '—');
  assert.equal(totalVolume([{ ...timed, measure: 'reps', reps: 10 }, { ...timed, measure: 'reps', reps: 10, unit: 'lb' }]), 'Mixed units');
  const history = [{ exercise: { targetLoad: '2 RIR' }, sets: [timed] }] as any;
  assert.equal(lastPerformance(history, '2 RIR', 'reps'), null);
  assert.deepEqual(lastPerformance(history, '2 RIR', 'seconds'), timed);
  console.log(JSON.stringify({ baseline, corpus: source ? 'external historical program (not published)' : 'synthetic legacy sample', sessions: program.history.length, exercises, sets, exactMarkupSHA256: createHash('sha256').update(snapshots.join('\n')).digest('hex'), result: 'PASS' }, null, 2));
} finally { rmSync(scratch, { recursive: true, force: true }); }
