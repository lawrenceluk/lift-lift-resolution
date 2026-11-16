import React, { useEffect, useId, useState } from 'react';
import { ChevronDown } from 'lucide-react';
import { Card } from '@/components/ui/card';

/**
 * Session notes, collapsed by default (progressive disclosure: the first screen
 * of a workout is what to do now; the reference rules sit one tap away).
 *
 * Notes are plain text with a light, optional structure (see POINT-ONE.md
 * § Session notes format):
 *   - the first line is the teaser shown while collapsed;
 *   - blank lines separate sections;
 *   - a line that is only `**Label**` is a section heading;
 *   - lines starting with `- ` are bullets;
 *   - `**bold**` inline is bold.
 * Legacy one-paragraph notes still render: the teaser is their first sentence.
 * Everything renders as React text nodes — no HTML injection.
 */

const storageKey = (sessionId: string) => `llr_notes_open:${sessionId}`;

function readOpen(sessionId: string): boolean {
  try {
    return localStorage.getItem(storageKey(sessionId)) === '1';
  } catch {
    return false;
  }
}

function writeOpen(sessionId: string, open: boolean) {
  try {
    if (open) localStorage.setItem(storageKey(sessionId), '1');
    else localStorage.removeItem(storageKey(sessionId));
  } catch {
    /* storage unavailable — state just won't persist */
  }
}

/** Inline `**bold**` → <strong>; everything else is text. */
function renderInline(text: string): React.ReactNode[] {
  const out: React.ReactNode[] = [];
  const re = /\*\*(.+?)\*\*/g;
  let last = 0;
  let m: RegExpExecArray | null;
  let k = 0;
  while ((m = re.exec(text))) {
    if (m.index > last) out.push(text.slice(last, m.index));
    out.push(
      <strong key={k++} className="font-semibold text-gray-900">
        {m[1]}
      </strong>
    );
    last = m.index + m[0].length;
  }
  if (last < text.length) out.push(text.slice(last));
  return out;
}

const stripMarks = (s: string) => s.replace(/\*\*(.+?)\*\*/g, '$1').replace(/^- /, '').trim();

/** The single line shown while collapsed. */
export function notesTeaser(notes: string): string {
  const first = notes.split('\n').map((l) => l.trim()).find((l) => l.length > 0) ?? '';
  const plain = stripMarks(first);
  // Legacy single-paragraph notes: show the first sentence only.
  if (!notes.includes('\n')) {
    const m = plain.match(/^.+?[.!?](?=\s|$)/);
    if (m) return m[0];
  }
  return plain;
}

type Block =
  | { kind: 'heading'; text: string }
  | { kind: 'para'; text: string }
  | { kind: 'list'; items: string[] };

export function parseNotes(notes: string): Block[][] {
  const sections: Block[][] = [];
  for (const chunk of notes.replace(/\r\n/g, '\n').split(/\n\s*\n/)) {
    const blocks: Block[] = [];
    for (const raw of chunk.split('\n')) {
      const line = raw.trim();
      if (!line) continue;
      const heading = line.match(/^\*\*(.+)\*\*:?$/);
      if (heading && !heading[1].includes('**')) {
        blocks.push({ kind: 'heading', text: heading[1] });
      } else if (/^[-•] /.test(line)) {
        const item = line.slice(2).trim();
        const prev = blocks[blocks.length - 1];
        if (prev && prev.kind === 'list') prev.items.push(item);
        else blocks.push({ kind: 'list', items: [item] });
      } else {
        blocks.push({ kind: 'para', text: line });
      }
    }
    if (blocks.length) sections.push(blocks);
  }
  return sections;
}

export function SessionNotes({ sessionId, notes }: { sessionId: string; notes: string }) {
  const [open, setOpen] = useState(() => readOpen(sessionId));
  const bodyId = useId();

  useEffect(() => {
    setOpen(readOpen(sessionId));
  }, [sessionId]);

  const toggle = () => {
    setOpen((o) => {
      writeOpen(sessionId, !o);
      return !o;
    });
  };

  const teaser = notesTeaser(notes);

  return (
    <Card className="bg-gray-50 border-blue-200 overflow-hidden" data-testid="session-notes">
      <button
        type="button"
        onClick={toggle}
        aria-expanded={open}
        aria-controls={bodyId}
        className="w-full text-left p-4 flex items-start gap-3"
      >
        <div className="flex-1 min-w-0">
          <h3 className="font-semibold text-blue-900">Session notes</h3>
          {!open && <p className="text-sm text-blue-800 mt-1 line-clamp-2">{teaser}</p>}
        </div>
        <span className="flex items-center gap-1 text-xs text-blue-700 shrink-0 mt-0.5">
          {open ? 'Hide' : 'Show'}
          <ChevronDown
            className={`w-4 h-4 transition-transform ${open ? 'rotate-180' : ''}`}
            aria-hidden="true"
          />
        </span>
      </button>
      {open && (
        <div id={bodyId} className="px-4 pb-4 -mt-1 space-y-3 text-sm text-blue-900">
          {parseNotes(notes).map((blocks, si) => (
            <div key={si} className="space-y-1">
              {blocks.map((b, bi) =>
                b.kind === 'heading' ? (
                  <h4
                    key={bi}
                    className="text-xs font-semibold uppercase tracking-wide text-blue-700 pt-1"
                  >
                    {b.text}
                  </h4>
                ) : b.kind === 'list' ? (
                  <ul key={bi} className="space-y-1 pl-4 list-disc marker:text-blue-400">
                    {b.items.map((it, ii) => (
                      <li key={ii} className="leading-snug">
                        {renderInline(it)}
                      </li>
                    ))}
                  </ul>
                ) : (
                  <p key={bi} className="leading-snug">
                    {renderInline(b.text)}
                  </p>
                )
              )}
            </div>
          ))}
        </div>
      )}
    </Card>
  );
}
