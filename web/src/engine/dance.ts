// What a dance is made of, and how it is written down so it can be kept, shared and read by later versions.
import { LEN, MOVES } from './steps';

/** Numbers a beat in everything that is recorded. */
export const N = 12;
/** The points of a body, in the order they are stored. l is the left of the screen. */
export const JOINTS = ['hips', 'chest', 'upper', 'neck', 'head', 'face', 'lS', 'lE', 'lH', 'rS', 'rE', 'rH', 'lT', 'lK', 'lF', 'lO', 'rT', 'rK', 'rF', 'rO'] as const;
export type Joint = (typeof JOINTS)[number];
export type V3 = [number, number, number];
export type Body = Record<Joint, V3>;

/** A move somebody made or brought in: every joint, twelve times a beat, in millimetres from the dancer's own spot. */
export type Clip = { id: string; name: string; beats: number; data: Int16Array };

export type PartKey = 'lLeg' | 'rLeg' | 'lArm' | 'rArm' | 'lFoot' | 'rFoot' | 'body' | 'head';
/** One stretch of eight counts: a built-in move by name, or one of your own by id. */
export type Turn = { move: string; flip: boolean };
export type Changes = Record<number, Partial<Record<PartKey, Int16Array>>>;
export type Dance = {
  id: string;
  name: string;
  turns: Turn[];
  /** For each turn, where each of the five stands: across and towards you, in metres. */
  spots: [number, number][][];
  crew: number;
  beat: number;
  bpm: number;
  /** What your fingers changed: for each dancer and part, three numbers (thousandths) for every twelfth of a beat. */
  on: Changes;
  updated: number;
};

export const CREW = 5;
export const MAX_TURNS = 12;
export const FORM: Record<number, [number, number][]> = {
  1: [[0, 0.2], [-0.8, 0], [0.8, 0], [-1.5, -0.5], [1.5, -0.5]],
  2: [[-0.5, 0.2], [0.5, 0.2], [0.8, 0], [-1.5, -0.5], [1.5, -0.5]],
  3: [[0, 0.45], [-0.85, 0], [0.85, 0], [-1.5, -0.5], [1.5, -0.5]],
  4: [[-0.42, 0.45], [0.42, 0.45], [-1.15, -0.2], [1.15, -0.2], [1.5, -0.5]],
  5: [[0, 0.5], [-0.82, 0.05], [0.82, 0.05], [-1.55, -0.5], [1.55, -0.5]],
};
export const cellsOf = (d: Dance) => d.turns.length * LEN * N;

export const newId = () => Date.now().toString(36) + Math.random().toString(36).slice(2, 6);
export const STARTERS: { name: string; moves: string[]; beat: number; bpm: number }[] = [
  { name: 'First light', moves: ['Halo', 'Dimple', 'Halo', 'Snapshot'], beat: 0, bpm: 108 },
  { name: 'Big stage', moves: ['Quake', 'Northstar', 'Kickback', 'Thunder'], beat: 1, bpm: 116 },
  { name: 'Late train', moves: ['Ripple', 'Strut', 'Ricochet', 'Stroll'], beat: 2, bpm: 100 },
  { name: 'Slow tide', moves: ['Undertow', 'Orbit', 'Brushstroke', 'Spotlight'], beat: 2, bpm: 84 },
];
export function newDance(from: (typeof STARTERS)[number], name = from.name): Dance {
  return {
    id: newId(), name, turns: from.moves.map((move, i) => ({ move, flip: from.moves.indexOf(move) < i })),
    spots: from.moves.map(() => FORM[5]!.map((p) => [...p])), crew: 5, beat: from.beat, bpm: from.bpm, on: {}, updated: Date.now(),
  };
}
export const copyDance = (d: Dance, name: string): Dance => ({ ...d, id: newId(), name, updated: Date.now() });

/** The same dance with its stretches picked, repeated or put in another order. Your changes travel with them. */
export function rearrange(d: Dance, order: number[], flips: number[] = []): Dance {
  const M = LEN * N * 3, on: Changes = {};
  for (const [who, parts] of Object.entries(d.on)) for (const [k, a] of Object.entries(parts)) {
    const b = new Int16Array(order.length * M);
    order.forEach((from, i) => { if (from >= 0) b.set(a.subarray(from * M, (from + 1) * M), i * M); });
    (on[+who] ??= {})[k as PartKey] = b;
  }
  const last = d.spots.length - 1;
  return {
    ...d, on,
    turns: order.map((from, i) => { const t = d.turns[from] ?? { move: MOVES[0]!.name, flip: false }; return flips.includes(i) ? { ...t, flip: !t.flip } : t; }),
    spots: order.map((from) => (d.spots[from < 0 ? last : from] ?? FORM[5]!).map((p) => [...p])),
  };
}

// ---- Written down ----
export function pack(a: Int16Array): string {
  const b = new Uint8Array(a.buffer, a.byteOffset, a.byteLength);
  let s = '';
  for (let i = 0; i < b.length; i += 8192) s += String.fromCharCode(...b.subarray(i, i + 8192));
  return btoa(s);
}
export function unpack(s: string): Int16Array {
  const b = Uint8Array.from(atob(s), (c) => c.charCodeAt(0));
  return new Int16Array(b.buffer, 0, b.length >> 1);
}
export type Stored = Omit<Dance, 'on'> & { format: 'dancer-dance'; v: 1; on: Record<string, Record<string, string>> };
export function toStored(d: Dance): Stored {
  const on: Stored['on'] = {};
  // Steering everyone gives all of them the same numbers, so those are written once and pointed to
  for (const [who, parts] of Object.entries(d.on)) for (const [k, a] of Object.entries(parts)) {
    const s = pack(a), same = Object.keys(on).find((w) => on[w]![k] === s);
    (on[who] ??= {})[k] = same && same !== who ? `=${same}` : s;
  }
  return { ...d, format: 'dancer-dance', v: 1, on };
}
const KEYS = ['lLeg', 'rLeg', 'lArm', 'rArm', 'lFoot', 'rFoot', 'body', 'head'];
const num = (v: unknown, a: number, b: number, or: number) => (typeof v === 'number' && Number.isFinite(v) ? Math.max(a, Math.min(b, v)) : or);
/** Reads a dance back, and gives nothing for anything that isn't one. */
export function fromStored(s: unknown): Dance | null {
  try {
    const o = s as Stored;
    if (!o || o.format !== 'dancer-dance' || o.v !== 1 || !Array.isArray(o.turns) || !o.turns.length) return null;
    const turns = o.turns.slice(0, MAX_TURNS).map((t) => ({ move: String(t.move), flip: !!t.flip }));
    const cells = turns.length * LEN * N, on: Changes = {};
    for (const who of Object.keys(o.on ?? {})) for (const k of Object.keys(o.on[who]!)) {
      if (!KEYS.includes(k) || !(+who >= 0 && +who < CREW)) continue;
      const s0 = o.on[who]![k]!, a = unpack(s0[0] === '=' ? o.on[s0.slice(1)]![k]! : s0);
      if (a.length === cells * 3) (on[+who] ??= {})[k as PartKey] = a;
    }
    return {
      id: String(o.id), name: String(o.name).slice(0, 40) || 'My dance', turns, on,
      spots: turns.map((_, i) => FORM[5]!.map((p, d) => [num(o.spots?.[i]?.[d]?.[0], -2, 2, p[0]), num(o.spots?.[i]?.[d]?.[1], -1.1, 1, p[1])])),
      crew: Math.round(num(o.crew, 1, CREW, CREW)), beat: Math.round(num(o.beat, 0, 2, 0)), bpm: Math.round(num(o.bpm, 60, 150, 108)), updated: num(o.updated, 0, 1e15, 0),
    };
  } catch { return null; }
}

/** A move written down, the same way in the app's own storage and in files that are shared. */
export type StoredClip = { format: 'dancer-move'; v: 1; id: string; name: string; beats: number; perBeat: number; joints: string[]; unit: 'mm'; data: string };
export const clipToStored = (c: Clip): StoredClip => ({ format: 'dancer-move', v: 1, id: c.id, name: c.name, beats: c.beats, perBeat: N, joints: [...JOINTS], unit: 'mm', data: pack(c.data) });
export function clipFromStored(s: unknown): Clip | null {
  try {
    const o = s as StoredClip;
    if (!o || o.format !== 'dancer-move' || o.v !== 1 || o.perBeat !== N || o.joints.join() !== JOINTS.join() || !o.id) return null;
    const data = unpack(o.data), beats = Math.round(num(o.beats, 1, 64, LEN));
    return data.length === (beats * N + 1) * JOINTS.length * 3 ? { id: String(o.id), name: String(o.name).trim().slice(0, 40) || 'My move', beats, data } : null;
  } catch { return null; }
}
/** What to call a stretch on screen, also when its move has been deleted. */
export const nameOf = (move: string, clips: Clip[]) => clips.find((c) => c.id === move)?.name ?? (MOVES.some((m) => m.name === move) ? move : 'Deleted move');
/** The dancer who shows a move on their own. */
export const LEAD = 0;
/** A dance for one, made of these moves. */
export const soloOf = (moves: string[], bpm: number): Dance => ({ ...newDance({ name: 'Solo', moves, beat: 0, bpm }), turns: moves.map((move) => ({ move, flip: false })), crew: 1 });
