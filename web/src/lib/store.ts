// Everything stays on this device: one record for each dance, and a short list of what there is.
import { getPreference, removePreference, setPreference } from '@freeappstore/sdk/persist';
import { type Dance, STARTERS, fromStored, newDance, toStored } from '../engine/dance';

const SPACE = 'dancer';
const strings = (v: unknown): v is string[] => Array.isArray(v) && v.every((x) => typeof x === 'string');

const ids = (): string[] => { const r = getPreference(SPACE, 'dances', strings); return r.ok ? r.value ?? [] : []; };
export function loadDance(id: string): Dance | null { const r = getPreference<unknown>(SPACE, `dance-${id}`); return r.ok ? fromStored(r.value) : null; }
export const allDances = (): Dance[] => ids().map(loadDance).filter((d): d is Dance => !!d).sort((a, b) => b.updated - a.updated);
/** Says whether it was really kept, so nobody is told so when the device is full. */
export function saveDance(d: Dance): boolean {
  if (!setPreference(SPACE, `dance-${d.id}`, toStored(d)).ok) return false;
  const l = ids();
  setPreference(SPACE, 'open', d.id);
  return l.includes(d.id) || setPreference(SPACE, 'dances', [...l, d.id]).ok;
}
export function dropDance(id: string) { setPreference(SPACE, 'dances', ids().filter((x) => x !== id)); removePreference(SPACE, `dance-${id}`); }
/** The dance that was on the floor last time, or a first one that is ready to go. */
export function openDance(): Dance {
  const r = getPreference<unknown>(SPACE, 'open'), last = r.ok && typeof r.value === 'string' ? loadDance(r.value) : null;
  return last ?? allDances()[0] ?? newDance(STARTERS[0]!);
}
