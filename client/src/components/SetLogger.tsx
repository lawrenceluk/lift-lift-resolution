import React, { useState, useEffect } from 'react';
import { SetResult, Exercise, SetMeasure, LoadUnit } from '@/types/workout';
import { Card } from '@/components/ui/card';
import { Input } from '@/components/ui/input';
import { CheckCircle2, X, Check, CircleSlash2 } from 'lucide-react';
import { Button } from '@/components/ui/button';
import { RestTimer } from './RestTimer';
import { motion } from 'framer-motion';
import { measureOf, unitOf, setAmount, convertWeight, weightLabel } from '@/utils/setFormat';

interface SetLoggerProps {
  exercise: Exercise;
  /** The most recent compatible performance of this movement (placeholder source). */
  lastSet?: SetResult | null;
  /** View-only journal mode — render logged sets, no inputs. */
  readOnly?: boolean;
  onAddSet: (set: SetResult) => void;
  onFormatChange?: (updates: Partial<Exercise>) => void;
  onUpdateSet: (setNumber: number, updates: Partial<SetResult>) => void;
  onDeleteSet: (setNumber: number) => void;
}

export const SetLogger: React.FC<SetLoggerProps> = ({
  exercise,
  lastSet,
  readOnly = false,
  onAddSet,
  onFormatChange,
  onUpdateSet,
  onDeleteSet,
}) => {
  const measure = exercise.measure ?? 'reps';
  const unit = exercise.unit ?? 'lb';
  const [newSetData, setNewSetData] = useState<{
    reps: string;
    weight: string;
    rir: string;
  }>({
    reps: '',
    weight: '',
    rir: '',
  });

  const [placeholderData, setPlaceholderData] = useState<{
    reps: string;
    weight: string;
    rir: string;
  }>({
    reps: '',
    weight: '',
    rir: '',
  });

  const [isCompleted, setIsCompleted] = useState(false);

  // The store clones sets when updating format defaults. Only a content change
  // should hydrate inputs; a reference change would erase an in-progress draft.
  const setsKey = JSON.stringify(exercise.sets);

  // Pre-fill from this session's most recent set; otherwise show last time's
  // numbers (from the performed records) as placeholders only.
  useEffect(() => {
    const last = [...exercise.sets].reverse().find(s => s.completed && measureOf(s) === measure);
    if (last) {

      const isBodyweight =
        exercise.targetLoad.toLowerCase().includes('bodyweight') ||
        exercise.targetLoad.toLowerCase() === 'bw';
      const setHasWeight = last.weight && last.weight > 0;

      if (!(isBodyweight && setHasWeight)) {
        const filled = {
          reps: String(setAmount(last) || ''),
          weight: last.weight ? String(convertWeight(last.weight, unitOf(last), unit)) : '',
          rir: last.rir !== undefined ? last.rir.toString() : '',
        };
        setNewSetData(filled);
        setPlaceholderData(filled);
        return;
      }
    }

    setNewSetData({ reps: '', weight: '', rir: '' });
    if (lastSet && measureOf(lastSet) === measure) {
      setPlaceholderData({
        reps: String(setAmount(lastSet) || ''),
        weight: lastSet.weight ? String(convertWeight(lastSet.weight, unitOf(lastSet), unit)) : '',
        rir: lastSet.rir !== undefined ? lastSet.rir.toString() : '',
      });
      return;
    }

    setPlaceholderData({ reps: '', weight: '', rir: '' });
  }, [setsKey, exercise.id, exercise.name, exercise.targetLoad]);

  // Validation: a logged set needs a real positive count or duration. Input wins,
  // placeholder backs it up; zero/empty/garbage doesn't make a set.
  const effectiveReps =
    newSetData.reps.trim() !== '' ? newSetData.reps.trim() : placeholderData.reps.trim();
  const parsedReps = Number(effectiveReps);
  const repsValid = Number.isInteger(parsedReps) && parsedReps > 0;
  const weightTrim = newSetData.weight.trim() !== '' ? newSetData.weight.trim() : placeholderData.weight.trim();
  const parsedWeight = weightTrim !== '' ? Number(weightTrim) : undefined;
  const weightValid = parsedWeight === undefined || (Number.isFinite(parsedWeight) && parsedWeight >= 0);
  const canFinishSet = repsValid && weightValid && !isCompleted;

  // The most recent set actually logged this session — the rest-timer origin.
  const lastFinishedSet = [...exercise.sets]
    .reverse()
    .find((s) => s.completed && s.loggedAt);

  const handleAddSet = () => {
    if (!canFinishSet) return;
    const setNumber = exercise.sets.length + 1;

    const rirTrim = newSetData.rir.trim() !== '' ? newSetData.rir.trim() : placeholderData.rir.trim();
    const parsedRir = rirTrim !== '' ? parseInt(rirTrim, 10) : undefined;

    const newSet: SetResult = {
      setNumber,
      reps: measure === 'reps' ? parsedReps : 0,
      ...(measure === 'seconds' ? { seconds: parsedReps } : {}),
      measure,
      unit,
      weight: parsedWeight && parsedWeight > 0 ? parsedWeight : undefined,
      weightUnit: unit === 'lb' ? 'lbs' : 'kg',
      rir: Number.isFinite(parsedRir as number) ? parsedRir : undefined,
      completed: true,
      loggedAt: new Date().toISOString(),
    };

    // Trigger animation
    setIsCompleted(true);

    // Add the set after animation completes
    setTimeout(() => {
      onAddSet(newSet);
    }, 500);

    // Reset animation state
    setTimeout(() => {
      setIsCompleted(false);
    }, 750);
  };

  const handleSkipSet = () => {
    const setNumber = exercise.sets.length + 1;

    const newSet: SetResult = {
      setNumber,
      reps: 0,
      measure,
      unit,
      weightUnit: unit === 'lb' ? 'lbs' : 'kg',
      completed: false,
      skipped: true,
    };

    onAddSet(newSet);
  };

  const changeMeasure = (next: SetMeasure) => {
    if (next === measure) return;
    // A count is not a duration. Never reinterpret a typed or historical count.
    setNewSetData(d => ({ ...d, reps: '' }));
    setPlaceholderData(d => ({ ...d, reps: '' }));
    onFormatChange?.({ measure: next });
  };
  const changeUnit = (next: LoadUnit) => {
    if (next === unit) return;
    const converted = (value: string) => value.trim() && Number.isFinite(Number(value))
      ? String(convertWeight(Number(value), unit, next)) : value;
    setNewSetData(d => ({ ...d, weight: converted(d.weight) }));
    setPlaceholderData(d => ({ ...d, weight: converted(d.weight) }));
    onFormatChange?.({ unit: next });
  };

  const targetReps = exercise.measure === 'seconds'
    ? /s(?:ec(?:ond)?s?)?\b/i.test(exercise.reps) ? exercise.reps : `${exercise.reps} seconds`
    : exercise.reps.includes('-')
    ? exercise.reps
    : `${exercise.reps} reps`;

  return (
    <div className="space-y-3">
      <div className="flex items-center justify-between mb-2">
        <div>
          <p className="text-sm text-gray-500">
            Target: {targetReps} @ {exercise.targetLoad}
          </p>
          <p className="text-sm text-gray-500">Rest: {exercise.restSeconds}s</p>
          {exercise.warmupSets > 0 && (
            <p className="text-sm text-gray-500">
              Warmup: {exercise.warmupSets} {exercise.warmupSets === 1 ? 'set' : 'sets'}
            </p>
          )}
        </div>
      </div>

      {exercise.sets.map((set) => (
        <Card key={set.setNumber} className={set.skipped ? "p-3 bg-gray-50 border-gray-300" : "p-3 bg-green-50 border-green-200"}>
          <div className="flex items-center justify-between mb-2">
            <div className="flex items-center gap-2">
              {set.completed ?
                <CheckCircle2 className={"w-5 h-5 text-green-600"} /> :
                <CircleSlash2 className={"w-5 h-5 text-gray-400"} />}
              <span className="text-sm font-semibold">Set {set.setNumber}</span>
            </div>
            {!readOnly && (
              <Button
                variant="ghost"
                size="icon"
                onClick={() => onDeleteSet(set.setNumber)}
                className="h-7 w-7"
              >
                <X className="w-4 h-4" />
              </Button>
            )}
          </div>
          {!set.skipped ? (
            <>
              <div className="grid grid-cols-3 gap-2 text-sm">
                <div>
                  <span className="text-xs text-gray-600">{measureOf(set) === 'seconds' ? 'Seconds:' : 'Reps:'}</span>
                  <p className="font-semibold">{setAmount(set) || '-'}</p>
                </div>
                <div>
                  <span className="text-xs text-gray-600">Weight:</span>
                  <p className="font-semibold">
                    {set.weight ? `${set.weight} ${weightLabel(set)}` : 'BW'}
                  </p>
                </div>
                <div>
                  <span className="text-xs text-gray-600">RIR:</span>
                  <p className="font-semibold">{set.rir ?? '-'}</p>
                </div>
              </div>
            </>
          ) : (
            <p className="text-xs text-gray-500 mt-2">This set was skipped.</p>
          )}
        </Card>
      ))}

      {!readOnly && exercise.sets.length < exercise.workingSets && (
        <Card className="p-4 border-2 border-dashed border-gray-300 bg-gray-50">
          <div className="flex items-center justify-between mb-3">
            <div className="flex items-center gap-3">
              <p className="text-sm font-semibold">
                Set {exercise.sets.length + 1} of {exercise.workingSets}
              </p>
              {lastFinishedSet?.loggedAt && (
                <RestTimer
                  since={lastFinishedSet.loggedAt}
                  targetSeconds={exercise.restSeconds}
                />
              )}
            </div>
            <button
              disabled={isCompleted}
              onClick={handleSkipSet}
              className="text-xs text-gray-500 hover:text-gray-700 underline"
            >
              Skip
            </button>
          </div>
          <div className="flex items-center justify-between gap-2 mb-3">
            <div role="group" aria-label="Set type" className="inline-flex rounded-lg bg-gray-200 p-1">
              {(['reps', 'seconds'] as const).map(value => <button key={value} type="button" disabled={isCompleted} aria-pressed={measure === value} onClick={() => changeMeasure(value)} className={`min-h-11 px-3 rounded-md text-sm ${measure === value ? 'bg-white shadow-sm font-semibold' : 'text-gray-600'}`}>{value === 'reps' ? 'Reps' : 'Seconds'}</button>)}
            </div>
            <div role="group" aria-label="Weight unit" className="inline-flex rounded-lg bg-gray-200 p-1">
              {(['lb', 'kg'] as const).map(value => <button key={value} type="button" disabled={isCompleted} aria-pressed={unit === value} onClick={() => changeUnit(value)} className={`min-h-11 min-w-11 rounded-md text-sm ${unit === value ? 'bg-white shadow-sm font-semibold' : 'text-gray-600'}`}>{value}</button>)}
            </div>
          </div>
          <div className="grid grid-cols-3 gap-2 mb-3">
            <div>
              <label className="text-xs text-gray-600 block mb-1">{measure === 'seconds' ? 'Seconds' : 'Reps'}</label>
              <Input
                type="number"
                inputMode="numeric"
                min={1}
                aria-label={measure === 'seconds' ? 'Seconds' : 'Reps'}
                value={newSetData.reps}
                onChange={(e) =>
                  setNewSetData({ ...newSetData, reps: e.target.value })
                }
                onClick={(e) => e.currentTarget.select()}
                placeholder={placeholderData.reps || (() => {
                  // Extract numeric portion from strings like "10-15 per leg" or "90 seconds"
                  const match = exercise.reps.match(/^[\d\s-]+/);
                  return match ? match[0].trim() : '';
                })()}
                className="h-12 text-base"
              />
            </div>
            <div>
              <label className="text-xs text-gray-600 block mb-1">Weight</label>
              <Input
                type="number"
                inputMode="decimal"
                min={0}
                aria-label="Weight"
                step="any"
                value={newSetData.weight}
                onChange={(e) =>
                  setNewSetData({ ...newSetData, weight: e.target.value })
                }
                onClick={(e) => e.currentTarget.select()}
                placeholder={placeholderData.weight || unit}
                className="h-12 text-base"
              />
            </div>
            <div>
              <label className="text-xs text-gray-600 block mb-1">RIR</label>
              <Input
                type="number"
                inputMode="numeric"
                min={0}
                aria-label="RIR"
                value={newSetData.rir}
                onChange={(e) =>
                  setNewSetData({ ...newSetData, rir: e.target.value })
                }
                onClick={(e) => e.currentTarget.select()}
                placeholder={placeholderData.rir || (() => {
                  // Extract RIR from targetLoad (e.g., "2-3 RIR" -> "2-3")
                  const match = exercise.targetLoad.match(/(\d+(?:-\d+)?)\s*RIR/i);
                  return match ? match[1] : '0-10';
                })()}
                className="h-12 text-base"
              />
            </div>
          </div>
          {!canFinishSet && !isCompleted && (
            <p className="text-xs text-gray-500 mb-2">
              {repsValid ? 'Check the weight — it doesn’t parse.' : `Enter ${measure} to log this set.`}
            </p>
          )}
          <motion.button
            onClick={handleAddSet}
            disabled={!canFinishSet}
            className={`w-full h-12 rounded-xl px-6 py-4 flex items-center justify-between relative overflow-hidden ${
              canFinishSet ? 'bg-gray-900 text-white' : 'bg-gray-300 text-gray-500 cursor-not-allowed'
            }`}
            whileHover={canFinishSet ? { scale: 1.02 } : undefined}
            whileTap={canFinishSet ? { scale: 0.98 } : undefined}
          >
            {/* Progress fill */}
            <motion.div
              className="absolute inset-0 bg-gradient-to-r from-emerald-500 to-emerald-600"
              initial={{ x: "-100%" }}
              animate={isCompleted ? { x: 0 } : { x: "-100%" }}
              transition={{ duration: 0.25, ease: "easeOut" }}
            />

            {/* Sparkle effect */}
            <motion.div
              className="absolute inset-0 opacity-50"
              style={{
                background: "linear-gradient(90deg, transparent, rgba(255,255,255,0.3), transparent)",
              }}
              initial={{ x: "-100%" }}
              animate={isCompleted ? { x: "100%" } : { x: "-100%" }}
              transition={{ duration: 0.25, ease: "easeOut" }}
            />

            <motion.span
              className="relative z-10"
              animate={{
                scale: isCompleted ? [1, 1.05, 1] : 1,
              }}
              transition={{ duration: 0.15, delay: 0.1 }}
            >
              {isCompleted ? "Nice work!" : "Finish Set"}
            </motion.span>

            <motion.div
              className="relative z-10"
              animate={
                isCompleted
                  ? {
                      rotate: [0, -10, 10, -10, 0],
                      scale: [1, 1.2, 1],
                    }
                  : {}
              }
              transition={{ duration: 0.2, delay: 0.075 }}
            >
              <Check className="w-5 h-5" />
            </motion.div>
          </motion.button>
        </Card>
      )}
    </div>
  );
};
