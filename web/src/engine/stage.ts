// The dance room: it keeps the dance going, lets fingers steer it, and writes down what they do.
import { Band } from './beat';
import { type Rest, add, base, blend, changeOf, cl, mix, read, restOf, sm, steered } from './body';
import { type Body, type Changes, type Clip, type Dance, type PartKey, type V3, JOINTS, N, cellsOf, newId, rearrange } from './dance';
import { DANCERS, Picture, ROOMS, SIDE } from './draw';
import { LEN, mod } from './steps';

/** What can be steered. two: one finger for each side. Otherwise all fingers together. */
export const PARTS = [
  { n: 'Legs', k: 'Leg', two: true, hint: 'Left finger steers one leg, right finger the other. They keep dancing.' },
  { n: 'Arms', k: 'Arm', two: true, hint: 'Left finger steers one arm, right finger the other. They keep dancing.' },
  { n: 'Body', k: 'body', two: false, hint: 'Drag to lean and bend. Two fingers, one up and one down, twist.' },
  { n: 'Head', k: 'head', two: false, hint: 'Drag to turn and nod. Two fingers, one up and one down, tilt.' },
  { n: 'Feet', k: 'Foot', two: true, hint: 'Drag sideways to turn a foot, up for tiptoe, down for toes up.' },
  { n: 'Spots', k: 'spots', two: false, hint: 'Drag dancers to where they stand from this part of the dance on.' },
] as const;
export const SPOTS = 5;

type Finger = { x0: number; y0: number; x: number; y: number; right: boolean };
/** One part being steered. Its change is added to what was there, and written down as the dance goes on. */
type Take = { k: PartKey; ds: number[]; fingers: Map<number, Finger>; d: V3; v: V3; keep: V3; w: number; orig: Record<number, Int16Array>; under: Record<number, Int16Array>; now: Record<number, V3>; cell: number; at: number; t: number };
const LIM: Record<string, V3> = { Leg: [0.6, -0.6, 0.85], Arm: [0.8, -0.85, 0.85], Foot: [1, -1, 1] };
const M = LEN * N;

export class Stage {
  dance: Dance;
  clips: Clip[] = [];
  t = 0;
  playing = true;
  part = -1;
  focus = -1;
  sound = false;
  slow = false;
  /** Only this stretch comes round again and again, when set. */
  loop: number | null = null;
  filming = 0;
  past: Dance[] = [];
  band = new Band();
  version = 0;
  onSave: (d: Dance) => void = () => {};
  still = matchMedia('(prefers-reduced-motion: reduce)').matches;

  private cv: HTMLCanvasElement | null = null;
  private pic: Picture | null = null;
  private line: HTMLCanvasElement | null = null;
  private watchers = new Set<() => void>();
  private takes: Partial<Record<PartKey, Take>> = {};
  private before: Dance | null = null;
  private moving = new Map<number, { who: number; dx: number; dz: number; from: Dance }>();
  private rest: Rest;
  private bodies: Body[] = [];
  private fade: { from: Body[]; at: number } | null = null;
  private last = 0;
  private raf = 0;
  private frame = 1;
  private place: [number, number][] = [];
  private asked = false;
  private shown = -1;
  private filmEnd: (() => void) | null = null;

  constructor(dance: Dance, clips: Clip[] = []) { this.dance = dance; this.clips = clips; this.rest = restOf(dance, clips); this.playing = !this.still; }

  watch = (f: () => void) => { this.watchers.add(f); return () => { this.watchers.delete(f); }; };
  look = () => this.version;
  tell() { this.version++; for (const f of this.watchers) f(); }
  get beats() { return this.dance.turns.length * LEN; }
  get section() { return Math.floor(mod(this.t, this.beats) / LEN); }
  get bpm() { return this.slow ? Math.round(this.dance.bpm * 0.7) : this.dance.bpm; }
  get holding() { return Object.values(this.takes).some((x) => x.fingers.size) || this.moving.size > 0; }

  // ---- What the buttons do ----
  /** Puts another version of the dance on the floor. Unless it is only being opened, it can be undone and is kept. */
  change(next: Dance, opened = false) {
    this.settle();
    this.melt();
    if (opened) this.past = []; else this.remember(this.dance);
    this.put(next);
    if (opened) { this.t = 0; this.loop = null; this.focus = -1; } else this.keep();
    if (this.loop !== null && this.loop >= next.turns.length) this.loop = null;
    if (this.t >= this.beats * 50 || opened) this.t = mod(this.t, this.beats);
    this.music();
    this.tell();
  }
  /** Your own moves changed: one was made, brought in, renamed or taken away. */
  setClips(clips: Clip[]) { this.settle(); this.melt(); this.clips = clips; this.rest = restOf(this.dance, clips); this.tell(); }
  /** One stretch as a dancer does it now, with everything your fingers changed, as a move of its own. */
  capture(s: number, name: string): Clip {
    this.settle();
    const d = Math.max(0, this.focus), one = rearrange(this.dance, [s]), q = (t: number) => steered(base(one, t, this.clips), this.rest, (k) => changeOf(one.on, one, d, k, t), t);
    const data = new Int16Array((M + 1) * JOINTS.length * 3);
    for (let c = 0; c <= M; c++) { const b = q(Math.min(c / N, LEN - 0.001)); JOINTS.forEach((n, j) => b[n].forEach((v, i) => { data[(c * JOINTS.length + j) * 3 + i] = Math.round(v * 1000); })); }
    return { id: newId(), name, beats: LEN, data };
  }
  private put(d: Dance) { this.dance = d; this.rest = restOf(d, this.clips); if (this.focus >= d.crew) this.focus = -1; }
  private remember(d: Dance) { this.past.push(d); if (this.past.length > 40) this.past.shift(); }
  private keep() { this.dance = { ...this.dance, updated: Date.now() }; this.onSave(this.dance); }
  undo() { this.settle(); const p = this.past.pop(); if (!p) return; this.melt(); this.put({ ...p, name: this.dance.name }); if (this.loop !== null && this.loop >= p.turns.length) this.loop = null; this.keep(); this.music(); this.tell(); }
  /** The changes that Clear would take away: the picked part, or everything. */
  mine(): [number, PartKey][] {
    const l: [number, PartKey][] = [], p = PARTS[this.part];
    for (const d of Object.keys(this.dance.on)) if (this.focus < 0 || +d === this.focus) for (const k of Object.keys(this.dance.on[+d]!)) if (!p || k.endsWith(p.k)) l.push([+d, k as PartKey]);
    return l;
  }
  clear() {
    this.settle();
    const l = this.mine();
    if (!l.length) return;
    const on: Changes = {};
    for (const d of Object.keys(this.dance.on)) on[+d] = { ...this.dance.on[+d] };
    for (const [d, k] of l) delete on[d]![k];
    this.change({ ...this.dance, on });
  }
  pick(part: number) { this.settle(); this.part = this.part === part ? -1 : part; if (this.part < 0 || this.part === SPOTS) this.focus = -1; this.tell(); }
  who(d: number) { this.settle(); this.focus = d; this.tell(); }
  toggle() { this.settle(); this.playing = !this.playing; if (this.playing && !this.asked) { this.asked = this.sound = true; } this.music(); this.tell(); }
  restart() { this.settle(); this.melt(); this.loop = null; this.t = 0; this.playing = true; if (!this.asked) this.asked = this.sound = true; this.music(); this.tell(); }
  setSound(on: boolean) { this.asked = true; this.sound = on; this.music(); this.tell(); }
  setSlow(on: boolean) { this.settle(); this.slow = on; this.music(); this.tell(); }
  setLoop(s: number | null) { this.settle(); this.loop = s; if (s !== null && this.section !== s) this.go(s * LEN); else this.t = mod(this.t, this.beats); this.music(); this.tell(); }
  go(beat: number) { this.settle(); this.melt(); this.t = cl(beat, 0, this.beats - 0.01); if (this.loop !== null) this.loop = this.section; this.music(); this.tell(); }
  music() { if (this.playing && this.sound) this.band.start(this.t, this.bpm, this.dance.beat); else this.band.stop(); }

  // ---- The picture ----
  attach(cv: HTMLCanvasElement, line: HTMLCanvasElement) {
    this.cv = cv; this.line = line; this.pic = new Picture(cv.getContext('2d')!);
    const stop = (e: Event) => e.preventDefault(), quiet = ['touchstart', 'touchmove', 'gesturestart', 'contextmenu'];
    for (const n of quiet) cv.addEventListener(n, stop, { passive: false });
    cv.addEventListener('pointerdown', this.down); cv.addEventListener('pointermove', this.move);
    for (const n of ['pointerup', 'pointercancel', 'lostpointercapture'] as const) cv.addEventListener(n, this.lift);
    const hide = () => { if (document.hidden) this.settle(); this.band.sleep(document.hidden); this.last = 0; };
    document.addEventListener('visibilitychange', hide);
    this.last = 0; this.music();
    this.raf = requestAnimationFrame(this.tick);
    return () => {
      cancelAnimationFrame(this.raf); this.settle(); this.band.stop();
      document.removeEventListener('visibilitychange', hide);
      for (const n of quiet) cv.removeEventListener(n, stop);
      cv.removeEventListener('pointerdown', this.down); cv.removeEventListener('pointermove', this.move);
      for (const n of ['pointerup', 'pointercancel', 'lostpointercapture'] as const) cv.removeEventListener(n, this.lift);
      this.cv = null;
    };
  }
  private tick = (now: number) => {
    const dt = this.last ? Math.min(0.05, (now - this.last) / 1000) : 0.016;
    this.last = now;
    if (this.playing) { if (this.band.on) { this.t = Math.max(0, this.band.beat); this.band.play(); } else this.t += (dt * this.bpm) / 60; }
    this.step(dt);
    this.paint(dt);
    this.raf = requestAnimationFrame(this.tick);
  };
  /** Everything but the drawing: also how the tests move time on. */
  step(dt: number) {
    this.steer(dt);
    if (this.loop !== null && this.t >= (this.loop + 1) * LEN) { this.shift(-LEN); this.melt(); }
    else if (this.filming && this.t >= this.beats) this.filmEnd?.();
    const s = this.section;
    if (s !== this.shown) { this.shown = s; this.tell(); }
  }
  private shift(beats: number) {
    this.t += beats; if (this.band.on) this.band.jump(beats);
    for (const x of Object.values(this.takes)) { x.cell += beats * N; x.at += beats * N; x.t += beats; }
  }
  /** Where a dancer stands: they walk to a new spot over the last two counts before it. */
  spotOf(d: number, t: number): [number, number] {
    const b = mod(t, this.beats), s = Math.floor(b / LEN), a = this.dance.spots[s]![d]!, n = this.dance.spots[(s + 1) % this.dance.turns.length]![d]!;
    const u = this.moving.size || this.part === SPOTS && !this.playing ? 0 : sm((b - s * LEN - LEN + 2.5) / 2.5);
    return [a[0] + (n[0] - a[0]) * u, a[1] + (n[1] - a[1]) * u];
  }
  changeAt(d: number, k: PartKey, t: number): V3 {
    const x = this.takes[k];
    if (x && x.ds.includes(d) && t === x.t && x.now[d]) return x.now[d]!;
    return changeOf(this.dance.on, this.dance, d, k, t);
  }
  /** Everyone at beat t, on their own spots. */
  floor(t: number): Body[] {
    const q = base(this.dance, t, this.clips);
    return Array.from({ length: this.dance.crew }, (_, d) => {
      const o = steered(q, this.rest, (k) => this.changeAt(d, k, t), t), p = this.place[d] ?? this.spotOf(d, t), m = { ...o };
      for (const n of JOINTS) if (n !== 'face') m[n] = add(o[n], [p[0], 0, p[1]]);
      return m;
    });
  }
  private melt() { if (this.bodies.length) this.fade = { from: this.bodies, at: performance.now() }; }
  private paint(dt: number) {
    const cv = this.cv, pic = this.pic;
    if (!cv || !pic) return;
    const r = Math.min(this.filming ? 2 : 2.5, devicePixelRatio || 1), w = cv.clientWidth, h = cv.clientHeight, first = pic.W !== w || pic.H !== h;
    if (!w || !h) return;
    const cw = Math.round((w * r) / 2) * 2, ch = Math.round((h * r) / 2) * 2;
    if (cv.width !== cw || cv.height !== ch) { cv.width = cw; cv.height = ch; }
    pic.W = w; pic.H = h; pic.room = ROOMS[document.documentElement.dataset.theme === 'dark' ? 'dark' : 'light'];
    pic.g.setTransform(cw / w, 0, 0, ch / h, 0, 0);
    this.place = Array.from({ length: this.dance.crew }, (_, d) => { const p = this.spotOf(d, this.t), o = this.place[d]; if (!o || this.still || Math.hypot(o[0] - p[0], o[1] - p[1]) < 0.0005) return p; const e = 1 - Math.exp(-dt / 0.04); return [o[0] + (p[0] - o[0]) * e, o[1] + (p[1] - o[1]) * e] as [number, number]; });
    const everyone = this.part === SPOTS ? [[-1.9, 0.4], ...this.place] as [number, number][] : this.dance.spots.flatMap((s) => s.slice(0, this.dance.crew));
    const a = pic.aim([[0.45, 0], ...everyone], this.focus < 0 ? null : this.place[this.focus]!, w > h ? 26 : 56), k = first || this.still ? 1 : 1 - Math.exp(-dt * 7);
    for (const n of ['x', 's', 'g'] as const) pic.cam[n] += (a[n] - pic.cam[n]) * k;
    let all = this.floor(this.t);
    if (this.fade) { const u = sm((performance.now() - this.fade.at) / 380), f = this.fade.from; if (u >= 1) this.fade = null; else all = all.map((o, d) => (f[d] ? blend(f[d], o, u) : o)); }
    // What is drawn follows the dance a blink behind, so the sharpest turn of an elbow still glides
    this.frame = this.still ? 1 : 1 - Math.exp(-dt / 0.035);
    all = all.map((o, d) => (this.bodies[d] ? blend(this.bodies[d]!, o, this.frame) : o));
    this.bodies = all;
    pic.walls();
    const order = all.map((_, d) => d).sort((x, y) => +(x === this.focus) - +(y === this.focus) || all[x]!.hips[2] - all[y]!.hips[2]);
    const pt = this.filming ? undefined : PARTS[this.part];
    if (this.part === SPOTS && pt) for (const d of order) pic.ring(this.place[d]!, DANCERS[d]!.top, [...this.moving.values()].some((m) => m.who === d));
    for (const d of order) { if (d === this.focus) { pic.g.fillStyle = pic.room.veil; pic.g.fillRect(0, 0, w, h); } pic.figure(all[d]!, DANCERS[d]!); }
    if (pt && pt.k !== 'spots') {
      // Which part each finger has: a spot of the same colour on the dancers and under the finger
      for (const d of this.focus < 0 ? order : [this.focus]) {
        const o = all[d]!, live = (k: string) => !!this.takes[k as PartKey]?.fingers.size;
        if (pt.two) for (const s of ['l', 'r'] as const) pic.spot(o[`${s}${pt.k === 'Leg' ? 'F' : pt.k === 'Arm' ? 'H' : 'O'}`], SIDE[s], live(s + pt.k));
        else pic.spot(pt.k === 'head' ? add(o.head, [0, 0.24, 0]) : o.chest, SIDE.r, live(pt.k));
      }
      for (const x of Object.values(this.takes)) for (const f of x.fingers.values()) pic.finger(f.x0, f.y0, f.x, f.y, pt.two && x.k[0] === 'l' ? SIDE.l : SIDE.r);
    }
    this.drawLine();
  }
  /** Where in the dance we are, and where the part you picked is changed. */
  private drawLine() {
    const lc = this.line, g = lc?.getContext('2d');
    if (!lc || !g) return;
    const w = lc.clientWidth, h = lc.clientHeight, r = Math.min(2.5, devicePixelRatio || 1), cw = Math.round(w * r), ch = Math.round(h * r);
    if (!w) return;
    if (lc.width !== cw || lc.height !== ch) { lc.width = cw; lc.height = ch; }
    const css = getComputedStyle(lc), ink = css.getPropertyValue('--ink'), accent = css.getPropertyValue('--accent'), n = this.dance.turns.length, cells = cellsOf(this.dance), p = PARTS[this.part];
    g.setTransform(r, 0, 0, r, 0, 0); g.clearRect(0, 0, w, h);
    g.fillStyle = css.getPropertyValue('--line');
    for (let i = 0; i < n; i++) { g.globalAlpha = this.loop !== null && this.loop !== i ? 0.35 : 1; g.beginPath(); g.roundRect((i / n) * w + 1, h / 2 - 7, w / n - 2, 14, 7); g.fill(); }
    g.globalAlpha = 1; g.fillStyle = accent;
    const hit = new Uint8Array(cells);
    for (const [d, k] of this.part === SPOTS || !p ? this.mineAll() : this.mine()) { const a = this.dance.on[d]![k]!; for (let i = 0; i < cells; i++) if (Math.abs(a[i * 3]!) + Math.abs(a[i * 3 + 1]!) + Math.abs(a[i * 3 + 2]!) > 12) hit[i] = 1; }
    for (let i = 0; i < cells; i++) if (hit[i]) g.fillRect((i / cells) * w, h / 2 - 3, w / cells + 0.6, 6);
    g.fillStyle = ink; g.beginPath(); g.roundRect((mod(this.t, this.beats) / this.beats) * (w - 6), h / 2 - 12, 6, 24, 3); g.fill();
  }
  private mineAll(): [number, PartKey][] { return Object.keys(this.dance.on).flatMap((d) => Object.keys(this.dance.on[+d]!).map((k) => [+d, k as PartKey] as [number, PartKey])); }

  // ---- Steering while they dance ----
  private begin(k: PartKey): Take {
    let x = this.takes[k];
    if (x) { x.d = x.d.map((v) => v * x!.w) as V3; x.v = [...x.d]; x.w = 1; x.keep = [...x.d]; return x; }
    const ds = this.focus < 0 ? Array.from({ length: this.dance.crew }, (_, d) => d) : [this.focus], size = cellsOf(this.dance) * 3;
    x = this.takes[k] = { k, ds, fingers: new Map(), d: [0, 0, 0], v: [0, 0, 0], keep: [0, 0, 0], w: 1, orig: {}, under: {}, now: {}, cell: Math.floor(this.t * N), at: this.t * N, t: this.t };
    this.before ??= this.dance;
    const on: Changes = { ...this.dance.on };
    for (const d of ds) { const a = on[d]?.[k] ?? new Int16Array(size); x.orig[d] = a; x.under[d] = a.slice(); on[d] = { ...on[d], [k]: a.slice() }; }
    this.dance = { ...this.dance, on };
    return x;
  }
  private aimAt(x: Take): V3 {
    const fs = [...x.fingers.values()], m = 1 / Math.max(this.pic?.cam.s ?? 190, 190), side = /^[lr]([LAF][a-z]+)$/.exec(x.k), z = x.keep;
    if (side) { const f = fs[0]!, n = side[1]!, k = n === 'Foot' ? 1 / 90 : m, l = LIM[n]!; return [cl(z[0] + (f.x - f.x0) * k, -l[0], l[0]), cl(z[1] + (f.y0 - f.y) * k, l[1], l[2]), 0]; }
    let X = 0, Y = 0, Q = 0;
    for (const f of fs) { X += f.x - f.x0; Y += f.y - f.y0; Q += (f.y - f.y0) * (f.right ? 1 : -1); }
    if (fs.length < 2) Q = 0;
    const K = 1 / 150;
    return x.k === 'head'
      ? [cl(z[0] + X * K, -1.1, 1.1), cl(z[1] + Y * K * 0.7, -0.45, 0.5), cl(z[2] + Q * K * 0.5, -0.45, 0.45)]
      : [cl(z[0] + X * K * 0.6, -0.5, 0.5), cl(z[1] + Y * K * 0.6, -0.3, 0.75), cl(z[2] + Q * K * 0.6, -0.8, 0.8)];
  }
  private steer(dt: number) {
    const list = Object.values(this.takes), cells = cellsOf(this.dance), t = this.t;
    for (const x of list) {
      if (x.fingers.size) { const a = this.aimAt(x), e = 1 - Math.exp(-dt / 0.045); for (const i of [0, 1, 2] as const) { x.v[i] += (a[i] - x.v[i]) * e; x.d[i] += (x.v[i] - x.d[i]) * e; } }
      else x.w = Math.max(0, x.w - dt / 0.5);
      const w = sm(x.w), c = Math.floor(t * N), n = c - x.cell;
      x.t = t;
      for (const d of x.ds) {
        const tr = this.dance.on[d]![x.k]!, un = x.under[d]!, step = this.playing && n > 0 && n < 14 ? n : 0;
        const inside = (cell: number) => this.loop === null || Math.floor(cell / M) === this.loop;
        for (let i = 1; i <= step; i++) { const p = mod(x.cell + i, cells) * 3; for (const q of [0, 1, 2]) un[p + q] = tr[p + q]!; }
        const o = read(t, cells, () => x.orig[d]), was = read(t, cells, (j) => (j <= 0 ? un : tr)), old = x.now[d] ?? o, now = mix(was, add(o, x.d), w);
        x.now[d] = now;
        for (let i = 1; i <= step; i++) {
          if (!inside(x.cell + i)) continue;
          const p = mod(x.cell + i, cells) * 3, u = cl((x.cell + i - x.at) / (t * N - x.at || 1), 0, 1);
          for (const q of [0, 1, 2] as const) tr[p + q] = Math.round(1000 * (old[q] + (now[q] - old[q]) * u));
        }
      }
      x.cell = c; x.at = t * N;
      if (!x.w) delete this.takes[x.k];
    }
    if (list.length && !Object.keys(this.takes).length) this.commit();
  }
  /** The end of a take: it is kept, and Undo takes it back whole. */
  private commit() {
    const b = this.before;
    this.before = null;
    if (!b) return;
    const same = Object.keys(this.dance.on).every((d) => Object.entries(this.dance.on[+d]!).every(([k, a]) => { const o = b.on[+d]?.[k as PartKey]; return a.every((v, i) => v === (o ? o[i] : 0)); }));
    if (same) this.dance = { ...this.dance, on: b.on }; else { this.remember(b); this.keep(); }
    this.tell();
  }
  /** Lets go of everything at once, for a button that changes what is on the floor. */
  settle() { if (Object.keys(this.takes).length) this.melt(); this.takes = {}; this.commit(); for (const id of [...this.moving.keys()]) this.drop(id); }

  private down = (e: PointerEvent) => {
    if (this.filming || (e.pointerType === 'mouse' && e.button)) return;
    const x = e.offsetX, y = e.offsetY, W = this.pic!.W, p = PARTS[this.part];
    try { this.cv!.setPointerCapture(e.pointerId); } catch { /* the finger is already gone */ }
    if (!p) { this.pick(1); }
    if (p?.k === 'spots') { this.grab(e.pointerId, x, y); return; }
    const pt = PARTS[this.part]!;
    if (!this.playing) { this.playing = true; this.music(); }
    let right = x > W / 2, k: PartKey;
    if (pt.two) {
      const busy = (r: boolean) => !!this.takes[((r ? 'r' : 'l') + pt.k) as PartKey]?.fingers.size;
      if (busy(right)) right = !right;
      if (busy(right)) return;
      k = ((right ? 'r' : 'l') + pt.k) as PartKey;
    } else {
      k = pt.k as PartKey;
      const fs = [...(this.takes[k]?.fingers.values() ?? [])];
      if (fs.length > 1) return;
      if (fs[0]) { right = x > fs[0].x; fs[0].right = !right; }
    }
    this.begin(k).fingers.set(e.pointerId, { x0: x, y0: y, x, y, right });
    this.tell();
  };
  private move = (e: PointerEvent) => {
    for (const x of Object.values(this.takes)) { const f = x.fingers.get(e.pointerId); if (f) { f.x = e.offsetX; f.y = e.offsetY; } }
    const m = this.moving.get(e.pointerId);
    if (!m) return;
    const [x, z] = this.pic!.floor(e.offsetX, e.offsetY), to: [number, number] = [cl(x + m.dx, -1.9, 1.9), cl(z + m.dz, -1.1, 0.9)], s = this.section, old = this.dance.spots[s]![m.who]!;
    // From here on: every later stretch where this dancer hadn't been given a spot of their own
    let on = true;
    this.dance = { ...this.dance, spots: this.dance.spots.map((all, i) => { if (i < s || !on) return all; const p = all[m.who]!; if (Math.hypot(p[0] - old[0], p[1] - old[1]) > 0.001) { on = false; return all; } return all.map((q, d) => (d === m.who ? to : q)); }) };
  };
  private lift = (e: PointerEvent) => {
    this.drop(e.pointerId);
    let any = false;
    for (const x of Object.values(this.takes)) {
      if (!x.fingers.has(e.pointerId)) continue;
      any = true;
      if (x.fingers.size > 1) { const a = this.aimAt(x); x.fingers.delete(e.pointerId); const b = this.aimAt(x); x.keep = [x.keep[0] + a[0] - b[0], x.keep[1] + a[1] - b[1], x.keep[2] + a[2] - b[2]]; } else x.fingers.delete(e.pointerId);
    }
    if (any) this.tell();
  };
  private grab(id: number, x: number, y: number) {
    let best = -1, near = 90;
    this.bodies.forEach((o, d) => { const a = this.pic!.P(o.hips), f = this.pic!.P([this.place[d]![0], 0, this.place[d]![1]]), n = Math.min(Math.hypot(a[0] - x, a[1] - y), Math.hypot(f[0] - x, f[1] - y)); if (n < near && ![...this.moving.values()].some((m) => m.who === d)) { near = n; best = d; } });
    if (best < 0) return;
    const [fx, fz] = this.pic!.floor(x, y), p = this.place[best]!;
    if (!this.moving.size && this.loop === null) this.loop = this.section; // they stay in this stretch while you place them
    this.moving.set(id, { who: best, dx: p[0] - fx, dz: p[1] - fz, from: this.dance });
    this.tell();
  }
  private drop(id: number) {
    const m = this.moving.get(id);
    if (!m) return;
    this.moving.delete(id);
    if (this.moving.size) return;
    this.loop = null;
    if (m.from.spots !== this.dance.spots) { this.remember(m.from); this.keep(); }
    this.tell();
  }

  // ---- A video of the dance ----
  get canFilm() { return typeof MediaRecorder !== 'undefined' && !!HTMLCanvasElement.prototype.captureStream; }
  /** Plays the dance once from the start and gives back the film of it. Gives nothing when stopped half way. */
  async film(): Promise<File | null> {
    const cv = this.cv;
    if (!cv || this.filming) return null;
    this.settle();
    const type = ['video/mp4;codecs=avc1.42E01E,mp4a.40.2', 'video/mp4', 'video/webm;codecs=vp9,opus', 'video/webm'].find((t) => MediaRecorder.isTypeSupported(t));
    if (!type) return null;
    const audio = this.band.record(), stream = cv.captureStream(30), parts: Blob[] = [];
    if (audio) stream.addTrack(audio);
    const rec = new MediaRecorder(stream, { mimeType: type, videoBitsPerSecond: 6e6 }), was = { focus: this.focus, sound: this.sound };
    rec.ondataavailable = (e) => { if (e.data.size) parts.push(e.data); };
    this.focus = -1; this.sound = this.asked = true; this.loop = null; this.t = 0; this.fade = null; this.bodies = []; this.playing = true; this.filming = 1; this.music(); this.tell();
    rec.start(500);
    const whole = await new Promise<boolean>((done) => { this.filmEnd = () => done(this.t >= this.beats - 0.05); });
    this.filmEnd = null;
    await new Promise<void>((done) => { rec.onstop = () => done(); rec.stop(); });
    this.filming = 0; Object.assign(this, was); this.playing = false; this.t = 0; this.music(); this.tell();
    const plain = type.split(';')[0]!;
    return whole ? new File(parts, `${this.dance.name.replace(/[^\p{L}\p{N} _-]/gu, '').trim() || 'dance'}.${plain === 'video/mp4' ? 'mp4' : 'webm'}`, { type: plain }) : null;
  }
  stopFilm() { this.filmEnd?.(); }
}
