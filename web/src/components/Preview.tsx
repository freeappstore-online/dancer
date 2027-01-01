import { useEffect, useRef } from 'react';
import { base } from '../engine/body';
import { type Clip, LEAD, soloOf } from '../engine/dance';
import { DANCERS, Picture, ROOMS } from '../engine/draw';

/** One dancer going round and round in moves, a little room of their own. */
export function Preview({ moves, clips, bpm, label, className = '' }: { moves: string[]; clips: Clip[]; bpm: number; label: string; className?: string }) {
  const cv = useRef<HTMLCanvasElement>(null), key = moves.join('|');
  useEffect(() => {
    const c = cv.current!, pic = new Picture(c.getContext('2d')!), d = soloOf(key.split('|'), bpm), still = matchMedia('(prefers-reduced-motion: reduce)').matches;
    let raf = 0, last = 0, t = still ? 2 : 0;
    const tick = (now: number) => {
      raf = requestAnimationFrame(tick);
      const w = c.clientWidth, h = c.clientHeight, r = Math.min(2.5, devicePixelRatio || 1);
      if (!still) t += ((last ? Math.min(0.05, (now - last) / 1000) : 0) * bpm) / 60;
      last = now;
      if (!w || !h) return;
      const cw = Math.round(w * r), ch = Math.round(h * r);
      if (c.width !== cw || c.height !== ch) { c.width = cw; c.height = ch; }
      pic.W = w; pic.H = h; pic.room = ROOMS[document.documentElement.dataset.theme === 'dark' ? 'dark' : 'light'];
      pic.g.setTransform(cw / w, 0, 0, ch / h, 0, 0);
      Object.assign(pic.cam, pic.aim([[-1, 0], [1, 0]], null, 12));
      pic.walls(); pic.figure(base(d, t, clips), DANCERS[LEAD]!);
    };
    raf = requestAnimationFrame(tick);
    return () => cancelAnimationFrame(raf);
  }, [key, clips, bpm]);
  return <canvas ref={cv} role="img" aria-label={label} className={`w-full rounded-2xl ${className}`} />;
}
