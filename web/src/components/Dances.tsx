import { useState } from 'react';
import { ConfirmDialog, PageHeader, useToast } from '@freeappstore/sdk/ui';
import { type Dance, STARTERS, copyDance, nameOf, newDance } from '../engine/dance';
import type { Stage } from '../engine/stage';
import { packUp } from '../lib/library';
import { handOver } from '../lib/share';
import { allDances, dropDance, saveDance } from '../lib/store';
import { Button } from './ui';

/** Everything you made, and four dances to begin with. */
export function Dances({ stage, onOpen }: { stage: Stage; onOpen: () => void }) {
  const [list, setList] = useState(allDances), [drop, setDrop] = useState<Dance | null>(null), toast = useToast();
  const put = (d: Dance, fresh = false) => {
    if (fresh && !saveDance(d)) { toast.show('This device has no room left for another dance.', { variant: 'error' }); return; }
    stage.change(d, true); stage.playing = true; saveDance(d); onOpen();
  };
  const share = async (d: Dance) => { try { if ((await handOver(packUp(d.name, [], [d], stage.clips))) === 'saved') toast.show('Saved. Whoever gets the file can open it under Moves.', { variant: 'success' }); } catch { toast.show("That file couldn't be saved here.", { variant: 'error' }); } };
  const free = (name: string) => { const used = new Set(list.map((d) => d.name)); let n = name, i = 2; while (used.has(n)) n = `${name} ${i++}`; return n; };
  return (
    <div className="mx-auto w-full max-w-2xl px-4 pt-4 pb-10">
      <PageHeader title="My dances" />
      {list.length > 0 && (
        <ul className="mt-4 flex flex-col gap-2">
          {list.map((d) => (
            <li key={d.id} className="flex flex-wrap items-center gap-2 rounded-2xl border border-line bg-panel p-3">
              <div className="min-w-0 flex-1 basis-40">
                <h2 className="truncate font-bold text-ink">{d.name}</h2>
                <p className="truncate text-sm text-muted">{d.turns.map((t) => nameOf(t.move, stage.clips)).join(', ')}</p>
              </div>
              <div className="flex flex-wrap gap-1.5">
                <Button tone="main" aria-label={`Open ${d.name}`} onClick={() => put(d)}>Open</Button>
                <Button aria-label={`Copy ${d.name}`} onClick={() => { if (saveDance(copyDance(d, free(d.name)))) setList(allDances()); else toast.show('This device has no room left for another dance.', { variant: 'error' }); }}>Copy</Button>
                <Button aria-label={`Share ${d.name}`} onClick={() => void share(d)}>Share</Button>
                <Button aria-label={`Delete ${d.name}`} onClick={() => setDrop(d)}>Delete</Button>
              </div>
            </li>
          ))}
        </ul>
      )}
      <h2 className="mt-8 text-lg font-bold text-ink">Start a new one</h2>
      <p className="text-sm text-muted">They already dance. You make it yours.</p>
      <ul className="mt-3 grid gap-2 sm:grid-cols-2">
        {STARTERS.map((s) => (
          <li key={s.name}>
            <button type="button" onClick={() => put(newDance(s, free(s.name)), true)} className="flex min-h-16 w-full flex-col justify-center rounded-2xl border border-line-strong bg-panel px-4 py-2 text-left">
              <span className="font-bold text-ink">{s.name}</span><span className="text-sm text-muted">{s.moves.filter((m, i) => s.moves.indexOf(m) === i).join(', ')}</span>
            </button>
          </li>
        ))}
      </ul>
      <p className="mt-8 text-sm text-muted">Dances are kept on this device only. Clearing this site&apos;s data removes them.</p>
      <ConfirmDialog open={!!drop} title={`Delete ${drop?.name ?? ''}?`} message="This can't be undone." confirmLabel="Delete" variant="danger" onCancel={() => setDrop(null)}
        onConfirm={() => {
          if (!drop) return;
          dropDance(drop.id);
          const rest = allDances();
          if (stage.dance.id === drop.id) stage.change(rest[0] ?? newDance(STARTERS[0]!), true);
          setList(rest); setDrop(null);
        }} />
    </div>
  );
}
