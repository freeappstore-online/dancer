// Everything stays on this device: one record for each dance, and a short list of what there is.
import { getPreference, removePreference, setPreference } from '@freeappstore/sdk/persist';
import { type Clip, type Dance, STARTERS, clipFromStored, clipToStored, fromStored, newDance, toStored } from '../engine/dance';

const SPACE = 'dancer';
const strings = (v: unknown): v is string[] => Array.isArray(v) && v.every((x) => typeof x === 'string');

const listed = (key: 'dances' | 'moves'): string[] => { const r = getPreference(SPACE, key, strings); return r.ok ? r.value ?? [] : []; };
const ids = () => listed('dances');
export function loadDance(id: string): Dance | null { const r = getPreference<unknown>(SPACE, `dance-${id}`); return r.ok ? fromStored(r.value) : null; }
export const allDances = (): Dance[] => ids().map(loadDance).filter((d): d is Dance => !!d).sort((a, b) => b.updated - a.updated);
/** Says whether it was really kept, so nobody is told so when the device is full. */
export function saveDance(d: Dance, open = true): boolean {
  if (!setPreference(SPACE, `dance-${d.id}`, toStored(d)).ok) return false;
  const l = ids();
  if (open) setPreference(SPACE, 'open', d.id);
  return l.includes(d.id) || setPreference(SPACE, 'dances', [...l, d.id]).ok;
}
export function dropDance(id: string) { setPreference(SPACE, 'dances', ids().filter((x) => x !== id)); removePreference(SPACE, `dance-${id}`); }
/** The dance that was on the floor last time, or a first one that is ready to go. */
export function openDance(): Dance {
  const r = getPreference<unknown>(SPACE, 'open'), last = r.ok && typeof r.value === 'string' ? loadDance(r.value) : null;
  return last ?? allDances()[0] ?? newDance(STARTERS[0]!);
}

// ---- Your own moves ----
export const allClips = (): Clip[] => listed('moves').map((id) => { const r = getPreference<unknown>(SPACE, `move-${id}`); return r.ok ? clipFromStored(r.value) : null; }).filter((c): c is Clip => !!c);
export function saveClip(c: Clip): boolean {
  if (!setPreference(SPACE, `move-${c.id}`, clipToStored(c)).ok) return false;
  const l = listed('moves');
  return l.includes(c.id) || setPreference(SPACE, 'moves', [...l, c.id]).ok;
}
export function dropClip(id: string) { setPreference(SPACE, 'moves', listed('moves').filter((x) => x !== id)); removePreference(SPACE, `move-${id}`); }
