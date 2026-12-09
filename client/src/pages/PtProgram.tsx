import React, { useEffect, useState } from 'react';
import { ArrowLeft } from 'lucide-react';
import { useLocation } from 'wouter';
import { Button } from '@/components/ui/button';
import { Card, CardContent } from '@/components/ui/card';
import { fetchPtProgram } from '@/lib/api';

/**
 * The PT page: renders `point-one/workout/pt-home-program.md` from the Point
 * One repo (via GET /api/pt), so warm-up lines can link here with `[label](/pt)`.
 *
 * A deliberately small markdown subset, all as React text nodes (no HTML):
 * `#`/`##` headings, paragraphs, `- ` bullets (indented bullets nest one
 * level), inline `**bold**`, and pipe tables — each table row renders as a
 * stacked card (header cell → label) so it reads on a phone. YAML front
 * matter is dropped.
 */

type Block =
  | { kind: 'h1' | 'h2' | 'para'; text: string }
  | { kind: 'list'; items: { text: string; sub: string[] }[] }
  | { kind: 'table'; head: string[]; rows: string[][] };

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

const cells = (line: string) =>
  line.trim().replace(/^\|/, '').replace(/\|$/, '').split('|').map((c) => c.trim());

export function parsePtMarkdown(md: string): Block[] {
  const body = md.replace(/\r\n/g, '\n').replace(/^---\n[\s\S]*?\n---\n/, '');
  const blocks: Block[] = [];
  const lines = body.split('\n');
  for (let i = 0; i < lines.length; i++) {
    const raw = lines[i];
    const line = raw.trim();
    if (!line) continue;
    if (line.startsWith('|')) {
      const rows: string[][] = [];
      while (i < lines.length && lines[i].trim().startsWith('|')) {
        const r = cells(lines[i]);
        if (!r.every((c) => /^:?-{2,}:?$/.test(c))) rows.push(r);
        i++;
      }
      i--;
      const [head = [], ...rest] = rows;
      blocks.push({ kind: 'table', head, rows: rest });
    } else if (line.startsWith('## ')) {
      blocks.push({ kind: 'h2', text: line.slice(3) });
    } else if (line.startsWith('# ')) {
      blocks.push({ kind: 'h1', text: line.slice(2) });
    } else if (/^[-*] /.test(line)) {
      const indented = /^\s{2,}/.test(raw);
      const text = line.slice(2).trim();
      const prev = blocks[blocks.length - 1];
      if (prev && prev.kind === 'list') {
        if (indented && prev.items.length) prev.items[prev.items.length - 1].sub.push(text);
        else prev.items.push({ text, sub: [] });
      } else {
        blocks.push({ kind: 'list', items: [{ text, sub: [] }] });
      }
    } else {
      blocks.push({ kind: 'para', text: line });
    }
  }
  return blocks;
}

export const PtProgram = (): JSX.Element => {
  const [, setLocation] = useLocation();
  const [markdown, setMarkdown] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    let cancelled = false;
    fetchPtProgram()
      .then((r) => !cancelled && setMarkdown(r.markdown))
      .catch((e: Error) => !cancelled && setError(e.message));
    return () => {
      cancelled = true;
    };
  }, []);

  // Back returns to the session he tapped in from; a cold open goes home.
  const goBack = () => {
    if (window.history.length > 1) window.history.back();
    else setLocation('/');
  };

  return (
    <div className="bg-white w-full min-h-screen flex flex-col items-center">
      <header className="flex w-full max-w-2xl items-center gap-3 pt-4 pb-2 px-4 border-b-[0.55px] border-solid border-[#0000001a] sticky top-0 bg-white z-10">
        <Button variant="ghost" size="icon" className="h-9 w-9" onClick={goBack} aria-label="Back">
          <ArrowLeft className="w-5 h-5" />
        </Button>
        <span className="text-xl font-semibold text-gray-900">PT</span>
      </header>

      <main className="flex flex-col w-full max-w-2xl pt-4 px-4 pb-12 gap-3" data-testid="pt-page">
        {error && <p className="text-sm text-red-700">Couldn't load the PT sheet: {error}</p>}
        {!error && markdown === null && <p className="text-sm text-gray-500">Loading…</p>}
        {markdown !== null &&
          parsePtMarkdown(markdown).map((b, i) => {
            switch (b.kind) {
              case 'h1':
                return (
                  <h1 key={i} className="text-lg font-semibold text-gray-900">
                    {renderInline(b.text)}
                  </h1>
                );
              case 'h2':
                return (
                  <h2 key={i} className="font-semibold text-gray-900 pt-3">
                    {renderInline(b.text)}
                  </h2>
                );
              case 'para':
                return (
                  <p key={i} className="text-sm text-gray-700 leading-snug">
                    {renderInline(b.text)}
                  </p>
                );
              case 'list':
                return (
                  <ul key={i} className="space-y-1 pl-4 list-disc marker:text-gray-400 text-sm text-gray-700">
                    {b.items.map((it, ii) => (
                      <li key={ii} className="leading-snug">
                        {renderInline(it.text)}
                        {it.sub.length > 0 && (
                          <ul className="mt-1 space-y-1 pl-4 list-[circle]">
                            {it.sub.map((s, si) => (
                              <li key={si}>{renderInline(s)}</li>
                            ))}
                          </ul>
                        )}
                      </li>
                    ))}
                  </ul>
                );
              case 'table':
                return (
                  <div key={i} className="flex flex-col gap-3">
                    {b.rows.map((row, ri) => {
                      // First two columns (# and name) form the card title.
                      const title = row.slice(0, 2).filter(Boolean).join('. ');
                      return (
                        <Card key={ri} className="border-gray-200">
                          <CardContent className="pt-4 pb-4 space-y-2">
                            <h3 className="font-semibold text-gray-900">{renderInline(title)}</h3>
                            {row.slice(2).map((cell, ci) => (
                              <div key={ci} className="text-sm text-gray-700 leading-snug">
                                <span className="text-xs font-semibold uppercase tracking-wide text-gray-500">
                                  {b.head[ci + 2] ?? ''}
                                </span>
                                <p>{renderInline(cell)}</p>
                              </div>
                            ))}
                          </CardContent>
                        </Card>
                      );
                    })}
                  </div>
                );
            }
          })}
      </main>
    </div>
  );
};
