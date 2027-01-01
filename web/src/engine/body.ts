// From a written move to a body in the room, and from your fingers to that body.
import { type Body, type Changes, type Clip, type Dance, type Joint, type PartKey, type V3, JOINTS, N, cellsOf } from './dance';
import { JOIN, LEN, MOVES, type Move, type Pose, between, mod, moment, smooth } from './steps';

export const sm = (u: number) => { const v = Math.max(0, Math.min(1, u)); return v * v * (3 - 2 * v); };
export const cl = (v: number, a: number, b: number) => Math.max(a, Math.min(b, v));
export const add = (a: V3, b: V3, k = 1): V3 => [a[0] + b[0] * k, a[1] + b[1] * k, a[2] + b[2] * k];
export const sub = (a: V3, b: V3): V3 => add(a, b, -1);
export const len = (a: V3) => Math.hypot(a[0], a[1], a[2]);
export const mix = (a: V3, b: V3, u: number): V3 => [a[0] + (b[0] - a[0]) * u, a[1] + (b[1] - a[1]) * u, a[2] + (b[2] - a[2]) * u];
const dot = (a: V3, b: V3) => a[0] * b[0] + a[1] * b[1] + a[2] * b[2];
const mul = (a: V3, k: number): V3 => [a[0] * k, a[1] * k, a[2] * k];
const nrm = (v: V3): V3 => mul(v, 1 / (len(v) || 1));
const cross = (a: V3, b: V3): V3 => [a[1] * b[2] - a[2] * b[1], a[2] * b[0] - a[0] * b[2], a[0] * b[1] - a[1] * b[0]];
const RAD = Math.PI / 180;
/** Tips a direction to the side, to the front and round, in that sense: round first. */
export const turn = (v: V3, side: number, front: number, round: number): V3 => {
  let [x, y, z] = v, c = Math.cos(round), s = Math.sin(round);
  [x, z] = [x * c + z * s, z * c - x * s];
  c = Math.cos(front); s = Math.sin(front);
  [y, z] = [y * c - z * s, z * c + y * s];
  c = Math.cos(side); s = Math.sin(side);
  return [x * c + y * s, y * c - x * s, z];
};
const SIDES = ['l', 'r'] as const;
const sign = { l: -1, r: 1 };

// ---- The dancer's own size, in metres ----
export const ANKLE = 0.085, THIGH = 0.44, SHIN = 0.43, UPPER = 0.27, FORE = 0.25;
const PT = 0.86 / 320;

/** Two bones from A to B, the joint between them on the side of pole. */
function joint(A: V3, B: V3, l1: number, l2: number, pole: V3): [V3, V3] {
  const v = sub(B, A), n = cl(len(v), Math.abs(l1 - l2) + 0.05, (l1 + l2) * 0.992), dir = nrm(v);
  const p = nrm(add(pole, dir, -dot(pole, dir)));
  const along = (l1 * l1 - l2 * l2 + n * n) / (2 * n), up = Math.sqrt(Math.max(0, l1 * l1 - along * along));
  return [add(A, dir, n), add(add(A, dir, along), p, up)];
}

/** A written pose, standing in the room. */
export function stand(q: Pose): Body {
  const yaw = q.yaw * RAD, off = q.yaw - Math.round(q.yaw / 360) * 360;
  // In a small turn the feet stay where they are; in a full turn everything goes round together
  const small = 1 - smooth((Math.abs(off) - 20) / 110), big = off * (1 - small) * RAD;
  const o = {} as Body;
  const c = Math.cos(big), s = Math.sin(big), hx = q.x * PT;
  o.hips = [hx * c, ANKLE + 0.86 - q.y * PT, -hx * s];
  const spine = (v: V3, k = 1): V3 => add(o.hips, turn(turn(v, q.lean * RAD * k, q.bow * RAD * k, q.twist * RAD * k), 0, 0, yaw));
  o.chest = spine([0, 0.2, 0], 0.5);
  o.upper = spine([0, 0.4, 0]);
  o.neck = spine([0, 0.5, 0]);
  const H = (v: V3) => turn(turn(v, (q.lean * 0.6 + q.nod) * RAD, (q.bow * 0.5 + q.tip) * RAD, (q.twist * 0.5 + q.look) * RAD), 0, 0, yaw);
  o.head = add(o.neck, H([0, 0.11, 0.01]));
  o.face = H([0, 0, 1]);
  for (const d of SIDES) {
    const e = sign[d], left = d === 'l';
    const a = left ? [q.lo, q.lu, q.lt, q.le] as const : [q.ro, q.ru, q.rt, q.re] as const;
    const S: V3 = [e * 0.165, 0.42, 0], reach = UPPER + FORE;
    o[`${d}S`] = spine(S);
    const pole: V3 = [e * (0.45 + 0.6 * a[3]), (a[3] - 0.85) * 1.5, -0.5 + a[3] * 0.25];
    const [B, E] = joint(S, add(S, [e * a[0], a[1], a[2]], reach), UPPER, FORE, pole);
    o[`${d}H`] = spine(B); o[`${d}E`] = spine(E);
    o[`${d}T`] = add(o.hips, turn([e * 0.09, -0.02 + e * Math.sin(q.hip * RAD) * 0.09, 0], 0, 0, yaw));
    const f: V3 = left ? [q.lx, q.ly, q.lz] : [q.rx, q.ry, q.rz], up = Math.max(0, -f[1] * PT);
    // Where the feet are is said in the body's own directions, less the part of a small turn that they don't follow
    const F = turn([f[0] * PT, 0, f[2] * PT], 0, 0, big);
    const [A2, K] = joint(o[`${d}T`], [F[0], ANKLE + up, F[2]], THIGH, SHIN, turn([e * 0.22, 0, 1], 0, 0, yaw));
    o[`${d}F`] = A2; o[`${d}K`] = K;
    const toe = add(A2, turn([e * 0.045, -0.055 - Math.min(0.06, up * 0.5), 0.13], 0, 0, big + (off * RAD - big) * 0.4));
    toe[1] = Math.max(0.03, toe[1]);
    o[`${d}O`] = toe;
  }
  return o;
}

const cube = (a: number, b: number, c: number, d: number, u: number) => b + 0.5 * u * (c - a + u * (2 * a - 5 * b + 4 * c - d + u * (3 * (b - c) + d - a)));
const J = JOINTS.length;
/** One of your own moves at any moment. Beyond its ends it holds still. */
export function clipAt(c: Clip, beat: number, flip: boolean): Body {
  const count = c.data.length / (J * 3), f = cl(beat * N, 0, count - 1), i = Math.floor(f), u = f - i;
  const at = [i - 1, i, i + 1, i + 2].map((k) => cl(k, 0, count - 1) * J * 3), o = {} as Body;
  JOINTS.forEach((n, j) => { o[n] = [0, 1, 2].map((k) => cube(...(at.map((a) => c.data[a + j * 3 + k]!) as [number, number, number, number]), u) / 1000) as V3; });
  return flip ? mirror(o) : o;
}
export function mirror(o: Body): Body {
  const m = {} as Body;
  for (const n of JOINTS) {
    const from = (/^[lr][A-Z]$/.test(n) ? (n[0] === 'l' ? 'r' : 'l') + n[1] : n) as Joint;
    m[n] = [-o[from][0], o[from][1], o[from][2]];
  }
  return m;
}
export const blend = (a: Body, b: Body, u: number): Body => { const o = {} as Body; for (const n of JOINTS) o[n] = mix(a[n], b[n], u); return o; };

export const builtIn = (name: string): Move | undefined => MOVES.find((m) => m.name === name);
type Source = { move: Move; flip: boolean } | { clip: Clip; flip: boolean };
const source = (d: Dance, s: number, clips: Clip[]): Source => {
  const t = d.turns[s]!, clip = clips.find((c) => c.id === t.move);
  return clip ? { clip, flip: t.flip } : { move: builtIn(t.move) ?? MOVES[0]!, flip: t.flip };
};
/** The starting dance at any beat, before anybody's fingers: one move after another, the last into the first. */
export function base(d: Dance, t: number, clips: Clip[]): Body {
  const b = mod(t, d.turns.length * LEN), s = Math.floor(b / LEN), at = b - s * LEN, a = source(d, s, clips);
  const one = (x: Source, beat: number) => ('move' in x ? stand(moment(x.move, beat, x.flip)) : clipAt(x.clip, beat, x.flip));
  if (at < LEN - JOIN) return one(a, at);
  const n = source(d, (s + 1) % d.turns.length, clips), u = smooth((at - LEN + JOIN) / JOIN);
  if ('move' in a && 'move' in n) return stand(between(moment(a.move, at, a.flip), moment(n.move, at - LEN, n.flip), u));
  return blend(one(a, at), one(n, at - LEN), u);
}
export type Rest = Record<'lF' | 'rF' | 'lH' | 'rH', V3>;
/** Where hands and feet are on average, so a steered one can calm down around it. */
export function restOf(d: Dance, clips: Clip[]): Rest {
  const o: Rest = { lF: [0, 0, 0], rF: [0, 0, 0], lH: [0, 0, 0], rH: [0, 0, 0] }, n = d.turns.length * 16;
  for (let i = 0; i < n; i++) { const b = base(d, i / 2, clips); for (const k of ['lF', 'rF', 'lH', 'rH'] as const) o[k] = add(o[k], b[k], 1 / n); }
  return o;
}

/** A remembered change at any moment, smooth between its numbers. cell picks where each number is read from. */
export function read(t: number, cells: number, cell: (k: number) => Int16Array | undefined): V3 {
  const f = mod(t * N, cells), i = Math.floor(f), u = f - i;
  const c = [-1, 0, 1, 2].map((k) => [cell(k), mod(i + k, cells) * 3] as const);
  return [0, 1, 2].map((k) => cube(...(c.map(([a, p]) => (a ? a[p + k]! : 0)) as [number, number, number, number]), u) / 1000) as V3;
}
export const changeOf = (on: Changes, d: Dance, who: number, k: PartKey, t: number): V3 => {
  const a = on[who]?.[k];
  return a ? read(t, cellsOf(d), () => a) : [0, 0, 0];
};

/** Swings v the shortest way from direction a to direction b. */
const swing = (v: V3, a: V3, b: V3): V3 => { const c = dot(a, b), w = cross(a, b), k = 1 / Math.max(0.02, 1 + c); return add(add(mul(v, c), cross(w, v)), w, dot(w, v) * k); };
/** Shoulder to hand or hip to foot. A0, M0 and B0 are where the dance had the joints: the elbow or knee keeps its side,
 *  carried round by the shortest way, so it never snaps over. w is how much of this to use. */
function bend(A: V3, B: V3, l1: number, l2: number, A0: V3, M0: V3, B0: V3, leg: boolean, side: number, w: number): [V3, V3] {
  let v = sub(B, A), n = len(v);
  const near = Math.abs(l1 - l2) + 0.2, far = (l1 + l2) * 0.985;
  if (n < near) { v = add(v, leg ? [0, -0.5, 0.8] : [side * 0.35, 0.1, 0.93], near * sm(1 - n / near)); n = len(v) || 1; }
  const low = Math.abs(l1 - l2) + 0.06;
  let m = n < low ? low : n;
  if (m > far * 0.9) m = far * (1 - 0.1 * Math.exp(-(m / far - 0.9) / 0.1));
  v = mul(v, m / n); n = m;
  const dir = mul(v, 1 / n), b = add(A, v), ref: V3 = leg ? [0, -1, 0] : nrm([side * 0.6, 0.4, 1]);
  const d0 = nrm(sub(B0, A0)), off = sub(M0, A0);
  let p = add(off, d0, -dot(off, d0));
  const down: V3 = [0, -1, -0.35], plain: V3 = leg ? [0, 0, 1] : nrm(add(down, ref, -dot(down, ref)));
  p = add(swing(p, d0, ref), plain, 0.06);
  p = mix(p, plain, sm((-dot(d0, ref) - 0.3) / 0.5));
  p = swing(p, ref, dir);
  p = nrm(add(p, dir, -dot(p, dir)));
  const along = (l1 * l1 - l2 * l2 + n * n) / (2 * n), up = Math.sqrt(Math.max(0, l1 * l1 - along * along)), mid = add(add(A, dir, along), p, up);
  return [mix(add(B0, sub(A, A0)), b, w), mix(add(M0, sub(A, A0)), mid, w)];
}

const TOP: Joint[] = ['chest', 'upper', 'neck', 'head', 'lS', 'lE', 'lH', 'rS', 'rE', 'rH'];
/** The starting dance q with everything your fingers added at beat t. */
export function steered(q: Body, R: Rest, G: (k: PartKey) => V3, t: number): Body {
  const o: Body = { ...q }, L = (a: Joint, c: Joint) => len(sub(q[a], q[c]));
  const leg = { l: G('lLeg'), r: G('rLeg') }, arm = { l: G('lArm'), r: G('rArm') }, toe = { l: G('lFoot'), r: G('rFoot') }, body = G('body'), head = G('head');
  // Body: leans, bends and twists from the hips; the lower back goes half the way
  if (len(body) > 0.001) {
    const [a, b, c] = body;
    for (const n of TOP) { const k = n === 'chest' ? 0.5 : 1; o[n] = add(o.hips, turn(sub(q[n], q.hips), a * k, b * k, c * k)); }
    o.face = turn(q.face, a * 0.6, b * 0.6, c);
  }
  if (len(head) > 0.001) { o.head = add(o.neck, turn(sub(o.head, o.neck), head[2], head[1], 0)); o.face = turn(o.face, head[2], head[1], head[0]); }
  // Legs. One finger up lifts that leg. Both up: they hop on the beat, so nobody ever hangs in the air
  const up = { l: Math.max(0, leg.l[1]), r: Math.max(0, leg.r[1]) }, dn = { l: Math.max(0, -leg.l[1]), r: Math.max(0, -leg.r[1]) }, both = Math.min(up.l, up.r);
  const all = len(leg.l) + len(leg.r) + len(toe.l) + len(toe.r), moved = all > 0.001;
  if (moved) {
    const hop = Math.abs(Math.sin(Math.PI * t)) * Math.min(0.3, both * 0.7), ft = {} as Record<'l' | 'r', V3>;
    const B: V3 = [(leg.l[0] + leg.r[0]) * 0.3, -Math.min(0.36, (dn.l + dn.r) * 0.32), 0];
    for (const s of SIDES) {
      const F = `${s}F` as const, k = 0.6 * sm(len(leg[s]) / 0.4), lift = up[s] - both, f = mix(q[F], [R[F][0], Math.min(R[F][1], 0.12), R[F][2]], k);
      ft[s] = [f[0] + leg[s][0], Math.max(ANKLE, f[1] + lift + Math.max(0, toe[s][1]) * 0.09), f[2] + dn[s] * 0.4 + sm(lift / 0.45) * 0.24];
    }
    let y = B[1];
    for (const s of SIDES) {
      const h = q[`${s}T`], l = (L(`${s}T`, `${s}K`) + L(`${s}K`, `${s}F`)) * 0.97, dx = Math.hypot(h[0] + B[0] - ft[s][0], h[2] - ft[s][2]), w = 1 - sm((ft[s][1] - 0.12) / 0.2);
      y = Math.min(y, y + w * (Math.max(-0.42, ft[s][1] + Math.sqrt(Math.max(0.05, l * l - dx * dx)) - h[1]) - y));
    }
    B[1] = y + hop;
    for (const n of JOINTS) if (!/^[lr][KFO]$|face/.test(n)) o[n] = add(o[n], B);
    for (const s of SIDES) {
      ft[s][1] += hop;
      const T = `${s}T` as const, K = `${s}K` as const, F = `${s}F` as const, O = `${s}O` as const;
      [o[F], o[K]] = bend(o[T], ft[s], L(T, K), L(K, F), q[T], q[K], q[F], true, 1, 1);
      let v = mix(sub(q[O], q[F]), [sign[s] * 0.03, -0.05, 0.12], sm((o[F][1] - 0.25) / 0.3) * sm(len(leg[s]) / 0.15));
      if (len(toe[s]) > 0.001) {
        const c = Math.cos(toe[s][0]), n = Math.sin(toe[s][0]);
        v = [v[0] * c + v[2] * n, v[1] - Math.max(0, toe[s][1]) * 0.09 + Math.max(0, -toe[s][1]) * 0.1, v[2] * c - v[0] * n];
      }
      o[O] = add(o[F], v);
      if (o[O][1] < 0.03) o[O] = [o[O][0], 0.03, o[O][2]];
    }
  }
  for (const s of SIDES) {
    const S = `${s}S` as const, E = `${s}E` as const, Hn = `${s}H` as const, a = arm[s], n = len(a);
    let H = o[Hn];
    if (n > 0.001) H = add(mix(H, add(o[S], sub(R[Hn], q[S])), 0.5 * sm(n / 0.5)), a);
    // A steered hand doesn't swing far behind the back, where the elbow would have to snap over
    const x = H[2] - o[S][2] + 0.08;
    H = [H[0], H[1], H[2] + (0.07 * Math.log(1 + Math.exp(cl(x / 0.07, -30, 30))) - Math.min(30 * 0.07, x)) * sm(n / 0.12)];
    // Hands go in front of the body and the face, never through them
    const was = H[2];
    if (n > 0.001 || len(head) > 0.001) for (const [p, r] of [[add(o.head, [0, 0.09, 0]), 0.2], [o.upper, 0.17]] as const)
      H = [H[0], H[1], H[2] + Math.max(0, p[2] + 0.24 - H[2]) * sm((r - Math.hypot(H[0] - p[0], H[1] - p[1])) / 0.12)];
    const w = sm((n + Math.abs(H[2] - was)) / 0.06);
    if (w) [o[Hn], o[E]] = bend(o[S], H, L(S, E), L(E, Hn), o[S], o[E], o[Hn], false, sign[s], w);
  }
  if (moved) { const w = sm(all / 0.06); if (w < 1) for (const n of JOINTS) if (/^[lr][KFOT]$|hips/.test(n)) o[n] = mix(q[n], o[n], w); }
  return o;
}
