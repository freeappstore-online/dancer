import { useRef, useState, useSyncExternalStore } from 'react';
import { ConfirmDialog, PageHeader, useToast } from '@freeappstore/sdk/ui';
import { base } from '../engine/body';
import { type Clip, MAX_TURNS, nameOf, rearrange, soloOf } from '../engine/dance';
import type { Stage } from '../engine/stage';
import { LEN, MOVES } from '../engine/steps';
import { toBvh } from '../lib/bvh';
import { fileOf, packUp, unpackAll } from '../lib/library';
import { handOver } from '../lib/share';
import { allClips, allDances, dropClip, saveClip, saveDance } from '../lib/store';
import { FromVideo } from './FromVideo';
import { Preview } from './Preview';
import { Button, Icon } from './ui';

const FULL = 'This device has no room left for another move.';
/** The library: the moves you made, filmed or were given, and the ones that come with the app. */
export function Moves({ stage, onDance }: { stage: Stage; onDance: () => void }) {
  useSyncExternalStore(stage.watch, stage.look);
  const toast = useToast(), own = stage.clips, files = useRef<HTMLInputElement>(null);
  const [pick, setPick] = useState(() => own[own.length - 1]?.id ?? MOVES[0]!.name), [video, setVideo] = useState<File | null>(null), [drop, setDrop] = useState<Clip | null>(null), [naming, setNaming] = useState(false);
  const clip = own.find((c) => c.id === pick), move = clip || MOVES.some((m) => m.name === pick) ? pick : MOVES[0]!.name, name = nameOf(move, own), film = useRef<HTMLInputElement>(null);
  const used = drop ? allDances().filter((d) => d.turns.some((t) => t.move === drop.id)).length : 0;
  const send = async (f: File) => { try { if ((await handOver(f)) === 'saved') toast.show(`Saved ${f.name}`, { variant: 'success' }); } catch { toast.show("That file couldn't be saved here.", { variant: 'error' }); } };
  /** Keeps moves on this device, all of them or none. */
  const keep = (list: Clip[]) => {
    if (list.every(saveClip)) { stage.setClips(allClips()); return true; }
    list.forEach((c) => dropClip(c.id)); toast.show(FULL, { variant: 'error' });
    return false;
  };
  const bring = async (list: FileList | null) => {
    let moves = 0, dances = 0, had = 0;
    for (const f of list ?? []) {
      const got = f.size > 40e6 ? null : unpackAll(await f.text(), f.name, stage.dance.bpm, { moves: allClips(), dances: allDances() });
      if (!got) { toast.show(`${f.name} has no moves that Dancer can read.`, { variant: 'error' }); continue; }
      if (!got.moves.length && !got.dances.length) { had++; continue; }
      if (!keep(got.moves)) return;
      moves += got.moves.length;
      for (const d of got.dances) if (saveDance(d, false)) dances++;
      if (got.moves[0]) { setPick(got.moves[0].id); setNaming(false); }
    }
    const said = [moves && `${moves} ${moves === 1 ? 'move' : 'moves'}`, dances && `${dances} ${dances === 1 ? 'dance' : 'dances'}`].filter(Boolean).join(' and ');
    if (said) toast.show(`Added ${said}`, { variant: 'success' }); else if (had) toast.show('You already have everything in that file.');
  };
  const sample = async () => {
    const ext = document.createElement('video').canPlayType('video/mp4; codecs="avc1.42E01E"') ? 'mp4' : 'webm';
    try {
      const r = await fetch(`/sample-dance.${ext}`);
      if (!r.ok) throw new Error(String(r.status));
      setVideo(new File([await r.blob()], `Sample dance.${ext}`, { type: `video/${ext}` }));
    } catch { toast.show("The sample couldn't be loaded. Check your connection.", { variant: 'error' }); }
  };
  const addTo = () => {
    const n = stage.dance.turns.length, d = rearrange(stage.dance, [...stage.dance.turns.map((_, i) => i), -1]);
    stage.change({ ...d, turns: d.turns.map((t, i) => (i === n ? { move, flip: false } : t)) });
    toast.show(`${name} is now part ${n + 1} of ${stage.dance.name}`, { variant: 'success' });
  };
  if (video) return <FromVideo key={video.name + video.lastModified} file={video} stage={stage} keep={keep} onDance={onDance} onClose={(id) => { if (id) setPick(id); setVideo(null); }} />;
  return (
    <div className="mx-auto w-full max-w-2xl px-4 pt-4 pb-10">
      <PageHeader title="Moves" />
      <section aria-label={name} className="mt-3">
        <Preview moves={[move]} clips={own} bpm={stage.dance.bpm} label={`A dancer doing ${name}`} className="h-60" />
        {naming && clip ? (
          <form className="mt-2 flex gap-1.5" onSubmit={(e) => { e.preventDefault(); const n = String(new FormData(e.currentTarget).get('name')).trim(); if (n && !keep([{ ...clip, name: n }])) return; setNaming(false); }}>
            <input name="name" aria-label="Name of the move" autoFocus maxLength={40} defaultValue={clip.name} className="min-h-11 min-w-0 flex-1 rounded-xl border border-line-strong bg-panel px-3 text-base font-semibold text-ink" />
            <Button type="submit" tone="main">Save name</Button>
          </form>
        ) : <h2 className="mt-2 truncate text-lg font-bold text-ink">{name}</h2>}
        <div className="mt-2 flex flex-wrap gap-1.5">
          <Button tone="main" disabled={stage.dance.turns.length >= MAX_TURNS} onClick={addTo}>Add to my dance</Button>
          {clip && <Button onClick={() => void send(packUp(clip.name, [clip], []))}>Share</Button>}
          <Button onClick={() => { const d = soloOf([move], stage.dance.bpm); void send(fileOf(name, '.bvh', toBvh((t) => base(d, Math.min((t * d.bpm) / 60, LEN - 0.001), own), (LEN * 60) / d.bpm), 'text/plain')); }}>3D file (BVH)</Button>
          {clip && !naming && <Button onClick={() => setNaming(true)}>Rename</Button>}
          {clip && <Button onClick={() => setDrop(clip)}>Delete</Button>}
        </div>
      </section>
      <h2 className="mt-8 text-lg font-bold text-ink">Your moves</h2>
      {own.length > 0 ? <Grid moves={own.map((c) => [c.id, c.name])} on={move} pick={(m) => { setPick(m); setNaming(false); }} />
        : <p className="text-sm text-muted">None yet. Read one from a video, open a file, or tap Change moves while you make a dance, then Save as my move.</p>}
      <div className="mt-3 flex flex-wrap gap-1.5">
        <Button tone="main" wide onClick={() => film.current?.click()}><Icon name="film" />From a video</Button>
        <Button wide onClick={() => files.current?.click()}><Icon name="plus" />Open a file</Button>
        <Button wide onClick={() => void sample()}>Try a sample video</Button>
        {own.length > 1 && <Button wide onClick={() => void send(packUp('My moves', own, []))}>Share all</Button>}
      </div>
      <p className="mt-2 text-sm text-muted">Opens files that were shared from Dancer, and BVH motion files. Moves are kept on this device only.</p>
      <input ref={film} type="file" accept="video/*" hidden aria-label="A dance video" onChange={(e) => { setVideo(e.target.files?.[0] ?? null); e.target.value = ''; }} />
      <input ref={files} type="file" accept=".json,.bvh,application/json" multiple hidden aria-label="Files with moves" onChange={(e) => { const t = e.target; void bring(t.files).finally(() => { t.value = ''; }); }} />
      <h2 className="mt-8 text-lg font-bold text-ink">Ready-made moves</h2>
      <Grid moves={MOVES.map((m) => [m.name, m.name])} on={move} pick={(m) => { setPick(m); setNaming(false); }} />
      <ConfirmDialog open={!!drop} title={`Delete ${drop?.name ?? ''}?`} confirmLabel="Delete" variant="danger" onCancel={() => setDrop(null)}
        message={used ? `${used} of your dances ${used === 1 ? 'uses' : 'use'} it and will show ${MOVES[0]!.name} there instead. This can't be undone.` : "This can't be undone."}
        onConfirm={() => { if (!drop) return; dropClip(drop.id); stage.setClips(allClips()); setDrop(null); }} />
    </div>
  );
}
function Grid({ moves, on, pick }: { moves: [string, string][]; on: string; pick: (m: string) => void }) {
  const show = (m: string) => { pick(m); scrollTo({ top: 0, behavior: matchMedia('(prefers-reduced-motion: reduce)').matches ? 'auto' : 'smooth' }); };
  return <div className="mt-2 grid grid-cols-2 gap-1.5 sm:grid-cols-4">{moves.map(([id, n]) => <Button key={id} aria-pressed={id === on} className="min-w-0 px-2" onClick={() => show(id)}><span className="truncate">{n}</span></Button>)}</div>;
}
