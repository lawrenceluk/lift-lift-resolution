/**
 * Refuses to replace a filed session with an older copy of it.
 *
 * Several clients (phone app, website) can hold the same session, and each file
 * is overwritten in place, so a stale copy delivered late would silently erase
 * newer sets. Same-day amends (D9) still overwrite: they are always newer.
 */
export class StaleSessionError extends Error {
  constructor(readonly path: string) {
    super("Point One already has a newer copy of this session; it was left unchanged.");
    this.name = "StaleSessionError";
  }
}

interface VersionFields {
  updatedAt?: unknown;
  departedAt?: unknown;
  sealed?: unknown;
  exercises?: unknown;
}

const time = (value: unknown): number => {
  const t = typeof value === "string" ? Date.parse(value) : NaN;
  return Number.isNaN(t) ? 0 : t;
};

/** When he last did something to this record, in ms; 0 if it carries no usable time. */
function lastActivity(session: VersionFields): number {
  const explicit = time(session.updatedAt);
  if (explicit) return explicit;
  // An auto-seal is stamped whenever a device next opens, so it says nothing
  // about how fresh that device's sets are. Only his own departure counts.
  const departed = session.sealed === "auto" ? 0 : time(session.departedAt);
  const exercises = Array.isArray(session.exercises) ? session.exercises : [];
  const sets = exercises.flatMap((ex) => (Array.isArray(ex?.sets) ? ex.sets : []));
  return sets.reduce((latest: number, set) => Math.max(latest, time(set?.loggedAt)), departed);
}

/** `filed` is the raw text already in the log. Unreadable files are replaced, as before. */
export function isStale(incoming: unknown, filed: string): boolean {
  let current: VersionFields;
  try {
    current = JSON.parse(filed);
  } catch {
    return false;
  }
  if (typeof current !== "object" || current === null) return false;
  const [was, now] = [lastActivity(current), lastActivity(incoming as VersionFields)];
  if (!was) return false;
  // A tie is the same delivery retried, unless Point One has since corrected the file.
  return now < was || (now === was && current.sealed === "chat");
}
