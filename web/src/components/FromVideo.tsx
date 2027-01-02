import { useEffect, useMemo, useRef, useState } from 'react';
import { PageHeader, useToast } from '@freeappstore/sdk/ui';
import { type Clip, copyDance, soloOf } from '../engine/dance';
import type { Stage } from '../engine/stage';
import { type Sight, cut, trace } from '../engine/trace';
import { pwa } from '../fas-capabilities/pwa';
import { saveDance } from '../lib/store';
import { type Tempo, soundOf } from '../lib/tempo';
import { NoTracker, LONGEST, type Reading, watch } from '../lib/video';
import { Preview } from './Preview';
import { Button } from './ui';

const LINKS = [[11, 12], [11, 13], [13, 15], [12, 14], [14, 16], [11, 23], [12, 24], [23, 24], [23, 25], [25, 27], [27, 31], [24, 26], [26, 28], [28, 32]] as const;
/** A dance video goes in, moves you can steer come out. */
export function FromVideo({ file, stage, keep, onDance, onClose }: { file: File; stage: Stage; keep: (c: Clip[]) => boolean; onDance: () => void; onClose: (pick?: string) => void }) {
  const url = useMemo(() => URL.createObjectURL(file), [file]), toast = useToast();
  const vid = useRef<HTMLVideoElement>(null), over = useRef<HTMLCanvasElement>(null), halt = useRef<AbortController | null>(null);
  const [part, setPart] = useState<number | null>(null), [got, setGot] = useState<(Reading & { tempo: Tempo | null }) | null>(null), [bad, setBad] = useState(''), [bpm, setBpm] = useState(stage.dance.bpm);
  const [name, setName] = useState(() => file.name.replace(/\.[^.]*$/, '').slice(0, 30) || 'My video');
  useEffect(() => () => { halt.current?.abort(); URL.revokeObjectURL(url); }, [url]);
  useEffect(() => pwa.addBusyGuard(() => part !== null || !!got), [part, got]);

  const line = (s: Sight | null) => {
    const c = over.current, v = vid.current, g = c?.getContext('2d');
    if (!c || !v || !g) return;
    c.width = v.videoWidth; c.height = v.videoHeight;
    if (!s) return;
    g.lineWidth = Math.max(3, c.height / 110); g.lineCap = 'round'; g.strokeStyle = getComputedStyle(c).color;
    for (const [a, b] of LINKS) { const p = s.p[a]!, q = s.p[b]!; g.beginPath(); g.moveTo(p.x * c.width, p.y * c.height); g.lineTo(q.x * c.width, q.y * c.height); g.stroke(); }
  };
  const read = async () => {
    const v = vid.current!, stop = (halt.current = new AbortController());
    v.pause(); setBad(''); setGot(null); setPart(0);
    try {
      const [r, tempo] = await Promise.all([watch(v, stop.signal, (p, s) => { setPart(p); line(s); }), soundOf(file)]);
      if (halt.current !== stop) return;
      if (tempo) setBpm(Math.round(tempo.bpm));
      if (r.sights.length < 8) setBad(stop.signal.aborted ? '' : "I couldn't find a dancer. It works best with one person, seen from head to feet, in good light."); else setGot({ ...r, tempo });
    } catch (e) {
      const why = e instanceof Error ? e.message : String(e);
      if (halt.current !== stop) return;
      setBad(!(e instanceof NoTracker) ? `This device couldn't read that video. Try a shorter one, or MP4. (${why})` : why === 'WebGL 2 is off' ? 'This browser has its 3D graphics (WebGL 2) turned off, and finding the body needs them. Try Chrome or Safari on your phone.' : `The part that finds the body didn't start. Check your connection and try again. (${why.slice(0, 160)})`);
    }
    if (halt.current === stop) { setPart(null); line(null); }
  };
  const traced = useMemo(() => (got ? trace(got.sights, got.ratio) : null), [got]);
  const clips = useMemo(() => {
    if (!got || !traced?.at.length) return [];
    // Eights start on a beat of the music when it was heard
    const start = traced.at[0]!, beat = 60 / bpm, on = got.tempo ? start + ((((got.tempo.first - start) % beat) + beat) % beat) : start;
    return cut(traced, bpm, name.trim() || 'My video', on);
  }, [got, traced, bpm, name]);
  const save = (dance: boolean) => {
    if (!clips.length || !keep(clips)) return;
    if (dance) {
      const d = copyDance({ ...soloOf(clips.map((c) => c.id), Math.max(60, Math.min(150, bpm))), beat: stage.dance.beat }, name.trim() || 'My video');
      if (!saveDance(d)) { toast.show('This device has no room left for another dance.', { variant: 'error' }); return; }
      stage.change(d, true); stage.playing = true; onDance();
    } else onClose(clips[0]!.id);
    toast.show(clips.length > 1 ? `Saved ${clips.length} moves` : 'Saved the move', { variant: 'success' });
  };
  const seen = got ? Math.round((got.sights.length / got.looks) * 100) : 0;
  return (
    <div className="mx-auto w-full max-w-2xl px-4 pt-4 pb-10">
      <PageHeader title="Moves from a video" />
      <p className="mt-1 text-sm text-muted">One person, seen from head to feet, works best. The video stays on this device.</p>
      <div className={`mt-3 grid gap-2 ${got ? 'sm:grid-cols-2' : ''}`}>
        <div className="relative mx-auto w-fit max-w-full overflow-hidden rounded-2xl">
          <video ref={vid} src={url} muted playsInline controls={part === null} preload="auto" className="block max-h-[50dvh] max-w-full" aria-label="Your dance video" onError={() => setBad("This browser can't play that video. MP4 works in most.")} />
          <canvas ref={over} aria-hidden="true" className="pointer-events-none absolute inset-0 size-full text-accent" />
        </div>
        {got && clips.length > 0 && <Preview moves={clips.map((c) => c.id)} clips={clips} bpm={bpm} label="A dancer doing the moves from your video" className="h-64" />}
      </div>
      {bad && <p role="alert" className="mt-3 rounded-xl border border-line-strong bg-panel p-3 text-sm font-semibold text-ink">{bad}</p>}
      {part !== null ? <>
        <p className="mt-3 text-sm font-semibold text-ink">{part ? `Following the dancer, ${Math.round(part * 100)}%` : 'Getting ready. The first time downloads about 25 MB.'}</p>
        <progress max={1} value={part} aria-label="How much of the video is read" className="mt-1 h-3 w-full accent-accent" />
        <Button className="mt-2" onClick={() => halt.current?.abort()}>Stop here</Button>
      </> : got ? <>
        <p className="mt-3 text-sm font-semibold text-ink">{clips.length ? `${clips.length === 1 ? '1 move' : `${clips.length} moves`} of eight counts. The dancer was in view ${seen}% of the time.` : 'That was too short for a move. Read a longer piece.'}</p>
        <div className="mt-1 flex min-h-11 items-center gap-3">
          <label htmlFor="video-speed" className="text-sm font-bold">Speed of the music</label>
          <input id="video-speed" type="range" min={60} max={150} value={bpm} onChange={(e) => setBpm(+e.target.value)} className="min-w-0 flex-1 accent-accent" />
          <output htmlFor="video-speed" className="w-8 text-right text-sm font-bold tabular-nums">{bpm}</output>
        </div>
        <p className="text-sm text-muted">{got.tempo ? 'Heard in the video. Change it if the counts are off.' : "I couldn't hear a beat, so this is the speed of your dance."}</p>
        <input aria-label="Name for these moves" maxLength={34} value={name} onChange={(e) => setName(e.target.value)} className="mt-2 min-h-11 w-full rounded-xl border border-line-strong bg-panel px-3 text-base font-semibold text-ink" />
        <div className="mt-2 flex flex-wrap gap-1.5">
          <Button tone="main" wide disabled={!clips.length} onClick={() => save(true)}>Make a dance of it</Button>
          <Button wide disabled={!clips.length} onClick={() => save(false)}>Only save the moves</Button>
          <Button wide onClick={() => setGot(null)}>Read again</Button>
        </div>
      </> : <>
        <p className="mt-3 text-sm text-ink">Move the video to where the dance starts. Up to {LONGEST} seconds are read from there.</p>
        <Button tone="main" className="mt-2 min-h-12 w-full text-base" onClick={() => void read()}>Read the moves</Button>
      </>}
      <Button className="mt-2" onClick={() => onClose()}>Back to moves</Button>
    </div>
  );
}
