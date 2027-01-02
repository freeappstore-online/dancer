import { useEffect, useRef, useState, useSyncExternalStore } from 'react';
import { useToast } from '@freeappstore/sdk/ui';
import { TUNES } from '../engine/beat';
import { FORM, MAX_TURNS, nameOf, rearrange } from '../engine/dance';
import { DANCERS } from '../engine/draw';
import { PARTS, SPOTS, type Stage } from '../engine/stage';
import { LEN, MOVES } from '../engine/steps';
import { allClips, saveClip } from '../lib/store';
import { Button, Icon, Row } from './ui';

/** The room with the dancers, and under it (or beside it, on a phone held sideways) what you do with them. */
export function Studio({ stage }: { stage: Stage }) {
  useSyncExternalStore(stage.watch, stage.look);
  const canvas = useRef<HTMLCanvasElement>(null), line = useRef<HTMLCanvasElement>(null);
  const [panel, setPanel] = useState<'none' | 'move' | 'set'>('none');
  const d = stage.dance, part = PARTS[stage.part], touched = Object.keys(d.on).length > 0;
  useEffect(() => stage.attach(canvas.current!, line.current!), [stage]);

  const open = (p: typeof panel) => { if (stage.part >= 0) stage.pick(stage.part); setPanel(panel === p ? 'none' : p); if (stage.loop !== null) stage.setLoop(null); };
  const hint = stage.filming ? 'Filming one time through.' : part ? part.hint : touched ? 'Your changes play every time. Pick a part to change more.' : 'Pick a part, then drag on the dancers. The dance remembers it.';

  return (
    <div className="flex min-h-0 flex-1 flex-col short:flex-row">
      <h1 className="sr-only" tabIndex={-1} data-fas-page-heading="">{d.name}</h1>
      <section aria-label="Dance room" className="relative min-h-40 min-w-0 flex-1 overflow-hidden">
        <canvas ref={canvas} role="img" aria-label={`${d.crew} dancers performing ${d.name}`} className="absolute inset-0 size-full touch-none select-none" />
        <p aria-live="polite" className="pointer-events-none absolute inset-x-3 top-2 mx-auto w-fit max-w-md rounded-xl bg-paper px-3 py-1.5 text-center text-sm font-semibold text-ink">{hint}</p>
        {stage.holding && <p className="pointer-events-none absolute bottom-2 left-1/2 -translate-x-1/2 rounded-full bg-accent px-3 py-1 text-sm font-bold text-on-accent">Remembering</p>}
        {stage.filming > 0 && <Button tone="main" className="absolute bottom-3 left-1/2 -translate-x-1/2" onClick={() => stage.stopFilm()}>Stop filming</Button>}
      </section>
      <section aria-label="Controls" inert={stage.filming > 0} className="flex flex-col gap-2 border-t border-line bg-paper px-3 pt-1 pb-3 short:w-80 short:overflow-y-auto short:border-t-0 short:border-l">
        <Timeline stage={stage} line={line} />
        {panel === 'none' && <>
          <Row label="What to steer" className="short:flex-wrap short:overflow-visible">
            {PARTS.map((p, i) => <Button key={p.n} wide aria-pressed={stage.part === i} className="px-2" onClick={() => stage.pick(i)}>{p.n}</Button>)}
          </Row>
          {part && stage.part !== SPOTS ? (
            <Row label="Who to steer">
              {['Everyone', ...DANCERS.slice(0, d.crew).map((x) => x.n)].map((n, i) => <Button key={n} aria-pressed={stage.focus === i - 1} onClick={() => stage.who(i - 1)}>{n}</Button>)}
            </Row>
          ) : part ? (
            <Row label="Ready-made places">
              <Button onClick={() => { stage.settle(); const f = FORM[stage.dance.crew]!; stage.change({ ...stage.dance, spots: stage.dance.spots.map((s, i) => (i < stage.section ? s : f.map((p) => [...p] as [number, number]))) }); }}>Arrow</Button>
              <Button onClick={() => line_up(stage, 'line')}>Line</Button>
              <Button onClick={() => line_up(stage, 'circle')}>Circle</Button>
              <Button onClick={() => line_up(stage, 'slant')}>Diagonal</Button>
            </Row>
          ) : (
            <Row label="Change the dance">
              <Button wide onClick={() => open('move')}>Change moves</Button>
              <Button wide onClick={() => open('set')}><Icon name="set" />Music and dancers</Button>
            </Row>
          )}
          <Row label="Fix and practise">
            <Button wide disabled={!stage.past.length} onClick={() => stage.undo()}><Icon name="undo" />Undo</Button>
            <Button wide disabled={stage.part === SPOTS || !stage.mine().length} onClick={() => stage.clear()}>{part && stage.part !== SPOTS ? `Clear ${part.n.toLowerCase()}` : 'Clear all'}</Button>
            <Button wide aria-pressed={stage.loop !== null} onClick={() => stage.setLoop(stage.loop === null ? stage.section : null)}>Loop</Button>
            <Button wide aria-pressed={stage.slow} onClick={() => stage.setSlow(!stage.slow)}>Slow</Button>
          </Row>
        </>}
        {panel === 'move' && <MovePanel stage={stage} done={() => { setPanel('none'); stage.setLoop(null); }} />}
        {panel === 'set' && <SetPanel stage={stage} done={() => setPanel('none')} />}
        <div className="flex gap-1.5">
          <Button tone="main" wide className="min-h-12 text-base" onClick={() => { if (stage.part >= 0) stage.pick(stage.part); setPanel('none'); stage.restart(); }}><Icon name="start" />Play from the start</Button>
          <Button className="min-h-12 px-4" aria-label={stage.playing ? 'Pause' : 'Play'} onClick={() => stage.toggle()}><Icon name={stage.playing ? 'pause' : 'play'} /></Button>
        </div>
      </section>
    </div>
  );
}

function line_up(stage: Stage, how: 'line' | 'circle' | 'slant') {
  stage.settle();
  const n = stage.dance.crew, at = (d: number): [number, number] => {
    if (d >= n) return [0, 0];
    const i = d === 0 ? (n - 1) / 2 : d % 2 ? (n - 1) / 2 - Math.ceil(d / 2) : (n - 1) / 2 + d / 2; // the first in the middle, the others outwards
    const u = n > 1 ? i / (n - 1) - 0.5 : 0;
    if (how === 'line') return [u * Math.min(3.3, (n - 1) * 0.9), 0];
    if (how === 'slant') return [u * Math.min(3, (n - 1) * 0.8), u * 1.3 - 0.1];
    const a = (d / n) * Math.PI * 2;
    return [Math.sin(a) * 1.15, Math.cos(a) * 0.65 - 0.15];
  };
  const spots = [0, 1, 2, 3, 4].map((d) => at(n % 2 || d >= n ? d : d) as [number, number]);
  if (n % 2 === 0 && how !== 'circle') for (let d = 0; d < n; d++) { const u = d / (n - 1) - 0.5; spots[d] = how === 'line' ? [u * Math.min(3.3, (n - 1) * 0.9), 0] : [u * Math.min(3, (n - 1) * 0.8), u * 1.3 - 0.1]; }
  stage.change({ ...stage.dance, spots: stage.dance.spots.map((s, i) => (i < stage.section ? s : spots.map((p) => [...p] as [number, number]))) });
}

function Timeline({ stage, line }: { stage: Stage; line: React.RefObject<HTMLCanvasElement | null> }) {
  const at = (e: React.PointerEvent) => { const r = e.currentTarget.getBoundingClientRect(); stage.go(((e.clientX - r.left) / r.width) * stage.beats); };
  return (
    <canvas ref={line} role="slider" tabIndex={0} aria-label="Place in the dance" aria-valuemin={1} aria-valuemax={stage.dance.turns.length} aria-valuenow={stage.section + 1}
      aria-valuetext={`Part ${stage.section + 1} of ${stage.dance.turns.length}, ${nameOf(stage.dance.turns[stage.section]!.move, stage.clips)}`} className="h-9 w-full shrink-0 touch-none"
      onPointerDown={(e) => { e.currentTarget.setPointerCapture(e.pointerId); at(e); }} onPointerMove={(e) => { if (e.buttons) at(e); }}
      onKeyDown={(e) => { const k = e.key === 'ArrowRight' ? 1 : e.key === 'ArrowLeft' ? -1 : 0; if (k) { e.preventDefault(); stage.go(Math.max(0, Math.min(stage.dance.turns.length - 1, stage.section + k)) * LEN); } }} />
  );
}

/** Which moves the dance is made of. The one you pick comes round until you are happy with it. */
function MovePanel({ stage, done }: { stage: Stage; done: () => void }) {
  const d = stage.dance, n = d.turns.length, s = Math.min(stage.section, n - 1), now = d.turns[s]!, list = useRef<HTMLDivElement>(null), toast = useToast();
  const all = d.turns.map((_, i) => i);
  useEffect(() => { stage.setLoop(stage.section); return () => { if (stage.loop !== null) stage.setLoop(null); }; }, [stage]); // also when they leave by the menu
  useEffect(() => { list.current?.querySelector('[aria-pressed=true]')?.scrollIntoView({ block: 'nearest', inline: 'center' }); }, [s, now.move]);
  const arrange = (order: number[], at: number, flips?: number[]) => { stage.settle(); stage.loop = null; stage.change(rearrange(stage.dance, order, flips)); stage.setLoop(at); };
  /** What this part looks like now, fingers and all, becomes a move to use again and to share. */
  const save = () => {
    const from = `My ${nameOf(now.move, stage.clips).replace(/^My /, '')}`.slice(0, 36), used = stage.clips.map((c) => c.name);
    let name = from, i = 2;
    while (used.includes(name)) name = `${from} ${i++}`;
    if (!saveClip(stage.capture(s, name))) { toast.show('This device has no room left for another move.', { variant: 'error' }); return; }
    stage.setClips(allClips()); toast.show(`Saved as ${name}. It is under Moves.`, { variant: 'success' });
  };
  return <>
    <Row label="Parts of the dance">
      {d.turns.map((t, i) => <Button key={i} aria-pressed={i === s} onClick={() => stage.setLoop(i)}>{i + 1} {nameOf(t.move, stage.clips)}</Button>)}
      <Button aria-label="Add a part at the end" disabled={n >= MAX_TURNS} onClick={() => arrange([...all, -1], n)}><Icon name="plus" /></Button>
    </Row>
    <div ref={list} role="group" aria-label={`Move for part ${s + 1}`} className="grid max-h-44 grid-cols-3 gap-1.5 overflow-y-auto rounded-xl border border-line p-1.5 short:grid-cols-2">
      {[...stage.clips.map((c) => [c.id, c.name] as const), ...MOVES.map((m) => [m.name, m.name] as const)].map(([id, name]) => <Button key={id} aria-pressed={id === now.move} className="min-w-0 px-1" onClick={() => { stage.settle(); stage.change({ ...stage.dance, turns: stage.dance.turns.map((t, i) => (i === s ? { ...t, move: id } : t)) }); }}><span className="truncate">{name}</span></Button>)}
    </div>
    <Row label={`Part ${s + 1}`}>
      <Button wide aria-pressed={now.flip} onClick={() => arrange(all, s, [s])}>Mirror</Button>
      <Button wide disabled={n >= MAX_TURNS} onClick={() => arrange([...all.slice(0, s + 1), ...all.slice(s)], s + 1, [s + 1])}>Repeat</Button>
      <Button wide disabled={!s} onClick={() => { const o = [...all]; [o[s - 1], o[s]] = [o[s]!, o[s - 1]!]; arrange(o, s - 1); }}>Earlier</Button>
      <Button wide disabled={n < 2} onClick={() => arrange(all.filter((i) => i !== s), Math.max(0, s - 1))}>Remove</Button>
    </Row>
    <div className="flex gap-1.5">
      <Button wide onClick={save}>Save as my move</Button>
      <Button tone="main" wide onClick={done}>Done</Button>
    </div>
  </>;
}

function SetPanel({ stage, done }: { stage: Stage; done: () => void }) {
  const d = stage.dance, toast = useToast();
  const set = (p: Partial<typeof d>) => { stage.settle(); stage.change({ ...stage.dance, ...p }); };
  return <>
    <Row label="Music">
      {TUNES.map((t, i) => <Button key={t.name} wide aria-pressed={d.beat === i} onClick={() => { set({ beat: i, bpm: t.bpm }); if (!stage.sound) stage.setSound(true); }}>{t.name}</Button>)}
    </Row>
    <div className="flex min-h-11 items-center gap-3 px-1">
      <label htmlFor="speed" className="text-sm font-bold">Speed</label>
      <input id="speed" type="range" min={70} max={140} value={d.bpm} onChange={(e) => set({ bpm: +e.target.value })} className="min-w-0 flex-1 accent-accent" />
      <output htmlFor="speed" className="w-8 text-right text-sm font-bold tabular-nums">{d.bpm}</output>
    </div>
    <Row label="How many dancers">
      {[1, 2, 3, 4, 5].map((n) => <Button key={n} wide aria-label={`${n} ${n === 1 ? 'dancer' : 'dancers'}`} aria-pressed={d.crew === n} onClick={() => set({ crew: n, spots: d.spots.map(() => FORM[n]!.map((p) => [...p] as [number, number])) })}>{n}</Button>)}
    </Row>
    <form className="flex gap-1.5" onSubmit={(e) => { e.preventDefault(); done(); }}>
      <input aria-label="Name of the dance" maxLength={40} defaultValue={d.name} className="min-h-11 min-w-0 flex-1 rounded-xl border border-line-strong bg-panel px-3 text-base font-semibold text-ink"
        onBlur={(e) => { const name = e.target.value.trim(); if (name && name !== stage.dance.name) { stage.settle(); stage.dance = { ...stage.dance, name, updated: Date.now() }; stage.onSave(stage.dance); stage.tell(); toast.show(`Called ${name}`); } }} />
      <Button type="submit" tone="main">Done</Button>
    </form>
  </>;
}
