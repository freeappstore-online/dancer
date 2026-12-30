// The starting choreography, written the way dancers learn it: where the feet step,
// what the hands hit, and a body that carries both. Every move is eight counts.

export type Feel = 'cute' | 'power' | 'cool' | 'elegant';

/** One moment of a move. Angles in degrees, feet and hips in points (a leg is 320), hands in arm lengths. l is the left of the screen. */
export type Pose = {
  x: number; y: number; lean: number; twist: number; bow: number; hip: number; yaw: number;
  nod: number; look: number; tip: number;
  lo: number; lu: number; lt: number; le: number;
  ro: number; ru: number; rt: number; re: number;
  lx: number; ly: number; lz: number; rx: number; ry: number; rz: number;
};
const REST: Pose = {
  x: 0, y: 0, lean: 0, twist: 0, bow: 0, hip: 0, yaw: 0, nod: 0, look: 0, tip: 0,
  lo: 0.24, lu: -0.88, lt: 0.14, le: 0.35, ro: 0.24, ru: -0.88, rt: 0.14, re: 0.35,
  lx: 0, ly: 0, lz: 0, rx: 0, ry: 0, rz: 0,
};

type Hand = [number, number, number, number];
/** Where hands go: out to the side, up, forward, and how high the elbow is held. */
const HANDS: Record<string, Hand> = {
  dn: [0.24, -0.88, 0.14, 0.35], rl: [0.3, -0.58, 0.46, 0.4], hip: [0.1, -0.64, 0.14, 1], pkt: [0.16, -0.76, 0.12, 0.7],
  hrt: [-0.3, -0.16, 0.44, 0.55], out: [0.84, 0.1, 0.34, 0.6], lo: [0.72, -0.6, 0.2, 0.5], hi: [0.56, 0.72, 0.24, 0.85],
  up: [0.26, 0.93, 0.14, 0.9], fw: [0.12, -0.02, 0.94, 0.4], fwd: [0.4, 0.14, 0.84, 0.5], fwl: [0.2, -0.42, 0.78, 0.4],
  xl: [-0.4, -0.6, 0.5, 0.5], x: [-0.46, -0.1, 0.56, 0.8], bar: [-0.24, -0.08, 0.46, 1], box: [0.16, -0.12, 0.52, 0.35],
  fist: [0.16, -0.4, 0.34, 0.55], flex: [0.42, 0.3, 0.46, 0.72], elb: [0.24, -0.5, 0.04, 0.42], swg: [0.5, -0.5, 0.5, 0.6],
  bk: [0.34, -0.72, -0.34, 0.6], chk: [0.2, 0.18, 0.3, 0.4], sd: [0.56, -0.08, 0.44, 0.9],
};
const BODY: Record<string, keyof Pose> = { n: 'nod', l: 'lean', t: 'twist', b: 'bow', a: 'yaw', k: 'look', i: 'tip', h: 'hip', y: 'y' };

type Key = { t: number; q: Pose };
/** "left hand, right hand, then anything else": n8 tilts the head, t-20 turns the chest. */
function shape(text: string, t: number): Key {
  const [l, r, ...rest] = text.trim().split(/\s+/);
  const q: Pose = { ...REST };
  [q.lo, q.lu, q.lt, q.le] = HANDS[l!]!;
  [q.ro, q.ru, q.rt, q.re] = HANDS[r!]!;
  for (const v of rest) q[BODY[v[0]!]!] += Number(v.slice(1));
  return { t, q };
}
/** Counts are split by "/", the "and" between two counts by "&", and a dot holds what is there. */
const shapes = (text: string): Key[] =>
  text.split('/').flatMap((c, i) => c.split('&').flatMap((v, j) => (v.trim() === '.' ? [] : [shape(v, i + j / 2)])));

/** A step: when it lands, which foot, where to, how high it ends, and whether it takes the weight or only touches. */
type Step = { t: number; r: boolean; x: number; z: number; w: number; h: number; s: boolean };
const stepsOf = (text: string): Step[] =>
  text.trim().split(/\s+/).map((v) => {
    const m = /^([\d.]+)([LR])(-?\d+),(-?\d+)(?:\^(\d+))?([!~]*)$/.exec(v)!;
    const h = m[5], e = m[6]!;
    return { t: +m[1]!, r: m[2] === 'R', x: +m[3]!, z: +m[4]!, h: +(h ?? 0), s: e.includes('~'), w: e.includes('!') || h ? 0 : 1 };
  });

export type Move = { name: string; feel: Feel; walk: Step[]; keys: Key[]; give: number; rate: number; low: number; jumps: [number, number][] };
const M = (name: string, feel: Feel, body: string, walk: string, text: string): Move => {
  const [give, rate, low, ...j] = body.split(' ');
  return {
    name, feel, give: +give!, rate: +rate!, low: +low!,
    jumps: j.map((v) => v.split('^').map(Number) as [number, number]), walk: stepsOf(walk), keys: shapes(text),
  };
};

export const MOVES: Move[] = [
  M('Halo', 'cute', '10 1 4 1^30 3^30 5^34 7^34',
    '0R95,0 1L70,40^150 2L-95,0 3R-70,40^150 4R40,60 5L20,90^150 6L-40,-20 7R-20,50^150',
    'lo lo b4 / hi hi n8 i-6 / lo lo b4 / hi hi n-8 i-6 / rl rl / out up l5 k8 / rl rl / up out l-5 k-8'),
  M('Northstar', 'power', '4 0.5 4',
    '0R185,0 0L-75,0 2R40,0 2.5L-40,0 3L-185,0 4L-50,0 4.4R30,170 6R40,0 7L-50,-150',
    'fist hi l12 k14 y22 a14 / . / fist fist / hi fist l-12 k-14 y22 a-14 / fist fist y34 b10 / fw fist y38 / elb elb / lo up b8 y26 i-6'),
  M('Undertow', 'elegant', '6 0.5 12',
    '0R150,0~ 1.4L90,-20!~ 2.4L50,-150!~ 3.4L-40,-130!~ 4L-150,0~ 5.4R-90,-20!~ 6.4R-50,-150!~ 7.4R40,-130!~',
    'lo out l8 k14 / hrt swg b4 / rl out l-6 b12 y20 / out out i-4 y16 / out lo l-8 k-14 / swg hrt b4 / out rl l6 b12 y20 / out out i-4 y16'),
  M('Dimple', 'cute', '10 2 2',
    '0R14,150! 1R26,0 1.5L-30,-150^150 2L-24,0 3R40,215^150 4R26,0 4.5L-14,150! 5L-26,0 5.5R30,-150^150 6R24,0 7L-40,215^150',
    'hip fwd n8 / fwd hip n-8 / hip hip t14 / fwl lo b-4 i-6 / fwd hip n-8 / hip fwd n8 / hip hip t-14 / lo fwl b-4 i-6'),
  M('Orbit', 'elegant', '3 1 2',
    '0R150,0 1L60,-40 2R80,0 2.7L70,30^170 4.6L-30,20 5.5R20,120!~ 6.4R120,0!~ 7.4R60,-110!~',
    'out rl k12 l6 / hrt hrt b6 / out out / hrt hrt a120 y-6 / hi hi a260 y-6 / out out a360 / lo hi a360 l8 k14 / out lo a360 l4'),
  M('Quake', 'power', '8 1 6 3.68^34 5.68^40',
    '0.45R70,80^215 1R105,20 1.45L-70,80^215 2L-105,20 2.45R70,80^215 3R60,0 3.2L-60,0 4R135,0 4L-135,0 6R26,0 6L-26,0 6.45L-70,80^215 7L-80,20',
    'elb fist b-4 / fist elb b10 / elb fist b10 / fist elb b10 / flex flex y20 / flex flex l8 y26 / fw fw b8 / hip fist l-8 k-12'),
  M('Ricochet', 'cool', '10 2 10',
    '0R24,105 0L-24,-130~ 0.5L-24,30^185 1L-24,105 1R24,-130~ 1.5R24,30^185 2R24,105 2L-24,-130~ 2.5L-24,30^185 3L-24,105 3R24,-130~ 3.5R24,30^185 4R24,105 4L-24,-130~ 4.5L-24,30^185 5L-24,105 5R24,-130~ 5.5R24,30^185 6R24,105 6L-24,-130~ 6.5L-24,30^185 7L-24,105 7R24,-130~ 7.5R24,30^185',
    'elb fw a52 / fw elb a52 / elb fw a52 / fw elb a52 / fw elb a-52 / elb fw a-52 / fw elb a-52 / elb fw a-52'),
  M('Glide', 'cool', '0 0 6',
    '0R24,-110~ 0.1L-24,40!~ 1L-24,-110~ 1.1R24,40!~ 2R24,-110~ 2.1L-24,40!~ 3L-24,-110~ 3.1R24,40!~ 4R170,0~ 5.2L110,0~ 6L-90,0~ 7.2R-40,0~',
    'pkt swg a78 b6 / swg pkt a78 b6 / pkt swg a78 b6 / swg pkt a78 b6 k-30 / out pkt a0 l12 k12 / pkt pkt a0 / pkt out l-12 k-12 / pkt fwl b6'),
  M('Lockstep', 'power', '4 1 0',
    '0R24,10 1L-24,235^110 2L-24,10 3R24,235^110 4R24,10 5L-24,235^110 6L-24,10 7R24,235^110 7.6R24,10',
    'bar bar / swg bk / bar bar a90 / bk swg a90 / bar bar a180 / swg bk a180 / bar bar a270 / bk swg a270'),
  M('Snapshot', 'cute', '6 1 4 0.7^34 1.7^34 2.7^34 6.7^20 7.7^30',
    '0R-30,30 0L30,-20 1R75,0 1L-75,0 2R-30,-20 2L30,30 3R75,0 3L-75,0 4R90,0 5L110,-120^150 6.5L-90,0 7R-110,-120^150',
    'box box b6 / hi hi i-6 / box box b6 / hi hi i-6 / hip out l6 / hip fwd l12 k8 n8 / out out / fwd hip l-12 k-8 n-8'),
  M('Liftoff', 'power', '2 0.5 0 1.62^60 3.7^20',
    '0R55,0 0L-55,0 2R80,0 2L-80,0 4R20,0 4L-40,0 5R250,10^150 6L-20,0 6.5R40,0 7L-250,10^150',
    'bk bk y62 b30 / bk bk y66 b34 / hi hi y10 i-8 / fist fist y14 / x x b6 / fw elb l-20 k14 / x x b6 / elb fw l20 k-14'),
  M('Brushstroke', 'elegant', '3 0.5 6',
    '0R70,0 1L110,-55 2R190,0 3L130,-230^100 4.4L60,0 5R20,55 6L-90,0 7R-40,-230^100',
    'xl lo l5 / lo xl b4 / out out / fwd hi b30 i-14 / xl lo l-5 / lo xl b4 / out out / hi fwd b30 i-14'),
  M('Ripple', 'cool', '0 0 30',
    '0R95,0 0.2L-95,0 4R95,0 4.2L-50,60!~ 5.2L-150,70!~ 6L-60,0 6.4R70,0 7.4R40,60!~',
    'out swg a50 b-8 y0 / swg swg a50 b26 y18 / swg out a-50 b-8 y0 / swg swg a-50 b26 y18 / rl hip b-6 l8 / out hip l12 k-10 / hip rl b18 y12 / hip fwl b-6 l-6 k10'),
  M('Kickback', 'power', '6 1 4 7.1^30',
    '0R40,235^120 1R30,-90 1.5L-30,0 2R60,20 3L-40,235^120 4L-30,-90 4.5R30,0 5L-40,10 5.5R40,20 6L-30,-10 6.5R30,10 7.5R110,0 7.5L-110,0',
    'elb out b-6 / fist fist b16 y10 / fw elb / out elb b-6 / fist fist b16 y10 / x x a0 / x x a180 / hi lo a360'),
  M('Spotlight', 'elegant', '4 0.5 6',
    '0R30,130 1.5L-30,100 3R60,40 4L-140,0~ 5.4R-80,-90!~ 6.6R40,0',
    'hrt rl n4 / hrt fwd k8 b-4 / . / hrt out k12 l6 / lo rl l-8 k-12 / hi rl k-14 l-8 / out swg k-8 / hrt hrt b7'),
  M('Stroll', 'cool', '2 1 4',
    '0R160,0~ 1.3L95,0~ 2L-40,0~ 3.2R10,0~ 4L-50,10 4.5R30,-10 5L-30,-10 5.5R40,10 6L-60,150!~ 7L-30,0',
    'pkt fwl k8 l8 / . & pkt sd / fwl pkt k-8 l-6 / . & sd pkt / rl rl a0 b5 / out out a180 / rl rl a360 / hip hi a360 n5'),
  M('Thunder', 'power', '4 1 2 3.7^26 7.6^30',
    '0R30,170 1L-30,120 2R30,30 2.5L-20,240^150 3L-30,60 4R120,0 4L-120,0 5R70,0 5.5L-60,60^170 6L-70,10 6.5R60,60^170 7R70,10',
    'fist fist b10 y16 / fwd hip k-10 a12 / elb elb b-6 / hi fwd / flex flex y24 / x x b8 / fist fist / hip hi k8'),
  M('Pirouette', 'elegant', '3 1 2',
    '0R80,30 1L20,60 2R40,0 2.7L60,30^170 4.6L-50,0 6R20,0 7L-90,-230^100',
    'xl lo / out out i-4 / lo xl / hrt hrt a120 y-6 / hi hi a260 y-6 / out out a360 / lo hi a360 / fwd hi a360 b26 i-12'),
  M('Sunshine', 'cute', '9 1 3 0^20 1^20 2^20 3^20 6.7^26',
    '0R20,0 0L-30,130^40 1L-20,0 1R30,130^40 2R20,0 2L-90,60^40 3L-20,0 3R90,60^40 4R70,0 5L0,-90^140 6L-60,0 7R24,0 7L-24,0',
    'hip fwd n8 / fwd hip n-8 / hip out n8 l5 / out hip n-8 l-5 / lo lo / hip fwd l8 n8 / out out / chk chk n0'),
  M('Strut', 'cool', '8 2 6',
    '0R24,75 0L-24,-100~ 0.5L-24,30^130 1L-24,75 1R24,-100~ 1.5R24,30^130 2R24,75 2L-24,-100~ 2.5L-24,30^130 3L-60,20 3.3R90,0 5L-20,0 6R60,110!~ 7R30,0',
    'fw elb / elb fw / fw elb / hip out l8 k8 y16 / rl rl b14 y20 / flex rl / rl flex / pkt fwd n6'),
];

function swap(q: Pose): Pose {
  return {
    ...q, x: -q.x, lean: -q.lean, nod: -q.nod, twist: -q.twist, yaw: -q.yaw, look: -q.look, hip: -q.hip,
    lx: -q.rx, ly: q.ry, lz: q.rz, rx: -q.lx, ry: q.ly, rz: q.lz,
    lo: q.ro, lu: q.ru, lt: q.rt, le: q.re, ro: q.lo, ru: q.lu, rt: q.lt, re: q.le,
  };
}

export const LEN = 8;
export const smooth = (u: number) => { const v = Math.max(0, Math.min(1, u)); return v * v * v * (v * (v * 6 - 15) + 10); };
export const mod = (v: number, n: number) => ((v % n) + n) % n;
/** How long each kind of move takes from one shape to the next, in counts. Short is sharp, long is flowing. */
const SNAP: Record<Feel, number> = { power: 0.42, cute: 0.5, cool: 0.62, elegant: 1 };
/** A body moves from the middle outwards: the chest first, then the hands, and the head last. In counts. */
const LAG = { body: -0.04, hand: 0.05, head: 0.1 };

function around(m: Move, b: number, flip: boolean) {
  const ks = m.keys;
  const round = Math.floor(b / LEN), at = b - round * LEN;
  let i = ks.length - 1;
  while (i >= 0 && ks[i]!.t > at + 1e-9) i--;
  const get = (j: number) => {
    const r = round + Math.floor(j / ks.length), k = ks[mod(j, ks.length)]!;
    return { t: k.t + r * LEN, q: (mod(r, 2) === 1) !== flip ? swap(k.q) : k.q };
  };
  const a = get(i - 1), c = get(i), d = get(i + 1);
  return { p: a.q, q: c.q, n: d.q, f: b - c.t, gap: d.t - c.t };
}
/** How far along the way to the next shape: wait, go, arrive on the beat. */
const going = (f: number, gap: number, snap: number) => { const go = Math.min(gap, snap); return f <= gap - go ? 0 : smooth((f - gap + go) / go); };
/** What is left of a hit just after it lands: a small bounce past the shape and back. */
const ring = (f: number, feel: Feel) => (feel === 'elegant' ? 0 : Math.exp(-f * 7) * Math.sin(f * 15) * (feel === 'power' ? 0.13 : 0.09));

const BODIES = ['lean', 'twist', 'bow', 'hip', 'y'] as const;
const HEADS = ['nod', 'look', 'tip'] as const;

/** A hand swings round the shoulder on a curve, and never through the face. */
function swing(p: Hand, a: Hand, b: Hand, u: number, r: number): Hand {
  const mix = (i: 0 | 1 | 2 | 3) => a[i] + (b[i] - a[i]) * u + (a[i] - p[i]) * r * (1 - u);
  const size = (v: Hand) => Math.hypot(v[0], v[1], v[2]);
  const la = size(a), lb = size(b);
  const apart = (1 - (a[0] * b[0] + a[1] * b[1] + a[2] * b[2]) / (la * lb)) / 2;
  const bulge = Math.sin(Math.PI * u) * apart;
  let o = mix(0) + bulge * 0.42, h = mix(1), t = mix(2) + bulge * 0.34;
  const want = la + (lb - la) * u, have = Math.max(0.05, Math.hypot(o, h, t));
  const k = 1 + (Math.max(0.42, want) / have - 1) * Math.min(1, bulge * 4);
  o *= k; h *= k; t *= k;
  const near = 1 - Math.hypot((o + 0.32) / 0.5, (h - 0.52) / 0.5);
  if (near > 0 && t > -0.3) { o += near * 0.55; t += near * 0.16; }
  return [o, h, t, mix(3)];
}

function walkAt(m: Move, b: number, flip: boolean): Step[] {
  const out: Step[] = [], bar = Math.floor(b / LEN);
  for (let k = bar - 1; k <= bar + 1; k++) {
    const way = (mod(k, 2) === 1) !== flip;
    for (const s of m.walk) out.push(way ? { ...s, t: s.t + k * LEN, r: !s.r, x: -s.x } : { ...s, t: s.t + k * LEN });
  }
  return out;
}
/** Where one foot is: planted, or on its way so that it lands on the count. */
function foot(all: Step[], b: number, right: boolean) {
  const list = all.filter((s) => s.r === right);
  let i = list.findIndex((s) => s.t > b) - 1;
  if (i < 0) i = 0;
  const a = list[i]!, n = list[i + 1] ?? a;
  const far = Math.hypot(n.x - a.x, n.z - a.z);
  const go = Math.min(n.s ? 0.9 : n.h || a.h ? 0.5 : 0.42, Math.max(0.2, n.t - a.t));
  const u = n === a || far < 1 ? 0 : Math.max(0, Math.min(1, (b - n.t + go) / go));
  const e = smooth(u);
  const heel = a.w ? 0 : 7 * Math.min(1, (b - a.t) / 0.15) * (1 - u);
  return {
    x: a.x + (n.x - a.x) * e, z: a.z + (n.z - a.z) * e,
    up: a.h + (n.h - a.h) * e + (n.s ? 0 : Math.sin(Math.PI * u) * (a.h || n.h ? 10 : Math.min(30, 7 + far * 0.16))) + (a.h ? 0 : heel),
  };
}
/** Which leg carries the weight: 0 is all on the left of the screen, 1 all on the right. */
function weight(all: Step[], b: number): number {
  const list = all.filter((s) => s.w);
  let v = list[0]!.r ? 1 : 0;
  for (const s of list) {
    if (s.t > b + 0.3) break;
    v += ((s.r ? 1 : 0) - v) * smooth((b - s.t + 0.3) / 0.62);
  }
  return v;
}

/** One move at any moment, everything carried by the legs. */
export function moment(m: Move, b: number, flip: boolean): Pose {
  const out: Pose = { ...REST };
  const snap = SNAP[m.feel];
  const body = around(m, b - LAG.body, flip);
  const ub = going(body.f, body.gap, Math.max(0.6, snap));
  for (const k of BODIES) out[k] = body.q[k] + (body.n[k] - body.q[k]) * ub + (body.q[k] - body.p[k]) * ring(body.f, m.feel);
  const next = body.n.yaw + Math.round((body.q.yaw - body.n.yaw) / 360) * 360;
  const round = Math.abs(body.n.yaw - body.q.yaw) > 200 ? next - body.q.yaw : body.n.yaw - body.q.yaw;
  out.yaw = body.q.yaw + round * Math.min(1, body.f / body.gap);
  const head = around(m, b - LAG.head, flip);
  const uh = going(head.f, head.gap, Math.max(0.6, snap));
  for (const k of HEADS) out[k] = head.q[k] + (head.n[k] - head.q[k]) * uh;
  const hand = around(m, b - LAG.hand, flip);
  const u = going(hand.f, hand.gap, snap), r = ring(hand.f, m.feel);
  const L = (q: Pose): Hand => [q.lo, q.lu, q.lt, q.le], R = (q: Pose): Hand => [q.ro, q.ru, q.rt, q.re];
  [out.lo, out.lu, out.lt, out.le] = swing(L(hand.p), L(hand.q), L(hand.n), u, r);
  [out.ro, out.ru, out.rt, out.re] = swing(R(hand.p), R(hand.q), R(hand.n), u, r);

  // Legs: the hips sit over whichever foot carries the weight
  const walk = walkAt(m, b, flip);
  const fl = foot(walk, b, false), fr = foot(walk, b, true), w = weight(walk, b);
  const air = Math.min(1, Math.max(fl.up, fr.up) / 70);
  out.lx = fl.x; out.rx = fr.x; out.lz = fl.z; out.rz = fr.z; out.ly = -fl.up; out.ry = -fr.up;
  out.x += fl.x + (fr.x - fl.x) * (0.5 + (w - 0.5) * (0.6 + 0.4 * air));
  const low = m.rate ? 0.5 + 0.5 * Math.cos(b * Math.PI * 2 * m.rate + 0.25) : 0.5;
  out.y += 3 + m.low + m.give * (0.15 + low);
  for (const f of [fl, fr]) {
    const dx = f.x - out.x, k = 1 - Math.min(1, f.up / 30);
    const need = 320 - Math.sqrt(Math.max(8000, 320 * 320 - dx * dx - f.z * f.z)) + 5;
    if (need * k > out.y) out.y = need * k;
  }
  for (const k of [Math.floor(b / LEN) - 1, Math.floor(b / LEN), Math.floor(b / LEN) + 1]) for (const [t0, h] of m.jumps) {
    const u0 = (b - k * LEN - t0) / 0.34, hop = h * Math.max(0, 1 - u0 * u0);
    out.y -= hop + (hop > 0 ? Math.min(1, hop / (h * 0.7)) * Math.max(0, out.y) * 0.8 : 0);
    out.ly -= hop; out.ry -= hop;
    out.y += Math.min(26, h * 0.6) * (Math.exp(-(((u0 + 1.7) / 0.6) ** 2)) + Math.exp(-(((u0 - 1.6) / 0.5) ** 2)));
  }
  const side = (w - 0.5) * 2, calm = m.rate ? (m.feel === 'elegant' ? 0.6 : 1) : 0.25;
  out.hip += side * 5 * calm;
  out.lean += side * -4.4 * calm;
  out.yaw += side * 7 * calm;
  out.look -= side * 6 * calm;
  // Going round takes quick little steps, one foot after the other
  const spin = Math.min(1, Math.abs(round) / body.gap / 80);
  out.ly -= spin * 20 * Math.max(0, Math.sin(b * Math.PI * 2));
  out.ry -= spin * 20 * Math.max(0, -Math.sin(b * Math.PI * 2));
  out.twist += (out.lt - out.rt) * 9 + side * 3.5 * calm + Math.sin(b * Math.PI) * 4 * calm;
  out.lean += (out.lu - out.ru) * 3.2;
  out.bow += low * 5.5 * calm;
  out.tip += (0.5 + 0.5 * Math.cos((b - 0.14) * Math.PI * 2)) * 3.4 * calm - 1;
  out.nod += side * 2.4 * calm;
  const bob = (low - 0.5) * 0.05 * calm;
  out.lu -= bob; out.ru -= bob;
  return out;
}

/** How long one move melts into the next, in counts. */
export const JOIN = 0.65;
/** Two different moves at the same moment, u of the way from one to the other. The feet lift a little to get there. */
export function between(q: Pose, to: Pose, u: number): Pose {
  const out = { ...q }, turn = Math.round((q.yaw - to.yaw) / 360) * 360;
  for (const k of Object.keys(q) as (keyof Pose)[]) out[k] = q[k] + (to[k] + (k === 'yaw' ? turn : 0) - q[k]) * u;
  const up = Math.sin(Math.PI * u);
  out.ly -= up * Math.min(18, Math.hypot(q.lx - to.lx, q.lz - to.lz) * 0.25);
  out.ry -= up * Math.min(18, Math.hypot(q.rx - to.rx, q.rz - to.rz) * 0.25);
  return out;
}
