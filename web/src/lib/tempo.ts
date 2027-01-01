// How fast the music in a video is, and where its beats fall.
export type Tempo = { bpm: number; first: number };

/** Listens for how often the sound jumps up. Gives nothing for speech, silence or music without a clear beat. */
export function tempoOf(pcm: Float32Array, rate: number): Tempo | null {
  const hop = Math.round(rate / 100), per = (rate / hop) * 60, n = Math.floor(pcm.length / hop) - 1;
  if (n < 500) return null;
  // Loudness of the low sounds and of everything, a hundred times a second, and how much each goes up
  const rise = new Float32Array(n), k = 1 - Math.exp((-2 * Math.PI * 150) / rate);
  let low = 0, a0 = 0, b0 = 0;
  for (let i = 0; i < n; i++) {
    let a = 0, b = 0;
    for (let j = i * hop; j < (i + 1) * hop; j++) { const v = pcm[j]!; low += (v - low) * k; a += low * low; b += v * v; }
    const la = Math.log(1e-7 + a / hop), lb = Math.log(1e-7 + b / hop);
    if (i) rise[i] = Math.max(0, la - a0) + 0.5 * Math.max(0, lb - b0);
    a0 = la; b0 = lb;
  }
  let mean = 0;
  for (const v of rise) mean += v / n;
  for (let i = 0; i < n; i++) rise[i] = Math.min(4, rise[i]!) - Math.min(4, mean);
  const at = (x: number) => { const i = Math.floor(x), u = x - i; return i + 1 < n ? rise[i]! * (1 - u) + rise[i + 1]! * u : 0; };
  const same = (lag: number) => { let s = 0; const m = Math.floor(n - lag - 1); for (let i = 0; i < m; i++) s += rise[i]! * at(i + lag); return s / m; };
  const zero = same(0) || 1;
  let best = 0, bpm = 0;
  for (let q = 70; q < 160; q += 0.5) {
    const lag = per / q, s = (0.6 * same(lag) + 0.6 * same(lag * 2) + 0.8 * same(lag * 4)) * Math.exp(-0.5 * (Math.log2(q / 112) / 0.7) ** 2);
    if (s > best) { best = s; bpm = q; }
  }
  if (best / zero < 0.12) return null;
  // Finer over the whole length, together with where the beat falls
  let top = -Infinity, first = 0, fine = bpm;
  for (let q = bpm - 0.6; q <= bpm + 0.6; q += 0.05) for (let p = 0; p < per / q; p += 2) {
    let s = 0;
    for (let x = p; x < n - 1; x += per / q) s += at(x);
    s /= (n - p) / (per / q);
    if (s > top) { top = s; first = (p * hop) / rate; fine = q; }
  }
  return { bpm: Math.round(fine * 10) / 10, first };
}
/** The sound of a video as plain numbers, or nothing when there is none that this browser can read. */
export async function soundOf(file: File): Promise<Tempo | null> {
  try {
    if (file.size > 150e6) return null;
    const ac = new OfflineAudioContext(1, 1, 22050), b = await ac.decodeAudioData(await file.arrayBuffer());
    return tempoOf(b.getChannelData(0).subarray(0, b.sampleRate * 90), b.sampleRate);
  } catch { return null; }
}
