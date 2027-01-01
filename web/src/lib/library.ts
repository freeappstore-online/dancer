// Files that carry moves and dances from one person to another. The format is written down in FORMAT.md.
import { type Clip, type Dance, type Stored, type StoredClip, clipFromStored, clipToStored, fromStored, newId, toStored } from '../engine/dance';
import { cut } from '../engine/trace';
import { fromBvh } from './bvh';

type Pack = { format: 'dancer'; v: 1; moves: StoredClip[]; dances: Stored[] };
const plain = (s: string) => s.normalize('NFKD').replace(/[^\p{L}\p{N}]+/gu, '-').replace(/^-|-$/g, '').toLowerCase() || 'dancer';
export const fileOf = (name: string, end: string, text: string, type = 'application/json') => new File([text], `${plain(name)}${end}`, { type });

/** A file with these moves and dances. A dance takes the moves it is made of along. */
export function packUp(name: string, moves: Clip[], dances: Dance[], all: Clip[] = moves): File {
  const need = new Set([...moves.map((m) => m.id), ...dances.flatMap((d) => d.turns.map((t) => t.move))]);
  const p: Pack = { format: 'dancer', v: 1, moves: all.filter((c) => need.has(c.id)).map(clipToStored), dances: dances.map(toStored) };
  return fileOf(name, '.dancer.json', JSON.stringify(p));
}

export type Brought = { moves: Clip[]; dances: Dance[] };
const free = (name: string, used: Set<string>) => { let n = name, i = 2; while (used.has(n)) n = `${name.slice(0, 36)} ${i++}`; used.add(n); return n; };
/** What is in a file, ready to keep: nothing you have is overwritten, and what you already have doesn't come twice. */
export function unpackAll(text: string, name: string, bpm: number, have: Brought): Brought | null {
  const used = new Set(have.moves.map((m) => m.name));
  if (/^\s*HIERARCHY/.test(text)) {
    const seen = fromBvh(text), base = name.replace(/\.[^.]*$/, '').slice(0, 34) || 'Motion';
    return seen && { moves: cut(seen, bpm, base).map((c) => ({ ...c, name: free(c.name, used) })), dances: [] };
  }
  let p: Pack;
  try { p = JSON.parse(text) as Pack; } catch { return null; }
  if (p?.format !== 'dancer' || p.v !== 1 || !Array.isArray(p.moves) || !Array.isArray(p.dances)) return null;
  const now = new Map<string, string>(), moves: Clip[] = [], dances: Dance[] = [];
  for (const s of p.moves.slice(0, 500)) {
    const c = clipFromStored(s);
    if (!c) continue;
    const same = [...have.moves, ...moves].find((m) => m.data.length === c.data.length && m.data.every((v, i) => v === c.data[i]));
    if (same) { now.set(c.id, same.id); continue; }
    const id = newId();
    now.set(c.id, id); moves.push({ ...c, id, name: free(c.name, used) });
  }
  const names = new Set(have.dances.map((d) => d.name));
  for (const s of p.dances.slice(0, 200)) {
    const d = fromStored(s);
    if (d) dances.push({ ...d, id: newId(), name: free(d.name, names), turns: d.turns.map((t) => ({ ...t, move: now.get(t.move) ?? t.move })), updated: Date.now() });
  }
  return { moves, dances };
}
