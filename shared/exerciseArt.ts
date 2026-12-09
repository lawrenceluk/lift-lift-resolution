/**
 * Exercise art: one set of illustrated frames per unique movement, matched to
 * a prescribed exercise by its name. The registry (`exercise-art.json`) is
 * written by `exercise-art/compose.py`; frames live in
 * `client/public/exercise-art/<key>/<n>.png`. See POINT-ONE.md § Exercise art.
 */
import registry from "./exercise-art.json";

export interface ExerciseArtFrame {
  src: string;
  caption: string;
}

export interface ExerciseArt {
  key: string;
  label: string;
  frames: ExerciseArtFrame[];
}

interface RegistryEntry {
  key: string;
  label: string;
  aliases: string[];
  frames: { file: string; caption: string }[];
}

/**
 * Normalize an exercise name to its match form: lowercase, parentheticals
 * dropped ("Lateral Raise (cable or DB)" → "lateral raise"), apostrophes and
 * degree signs removed, every other run of non-alphanumerics → one space.
 */
export function normalizeExerciseName(name: string): string {
  return name
    .toLowerCase()
    .replace(/\([^)]*\)/g, " ")
    .replace(/['’°]/g, "")
    .replace(/[^a-z0-9]+/g, " ")
    .trim();
}

const entries = (registry as { basePath: string; exercises: RegistryEntry[] }).exercises;
const basePath = (registry as { basePath: string }).basePath;

const byName = new Map<string, RegistryEntry>();
for (const e of entries) {
  for (const n of [e.key, e.label, ...e.aliases]) {
    const norm = normalizeExerciseName(n.replace(/-/g, " "));
    if (norm && !byName.has(norm)) byName.set(norm, e);
  }
}

/** The canonical key for an exercise name, or undefined if it has no art. */
export function exerciseArtKey(name: string): string | undefined {
  return byName.get(normalizeExerciseName(name))?.key;
}

/** Frames for an exercise name, or undefined (render no image). */
export function findExerciseArt(name: string): ExerciseArt | undefined {
  const e = byName.get(normalizeExerciseName(name));
  if (!e || e.frames.length === 0) return undefined;
  return {
    key: e.key,
    label: e.label,
    frames: e.frames.map((f) => ({ src: `${basePath}/${e.key}/${f.file}`, caption: f.caption })),
  };
}
