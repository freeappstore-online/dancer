// BVH, the plain motion file that Blender, Maya, Unreal, Unity and most other 3D tools read.
import { add, len, mix, sub } from '../engine/body';
import type { Body, V3 } from '../engine/dance';
import { type Points, type Traced, settleOn } from '../engine/trace';

type M3 = [V3, V3, V3]; // rows
const dot = (a: V3, b: V3) => a[0] * b[0] + a[1] * b[1] + a[2] * b[2];
const cross = (a: V3, b: V3): V3 => [a[1] * b[2] - a[2] * b[1], a[2] * b[0] - a[0] * b[2], a[0] * b[1] - a[1] * b[0]];
const unit = (a: V3): V3 => { const l = len(a) || 1; return [a[0] / l, a[1] / l, a[2] / l]; };
const ONE: M3 = [[1, 0, 0], [0, 1, 0], [0, 0, 1]];
const flip = (m: M3): M3 => [0, 1, 2].map((r) => [0, 1, 2].map((c) => m[c]![r]!)) as M3;
const on = (m: M3, v: V3): V3 => [dot(m[0], v), dot(m[1], v), dot(m[2], v)];
const times = (a: M3, b: M3): M3 => { const t = flip(b); return a.map((r) => t.map((c) => dot(r, c))) as M3; };
/** Turned round an axis of length one, by an angle given as its cosine and sine. */
const round = (k: V3, c: number, s: number): M3 => {
  const t = 1 - c, [x, y, z] = k;
  return [[t * x * x + c, t * x * y - s * z, t * x * z + s * y], [t * x * y + s * z, t * y * y + c, t * y * z - s * x], [t * x * z - s * y, t * y * z + s * x, t * z * z + c]];
};
/** The shortest turn that brings direction a to direction b. */
const swing = (a: V3, b: V3): M3 => {
  const w = cross(a, b), s = len(w), c = dot(a, b);
  if (s > 1e-6) return round(unit(w), c, s);
  return c > 0 ? ONE : round(unit(cross(a, Math.abs(a[0]) < 0.9 ? [1, 0, 0] : [0, 1, 0])), -1, 0);
};
/** Axes with y along up and x as near as can be to side. */
const frame = (up: V3, side: V3): M3 => { const y = unit(up), x = unit(add(side, y, -dot(side, y))); return flip([x, y, cross(x, y)]); };

// ---- Writing ----
type Bone = { n: string; up: string | null; at: V3; end?: V3 };
const T = [0.09, -0.02, 0] as V3;
// Left and right are the dancer's own, and the names are the ones that Mixamo made common. In centimetres, arms out.
const side = (n: 'Left' | 'Right', e: number): Bone[] => [
  { n: `${n}Arm`, up: 'Spine1', at: [16.5 * e, 2, 0] }, { n: `${n}ForeArm`, up: `${n}Arm`, at: [27 * e, 0, 0] }, { n: `${n}Hand`, up: `${n}ForeArm`, at: [25 * e, 0, 0], end: [9 * e, 0, 0] },
  { n: `${n}UpLeg`, up: 'Hips', at: [T[0] * 100 * e, T[1] * 100, 0] }, { n: `${n}Leg`, up: `${n}UpLeg`, at: [0, -44, 0] }, { n: `${n}Foot`, up: `${n}Leg`, at: [0, -43, 0] }, { n: `${n}ToeBase`, up: `${n}Foot`, at: [0, -5.5, 13.5], end: [0, 0, 5] },
];
const BONES: Bone[] = [
  { n: 'Hips', up: null, at: [0, 0, 0] }, { n: 'Spine', up: 'Hips', at: [0, 3, 0] }, { n: 'Spine1', up: 'Spine', at: [0, 37, 0] },
  { n: 'Neck', up: 'Spine1', at: [0, 10, 0] }, { n: 'Head', up: 'Neck', at: [0, 11, 0], end: [0, 12, 0] }, ...side('Left', 1), ...side('Right', -1),
];
const kids = (n: string | null) => BONES.filter((b) => b.up === n);

/** How every bone is turned in the room. Each one is aimed from where it really ends up, so nothing drifts. */
function turns(b: Body): Record<string, M3> {
  const R: Record<string, M3> = {}, at: Record<string, V3> = {}, bone = Object.fromEntries(BONES.map((x) => [x.n, x]));
  const put = (n: string, m: (from: V3, parent: M3) => M3) => {
    const o = bone[n]!, up = o.up ? R[o.up]! : ONE;
    at[n] = o.up ? add(at[o.up]!, on(up, o.at), 0.01) : b.hips;
    R[n] = m(at[n], up);
  };
  /** Aims the part of bone n that leads to next, at where that joint is. */
  const aim = (n: string, next: V3, to: V3) => put(n, (from, up) => times(swing(unit(on(up, next)), unit(sub(to, from))), up));
  const hipLine = sub(b.rT, b.lT), shoulders = sub(b.rS, b.lS);
  put('Hips', () => { const x = unit(hipLine), y = sub(b.upper, b.hips), z = unit(cross(x, unit(y))); return flip([x, cross(z, x), z]); });
  put('Spine', (from) => frame(sub(b.upper, from), mix(unit(hipLine), unit(shoulders), 0.5)));
  put('Spine1', () => frame(sub(b.neck, b.upper), shoulders));
  aim('Neck', [0, 1, 0], b.head);
  put('Head', () => { const z = unit(b.face), up = sub(b.head, b.neck), x = unit(cross(up, z)); return flip([x, cross(z, x), z]); });
  for (const [n, s, e] of [['Left', 'r', 1], ['Right', 'l', -1]] as const) {
    aim(`${n}Arm`, [e, 0, 0], b[`${s}E`]); aim(`${n}ForeArm`, [e, 0, 0], b[`${s}H`]); put(`${n}Hand`, (_, up) => up);
    aim(`${n}UpLeg`, [0, -1, 0], b[`${s}K`]); aim(`${n}Leg`, [0, -1, 0], b[`${s}F`]); aim(`${n}Foot`, unit([0, -5.5, 13.5]), b[`${s}O`]); put(`${n}ToeBase`, (_, up) => up);
  }
  return R;
}
const DEG = 180 / Math.PI;
/** Writes a body over time as a BVH file. */
export function toBvh(body: (t: number) => Body, seconds: number, fps = 30): string {
  const tree = (n: Bone, d: number): string => {
    const s = '\t'.repeat(d), f = (v: V3) => v.map((x) => x.toFixed(4)).join(' ');
    const inside = [...kids(n.n).map((k) => tree(k, d + 1)), ...(n.end ? [`${s}\tEnd Site\n${s}\t{\n${s}\t\tOFFSET ${f(n.end)}\n${s}\t}\n`] : [])].join('');
    return `${s}${n.up ? 'JOINT' : 'ROOT'} ${n.n}\n${s}{\n${s}\tOFFSET ${f(n.at)}\n${s}\tCHANNELS ${n.up ? '3' : '6 Xposition Yposition Zposition'} Zrotation Xrotation Yrotation\n${inside}${s}}\n`;
  };
  const order: Bone[] = [], walk = (n: Bone) => { order.push(n); kids(n.n).forEach(walk); };
  walk(BONES[0]!);
  const frames = Math.max(2, Math.round(seconds * fps) + 1), was: Record<string, V3> = {}, rows: string[] = [];
  for (let i = 0; i < frames; i++) {
    const b = body(i / fps), R = turns(b), row = b.hips.map((v) => (v * 100).toFixed(4));
    for (const o of order) {
      const m = o.up ? times(flip(R[o.up]!), R[o.n]!) : R[o.n]!, x = Math.asin(Math.max(-1, Math.min(1, m[2][1])));
      let e: V3 = [Math.atan2(-m[0][1], m[1][1]) * DEG, x * DEG, Math.atan2(-m[2][0], m[2][2]) * DEG];
      // Angles run on past 180 instead of jumping, because some tools draw straight lines between frames
      const p = was[o.n];
      if (p) e = e.map((v, k) => v - 360 * Math.round((v - p[k]!) / 360)) as V3;
      was[o.n] = e;
      row.push(...e.map((v) => v.toFixed(4)));
    }
    rows.push(row.join(' '));
  }
  return `HIERARCHY\n${tree(BONES[0]!, 0)}MOTION\nFrames: ${frames}\nFrame Time: ${(1 / fps).toFixed(7)}\n${rows.join('\n')}\n`;
}

// ---- Reading ----
type Node = { n: string; up: number; at: V3; ch: string[] };
const WANT: [keyof Points | 'neck' | 'head', RegExp][] = [
  ['lT', /^(right|r)(upleg|upperleg|thigh|hip|hipjoint|femur)$/], ['lK', /^(right|r)(leg|lowleg|lowerleg|shin|knee|calf|tibia)$/], ['lF', /^(right|r)(foot|ankle)$/], ['lO', /^(right|r)(toebase|toe|toes|ball)$/],
  ['rT', /^(left|l)(upleg|upperleg|thigh|hip|hipjoint|femur)$/], ['rK', /^(left|l)(leg|lowleg|lowerleg|shin|knee|calf|tibia)$/], ['rF', /^(left|l)(foot|ankle)$/], ['rO', /^(left|l)(toebase|toe|toes|ball)$/],
  ['lS', /^(right|r)(arm|uparm|upperarm|shldr|humerus)$/], ['lE', /^(right|r)(forearm|lowarm|lowerarm|elbow|radius)$/], ['lH', /^(right|r)(hand|wrist)$/],
  ['rS', /^(left|l)(arm|uparm|upperarm|shldr|humerus)$/], ['rE', /^(left|l)(forearm|lowarm|lowerarm|elbow|radius)$/], ['rH', /^(left|l)(hand|wrist)$/],
  ['neck', /^neck\d*$/], ['head', /^head$/],
];
/** Reads a motion file by the usual joint names. Gives nothing when it isn't one, or when it isn't a person. */
export function fromBvh(text: string): Traced | null {
  const w = text.split(/\s+/).filter(Boolean), nodes: Node[] = [], stack: number[] = [];
  let i = w[0] === 'HIERARCHY' ? 1 : w.length;
  for (let end = false; i < w.length && w[i] !== 'MOTION'; i++) {
    const k = w[i];
    if (k === 'ROOT' || k === 'JOINT') { nodes.push({ n: w[++i]!.replace(/^.*[:|]/, '').replace(/[^a-z0-9]/gi, '').toLowerCase().replace(/^(mixamorig\d*|bip\d*)/, ''), up: stack[stack.length - 1] ?? -1, at: [0, 0, 0], ch: [] }); end = false; }
    else if (k === 'End') { nodes.push({ n: `${nodes[stack[stack.length - 1]!]?.n} end`, up: stack[stack.length - 1] ?? -1, at: [0, 0, 0], ch: [] }); i++; end = true; }
    else if (k === '{') stack.push(nodes.length - 1);
    else if (k === '}') stack.pop();
    else if (k === 'OFFSET') { nodes[nodes.length - 1]!.at = [+w[i + 1]!, +w[i + 2]!, +w[i + 3]!]; i += 3; }
    else if (k === 'CHANNELS' && !end) { const c = +w[i + 1]!; nodes[nodes.length - 1]!.ch = w.slice(i + 2, i + 2 + c); i += 1 + c; }
  }
  const total = +w[i + 2]!, step = +w[i + 5]!, wide = nodes.reduce((s, n) => s + n.ch.length, 0), from = i + 6;
  if (w[i] !== 'MOTION' || !(total > 1) || !(step > 0) || w.length < from + total * wide) return null;
  const find = (re: RegExp) => nodes.findIndex((n) => re.test(n.n)), has = {} as Record<string, number>;
  for (const [n, re] of WANT) has[n] = find(re);
  // Files that call the shoulder joint LeftShoulder have no LeftArm. Files without toes end the foot instead
  for (const [k, s, long] of [['l', 'r', 'right'], ['r', 'l', 'left']] as const) {
    if (has[`${k}S`]! < 0) has[`${k}S`] = find(new RegExp(`^(${long}|${s})(shoulder|collar)$`));
    if (has[`${k}O`]! < 0) has[`${k}O`] = nodes.findIndex((n) => n.up === has[`${k}F`]);
  }
  if (has.head! < 0) has.head = nodes.findIndex((n) => n.up === has.neck);
  if (['lT', 'lK', 'lF', 'rT', 'rK', 'rF', 'lS', 'lE', 'lH', 'rS', 'rE', 'rH', 'lO', 'rO', 'head'].some((n) => has[n]! < 0)) return null;
  // At rest the feet show which way the person faces
  const still: V3[] = [];
  for (const n of nodes) still.push(n.up < 0 ? n.at : add(still[n.up]!, n.at));
  const restSide = sub(still[has.rT!]!, still[has.lT!]!), tall = len(sub(still[has.head!]!, still[has.lF!]!)) || 1, ahead = unit(cross(restSide, [0, 1, 0]));
  const every = Math.max(1, Math.round(1 / 30 / step)), at: number[] = [], seen: Points[] = [];
  for (let f = 0; f < total && f * step <= 70; f += every) {
    const P: V3[] = [], R: M3[] = [];
    let p = from + f * wide;
    for (const n of nodes) {
      let m = ONE, o = n.at;
      for (const c of n.ch) {
        const v = +w[p++]!, a = v / DEG, q = Math.cos(a), s = Math.sin(a), axis = 'XYZ'.indexOf(c[0]!);
        if (/position/i.test(c)) { if (n.up < 0) o = o.map((x, k) => (k === axis ? v : x)) as V3; } else m = times(m, round([+(axis === 0), +(axis === 1), +(axis === 2)], q, s));
      }
      const up = n.up < 0 ? ONE : R[n.up]!;
      P.push(n.up < 0 ? o : add(P[n.up]!, on(up, o))); R.push(times(up, m));
    }
    if (P.some((v) => !v.every(Number.isFinite))) return null;
    const at1 = (n: string) => P[has[n]!]!, q = {} as Points, k = 1.6 / tall;
    for (const [n] of WANT) if (n !== 'neck' && n !== 'head') { const v = at1(n); q[n] = [v[0] * k, v[1] * k, v[2] * k]; }
    const head = R[has.head!]!;
    const h0 = at1('head'), up = unit(on(head, [0, 1, 0])), h = add([h0[0] * k, h0[1] * k, h0[2] * k], up, 0.07);
    q.le = q.re = h; q.nose = add(h, on(head, ahead), 0.1);
    at.push(f * step); seen.push(q);
  }
  if (seen.length < 2) return null;
  // A person who faces another way most of the time is turned to face us, by quarter turns so that a slant stays one
  const way = seen.reduce((o, q) => add(o, unit(sub(q.rT, q.lT))), [0, 0, 0] as V3);
  const a = Math.hypot(way[0], way[2]) < seen.length / 2 ? 0 : (Math.round((Math.atan2(way[2], way[0]) * 2) / Math.PI) * Math.PI) / 2;
  const turn = round([0, 1, 0], Math.cos(a), Math.sin(a));
  for (const q of seen) for (const n of Object.keys(q) as (keyof Points)[]) q[n] = on(turn, q[n]);
  return settleOn(at, seen);
}
