// Watches a video on this device and finds the dancer's body in it. Nothing is uploaded.
import type { PoseLandmarker } from '@mediapipe/tasks-vision';
import type { Sight } from '../engine/trace';

/** Looks a second. Enough for quick arms, and a phone still gets through it. */
const RATE = 15;
export const LONGEST = 60;
// The model is MediaPipe's pose_landmarker_full.task under a file type that the store serves
let ready: Promise<PoseLandmarker> | null = null;
async function load(): Promise<PoseLandmarker> {
  const [{ PoseLandmarker }, js, wasm] = await Promise.all([import('@mediapipe/tasks-vision'), import('@mediapipe/tasks-vision/vision_wasm_internal.js?url'), import('@mediapipe/tasks-vision/vision_wasm_internal.wasm?url')]);
  return PoseLandmarker.createFromOptions({ wasmLoaderPath: js.default, wasmBinaryPath: wasm.default }, { baseOptions: { modelAssetPath: '/pose-landmarker-full.bin', delegate: 'CPU' }, runningMode: 'VIDEO', numPoses: 1 });
}
/** Why the tracker didn't start, kept apart from a video that can't be read. */
export class NoTracker extends Error {}
/** The tracker takes its pictures through WebGL 2, also when the processor does the work. */
const hasGraphics = () => { try { return !!document.createElement('canvas').getContext('webgl2'); } catch { return false; } };
let clock = 0; // the tracker wants times that only go up, also from one video to the next

const seek = (v: HTMLVideoElement, t: number) => new Promise<void>((done, fail) => {
  const end = () => { clearTimeout(late); v.removeEventListener('seeked', end); done(); }, late = setTimeout(() => { v.removeEventListener('seeked', end); fail(new Error('seek')); }, 8000);
  v.addEventListener('seeked', end); v.currentTime = t;
});
export type Reading = { sights: Sight[]; looks: number; ratio: number };
/** Goes through the video from where it stands. on is told how far it is, and what it saw. */
export async function watch(v: HTMLVideoElement, stop: AbortSignal, on: (part: number, s: Sight | null) => void): Promise<Reading> {
  if (!ready && !hasGraphics()) throw new NoTracker('WebGL 2 is off');
  ready ??= load().catch((e: unknown) => { ready = null; throw new NoTracker(e instanceof Error ? e.message : e instanceof Event ? 'download' : String(e)); });
  const eye = await ready, from = v.currentTime, to = Math.min(v.duration, from + LONGEST), sights: Sight[] = [];
  // A smaller picture is quicker, and the tracker looks at one anyway
  const k = Math.min(1, 640 / Math.max(v.videoWidth, v.videoHeight)), c = document.createElement('canvas'), g = c.getContext('2d', { willReadFrequently: true })!;
  c.width = Math.round(v.videoWidth * k); c.height = Math.round(v.videoHeight * k);
  let looks = 0;
  clock += 1000;
  for (let t = from; t < to - 0.02 && !stop.aborted; t += 1 / RATE) {
    await seek(v, t);
    g.drawImage(v, 0, 0, c.width, c.height);
    looks++;
    const r = eye.detectForVideo(c, clock + (t - from) * 1000), p = r.landmarks[0], w = r.worldLandmarks[0], s = p && w ? { t, p, w } : null;
    if (s) sights.push(s);
    on((t - from) / (to - from), s);
    await new Promise((f) => setTimeout(f)); // lets the page draw and answer Stop
  }
  clock += (to - from) * 1000;
  return { sights, looks, ratio: c.width / c.height };
}
