/**
 * List exercise names in a program.json that have no art yet.
 *
 * usage: npx tsx exercise-art/missing.ts <path/to/program.json>
 * Prints one unmatched name per line (queue first, then history) and exits 1
 * if any queue exercise is unmatched, 0 otherwise. Matching is the app's own
 * (shared/exerciseArt.ts), so "no output" means every queued card has frames.
 */
import { readFileSync } from "fs";
import { exerciseArtKey } from "../shared/exerciseArt";

const file = process.argv[2];
if (!file) {
  console.error("usage: npx tsx exercise-art/missing.ts <program.json>");
  process.exit(2);
}
const program = JSON.parse(readFileSync(file, "utf8"));
const names = (sessions: { exercises?: { name: string }[] }[] = []) =>
  Array.from(new Set(sessions.flatMap((s) => (s.exercises ?? []).map((e) => e.name))));
const queueMissing = names(program.queue).filter((n) => !exerciseArtKey(n));
const historyMissing = names(program.history).filter((n) => !exerciseArtKey(n) && !queueMissing.includes(n));
for (const n of queueMissing) console.log(`queue\t${n}`);
for (const n of historyMissing) console.log(`history\t${n}`);
process.exit(queueMissing.length ? 1 : 0);
