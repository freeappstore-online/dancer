// From the body points a camera saw to a move our dancers can do.
import { ANKLE, FORE, SHIN, THIGH, UPPER, add, cl, len, mix, sub } from './body';
import { type Body, type Clip, JOINTS, MAX_TURNS, N, type V3, newId } from './dance';
import { LEN } from './steps';

export type Point = { x: number; y: number; z: number; visibility?: number };
/** One look at the video: when, the 33 points in the picture (0 to 1), and the same points in metres around the hips. */
export type Sight = { t: number; p: Point[]; w: Point[] };

const unit = (a: V3): V3 => { const l = len(a) || 1; return [a[0] / l, a[1] / l, a[2] / l]; };
const dot = (a: V3, b: V3) => a[0] * b[0] + a[1] * b[1] + a[2] * b[2];
// The tracker counts a person's own left; ours is the left of the screen when they face you
const AT = { lS: 12, rS: 11, lE: 14, rE: 13, lH: 16, rH: 15, lT: 24, rT: 23, lK: 26, rK: 25, lF: 28, rF: 27, lO: 32, rO: 31, le: 8, re: 7, nose: 0 };
type Name = keyof typeof AT;
const NAMES = Object.keys(AT) as Name[];

/** Evens out the shaking of the tracker. A point it could hardly see counts for less than its neighbours in time. */
function calm(sights: Sight[], of: (s: Sight) => [V3, number], wide: number): V3[] {
  const raw = sights.map(of);
  return sights.map((s, i) => {
    let sum: V3 = [0, 0, 0], all = 0;
    for (let k = i, step = -1; ; k += step) {
      const o = sights[k], far = o ? Math.abs(o.t - s.t) : 9;
      if (far > wide * 3) { if (step === 1) break; step = 1; k = i; continue; }
      const g = Math.exp(-(far * far) / (2 * wide * wide)) * (0.02 + raw[k]![1] ** 2);
      sum = add(sum, raw[k]![0], g); all += g;
    }
    return [sum[0] / all, sum[1] / all, sum[2] / all];
  });
}

/** The same body in our own proportions, so a tall and a small person both fit the dancers. */
function dress(q: Record<Name, V3>, leg: Record<keyof Bones, V3>): Body {
  const o = {} as Body, mid = (a: Name, b: Name) => mix(q[a], q[b], 0.5);
  const up = unit(sub(mid('lS', 'rS'), mid('lT', 'rT'))), square = (v: V3): V3 => unit(add(v, up, -dot(v, up)));
  const hipLine = unit(sub(q.rT, q.lT)), shoulder = square(sub(q.rS, q.lS));
  o.hips = [0, 0, 0];
  o.chest = add(o.hips, up, 0.2); o.upper = add(o.hips, up, 0.4); o.neck = add(o.hips, up, 0.5);
  const ears = mid('le', 're'), toEars = unit(sub(ears, mid('lS', 'rS'))), look = unit(sub(q.nose, ears));
  o.head = add(o.neck, unit(add(up, toEars)), 0.11);
  o.face = unit(add(look, toEars, 0.12));
  for (const [d, e] of [['l', -1], ['r', 1]] as const) {
    o[`${d}S`] = add(add(o.hips, up, 0.42), shoulder, e * 0.165);
    o[`${d}E`] = add(o[`${d}S`], unit(sub(q[`${d}E`], q[`${d}S`])), UPPER);
    o[`${d}H`] = add(o[`${d}E`], unit(sub(q[`${d}H`], q[`${d}E`])), FORE);
    o[`${d}T`] = add(add(o.hips, hipLine, e * 0.09), up, -0.02);
    o[`${d}K`] = add(o[`${d}T`], leg[`${d}T`], THIGH);
    o[`${d}F`] = add(o[`${d}K`], leg[`${d}K`], SHIN);
    o[`${d}O`] = add(o[`${d}F`], unit(sub(q[`${d}O`], q[`${d}F`])), 0.145);
  }
  return o;
}
/** How much the picture counts for that depth, beside what the tracker says: measured on filmed dances with known answers. */
const LIFT = 0.8;
type Bones = Record<'lT' | 'lK' | 'rT' | 'rK', V3[]>;
/**
 * Trackers see bent knees as too straight, because they can only guess how near things are. A leg bone that looks
 * shorter than it does at other times must point towards us or away, so the missing depth is taken from that.
 */
function legs(q: Record<Name, V3[]>, flat: Record<Name, V3[]>): Bones {
  const back = (o: Record<Name, V3[]>, u: number) => middle(o.lS.map((_, i) => len(sub(mix(o.lS[i]!, o.rS[i]!, 0.5), mix(o.lT[i]!, o.rT[i]!, 0.5)))), u);
  const size = back(flat, 0.9) / (back(q, 0.5) || 1), out = {} as Bones;
  for (const [a, b] of [['lT', 'lK'], ['lK', 'lF'], ['rT', 'rK'], ['rK', 'rF']] as const) {
    const told = q[a].map((p, i) => sub(q[b][i]!, p)), seen = flat[a].map((p, i) => sub(flat[b][i]!, p));
    const whole = Math.max(middle(seen.map(len), 0.95), middle(told.map(len)) * size);
    out[a] = told.map((u, i) => {
      const v = seen[i]!, share = u[2] / (len(u) || 1), z = Math.sqrt(Math.max(0, whole * whole - len(v) ** 2)) * cl(share / 0.08, -1, 1);
      return unit([v[0], v[1], z * LIFT + share * whole * (1 - LIFT)]);
    });
  }
  return out;
}
const low = (b: Body) => Math.min(b.lF[1] - ANKLE, b.rF[1] - ANKLE, b.lO[1] - 0.03, b.rO[1] - 0.03);
const middle = (a: number[], u = 0.5) => [...a].sort((x, y) => x - y)[Math.round((a.length - 1) * u)] ?? 0;

export type Traced = { at: number[]; bodies: Body[] };
/** Everything seen, in order, as bodies on our floor. ratio is how wide the picture is for its height. */
export function trace(sights: Sight[], ratio: number): Traced {
  if (sights.length < 2) return { at: [], bodies: [] };
  const q = {} as Record<Name, V3[]>;
  for (const n of NAMES) q[n] = calm(sights, (s) => { const w = s.w[AT[n]]!; return [[w.x, -w.y, -w.z], w.visibility ?? 1]; }, 0.045);
  // How big a metre is in the picture, and flat: the same points as they lie in it
  const flat = {} as Record<Name, V3[]>;
  for (const n of NAMES) flat[n] = calm(sights, (s) => { const p = s.p[AT[n]]!; return [[p.x * ratio, -p.y, 0], p.visibility ?? 1]; }, 0.045);
  const bones = legs(q, flat);
  const bodies = sights.map((_, i) => dress(Object.fromEntries(NAMES.map((n) => [n, q[n][i]!])) as Record<Name, V3>, { lT: bones.lT[i]!, lK: bones.lK[i]!, rT: bones.rT[i]!, rK: bones.rK[i]! }));
  // Our dancer beside the one that was filmed, over all long bones
  const BONES = [['lS', 'lT'], ['rS', 'rT'], ['lT', 'lK'], ['rT', 'rK'], ['lK', 'lF'], ['rK', 'rF']] as const;
  const scale = sights.map((_, i) => {
    let ours = 0, theirs = 0;
    for (const [a, b] of BONES) { const u = sub(bodies[i]![a], bodies[i]![b]); ours += Math.hypot(u[0], u[1]); theirs += len(sub(flat[a][i]!, flat[b][i]!)); }
    return ours / (theirs || 1);
  });
  const size = middle(scale), across = sights.map((_, i) => ((flat.lT[i]![0] + flat.rT[i]![0]) / 2) * size);
  const feet = sights.map((_, i) => Math.min(flat.lF[i]![1], flat.rF[i]![1], flat.lO[i]![1], flat.rO[i]![1]) * size);
  return ground(sights.map((s) => s.t), bodies, across, feet);
}
/** Puts bodies on our floor: feet down unless they really jumped, and never further to the side than the room goes. */
function ground(at: number[], bodies: Body[], across: number[], feet: number[]): Traced {
  const home = middle(across);
  bodies.forEach((b, i) => {
    // The floor is where the lower foot usually is around then, so walking nearer or a moving camera is no jump
    const near = feet.filter((_, k) => Math.abs(at[k]! - at[i]!) < 1), up = feet[i]! - middle(near, 0.3);
    const jump = up > 0.05 ? Math.min(0.6, (up - 0.05) * 1.25) : 0, x = cl(across[i]! - home, -1.2, 1.2), y = jump - low(b);
    for (const n of JOINTS) if (n !== 'face') b[n] = add(b[n], [x, y, 0]);
  });
  return { at, bodies };
}
export type Points = Record<Name, V3>;
/** The same for joints that are known exactly, as in a motion file: metres, y up, facing us. */
export function settleOn(at: number[], seen: Points[]): Traced {
  const legsOf = (p: Points) => (len(sub(p.lK, p.lT)) + len(sub(p.lF, p.lK)) + len(sub(p.rK, p.rT)) + len(sub(p.rF, p.rK))) / 2;
  const size = (THIGH + SHIN) / (middle(seen.map(legsOf)) || 1);
  const bodies = seen.map((p) => dress(p, { lT: unit(sub(p.lK, p.lT)), lK: unit(sub(p.lF, p.lK)), rT: unit(sub(p.rK, p.rT)), rK: unit(sub(p.rF, p.rK)) }));
  return ground(at, bodies, seen.map((p) => ((p.lT[0] + p.rT[0]) / 2) * size), seen.map((p) => Math.min(p.lF[1], p.rF[1], p.lO[1], p.rO[1]) * size));
}

/** Cuts what was seen into moves of eight counts at this speed. A last bit of under two counts is left out. */
export function cut(tr: Traced, bpm: number, name: string, from0 = tr.at[0] ?? 0): Clip[] {
  const first = from0, beats = ((tr.at[tr.at.length - 1] ?? 0) - first) * bpm / 60, J = JOINTS.length, out: Clip[] = [];
  for (let from = 0; beats - from >= 2 && out.length < MAX_TURNS; from += LEN) {
    const data = new Int16Array((LEN * N + 1) * J * 3);
    let k = 0;
    for (let c = 0; c <= LEN * N; c++) {
      const t = first + (Math.min(beats, from + c / N) * 60) / bpm;
      while (k < tr.at.length - 2 && tr.at[k + 1]! < t) k++;
      const a = tr.bodies[k]!, b = tr.bodies[k + 1]!, u = cl((t - tr.at[k]!) / (tr.at[k + 1]! - tr.at[k]! || 1), 0, 1);
      JOINTS.forEach((n, j) => { const v = mix(a[n], b[n], u); for (let q = 0; q < 3; q++) data[(c * J + j) * 3 + q] = Math.round(v[q]! * 1000); });
    }
    // Each move starts on the dancer's own spot
    let mid = 0;
    for (let c = 0; c <= LEN * N; c++) mid += data[c * J * 3]! / (LEN * N + 1);
    for (let c = 0; c <= LEN * N; c++) for (let j = 0; j < J; j++) if (JOINTS[j] !== 'face') data[(c * J + j) * 3]! -= Math.round(mid);
    out.push({ id: newId(), name: '', beats: LEN, data });
  }
  out.forEach((c, i) => { c.name = out.length > 1 ? `${name} ${i + 1}` : name; });
  return out;
}
