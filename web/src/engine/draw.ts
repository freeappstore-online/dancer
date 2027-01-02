// Drawing five dancers in a room on a flat canvas: every limb is a rounded shape, the nearest drawn last.
import type { Body, V3 } from './dance';
import { add, cl, sub } from './body';

export type Dancer = { n: string; top: string; leg: string; hair: string; skin: string; cut: 'long' | 'buns' | 'tail' | 'bob'; skirt?: boolean };
export const DANCERS: Dancer[] = [
  { n: 'Hazel', top: '#e5156f', leg: '#3b2a5c', hair: '#5a3322', skin: '#f3c6a5', cut: 'long', skirt: true },
  { n: 'Mina', top: '#ffd23f', leg: '#2f4a7a', hair: '#1f1a24', skin: '#f6d0b1', cut: 'buns' },
  { n: 'June', top: '#17a398', leg: '#403d58', hair: '#b8562f', skin: '#e2a77f', cut: 'tail' },
  { n: 'Skye', top: '#7a5cff', leg: '#2b2b3f', hair: '#2a1c1a', skin: '#c98a62', cut: 'bob', skirt: true },
  { n: 'Ruby', top: '#ff7a3c', leg: '#33526b', hair: '#7a2440', skin: '#f3c6a5', cut: 'tail' },
];
export type Room = { wall: string; glass: string; trim: string; floor: string; plank: string; veil: string; shade: string };
export const ROOMS: Record<'light' | 'dark', Room> = {
  light: { wall: '#ffd3e2', glass: '#ffe6ee', trim: '#d9853f', floor: '#efa35c', plank: '#d98a43', veil: '#fff0f5c4', shade: '#7a3b1b44' },
  dark: { wall: '#2a1838', glass: '#3a2350', trim: '#7a4a86', floor: '#4b2f57', plank: '#5d3c69', veil: '#1c1026b8', shade: '#12081a77' },
};
export const SIDE = { l: '#2467e8', r: '#e5156f' };

const FAR = 5.2, TILT = 0.34;
export type Cam = { x: number; s: number; g: number };
export class Picture {
  W = 0; H = 0; cam: Cam = { x: 0, s: 90, g: 0 }; room: Room = ROOMS.light;
  constructor(readonly g: CanvasRenderingContext2D) {}
  P(p: V3): V3 { const k = FAR / (FAR - p[2]); return [this.W / 2 + (p[0] - this.cam.x) * k * this.cam.s, this.cam.g - (p[1] * 0.985 - p[2] * TILT) * k * this.cam.s, k * this.cam.s]; }
  /** The place on the floor under a point of the picture. */
  floor(x: number, y: number): [number, number] {
    const a = (this.cam.g - y) / this.cam.s; // = -z·TILT·FAR/(FAR−z)
    const z = (a * FAR) / (a - TILT * FAR), k = FAR / (FAR - z);
    return [(x - this.W / 2) / (k * this.cam.s) + this.cam.x, z];
  }
  /** Where to look from: the whole group, or one dancer close up. */
  aim(spots: [number, number][], one: [number, number] | null, top: number): Cam {
    const { W, H } = this;
    if (!one) {
      const wide = Math.max(...spots.map((p) => Math.abs(p[0]) * (FAR / (FAR - p[1])))), s = Math.min(W / (2 * wide + 1.15), (H - top - 8) / 2.75);
      return { x: 0, s, g: H - (H - top - 2.05 * s) * 0.5 - 0.35 * s };
    }
    const k = FAR / (FAR - one[1]), s = Math.min(W / 2.05, (H - top - 10) / 2.2) / k;
    return { x: one[0], s, g: H - 0.16 * s * k - Math.max(0, (H - top - 2.2 * s * k) * 0.35) - one[1] * TILT * k * s };
  }
  walls() {
    const { g, W, H, room } = this, y = this.P([0, 0, -1.5])[1];
    g.fillStyle = room.wall; g.fillRect(0, 0, W, y);
    g.fillStyle = room.glass;
    const n = 4, w = W / n, top = Math.min(20, y * 0.2);
    for (let i = 0; i < n; i++) g.fillRect(i * w + 6, top, w - 12, Math.max(0, y - 14 - top));
    g.fillStyle = room.trim; g.fillRect(0, y - 8, W, 8);
    g.fillStyle = room.floor; g.fillRect(0, y, W, H - y);
    g.strokeStyle = room.plank; g.lineWidth = 1.5;
    // A board runs straight on in the picture, so its line is drawn on to the bottom edge, and there are enough of them for a wide screen
    const mid = Math.round(this.cam.x), half = Math.ceil(W / 2 / this.P([0, 0, -1.5])[2]) + 1;
    for (let x = mid - half; x <= mid + half; x += 0.5) { const a = this.P([x, 0, -1.5]), b = this.P([x, 0, 0]), on = (H - a[1]) / (b[1] - a[1]); g.beginPath(); g.moveTo(a[0], a[1]); g.lineTo(a[0] + (b[0] - a[0]) * on, H); g.stroke(); }
  }
  private cap(A: V3, B: V3, r1: number, r2: number, c: string) {
    const g = this.g, a = this.P(A), b = this.P(B), q = Math.atan2(b[1] - a[1], b[0] - a[0]);
    g.beginPath(); g.arc(a[0], a[1], a[2] * r1, q + Math.PI / 2, q - Math.PI / 2); g.arc(b[0], b[1], b[2] * r2, q - Math.PI / 2, q + Math.PI / 2); g.closePath(); g.fillStyle = c; g.fill();
  }
  figure(o: Body, S: Dancer) {
    const g = this.g, it: [number, () => void][] = [], put = (z: number, f: () => void) => it.push([z, f]);
    const c = (a: V3, b: V3, r: number, q: number, col: string, bias = 0) => {
      const z = (a[2] + b[2]) / 2 + bias;
      put(z, () => { const l = 1 + cl((z - o.hips[2]) * 0.4, -0.16, 0.1); this.cap(a, b, r + 0.009, q + 0.009, shade(col, l * 0.62)); this.cap(a, b, r, q, shade(col, l)); });
    };
    const m = this.P([(o.lF[0] + o.rF[0]) / 2, 0, (o.lF[2] + o.rF[2]) / 2]);
    g.fillStyle = this.room.shade; g.beginPath(); g.ellipse(m[0], m[1], m[2] * 0.34, m[2] * 0.11, 0, 0, 7); g.fill();
    for (const s of ['l', 'r'] as const) {
      const T = o[`${s}T`], K = o[`${s}K`], F = o[`${s}F`], E = o[`${s}E`], H = o[`${s}H`], bare = S.skirt ? S.skin : S.leg;
      c(T, K, 0.082, 0.06, bare); c(K, F, 0.058, 0.042, bare);
      c(add(F, [0, -0.02, 0]), o[`${s}O`], 0.05, 0.043, '#ffffff', 0.02);
      c(o[`${s}S`], E, 0.05, 0.042, S.top);
      c(E, H, 0.036, 0.029, S.skin, 0.01); c(H, add(H, sub(H, E), 0.3), 0.034, 0.032, S.skin, 0.02);
      if (S.skirt) c(T, add(T, sub(K, T), 0.42), 0.1, 0.125, S.leg, 0.03);
    }
    c(o.hips, o.chest, 0.112, 0.112, S.top); c(o.chest, o.upper, 0.118, 0.112, S.top); c(o.lS, o.rS, 0.056, 0.056, S.top); c(o.lT, o.rT, 0.092, 0.092, S.leg, -0.01);
    c(o.neck, o.head, 0.044, 0.044, S.skin);
    const f = o.face, u0 = sub(o.head, o.neck), ul = Math.hypot(...u0) || 1, up: V3 = [u0[0] / ul, u0[1] / ul, u0[2] / ul];
    const R: V3 = [up[1] * f[2] - up[2] * f[1], up[2] * f[0] - up[0] * f[2], up[0] * f[1] - up[1] * f[0]], hd = add(o.head, up, 0.09);
    const at = (r: number, u: number, w: number) => add(add(add(hd, R, r), up, u), f, w);
    const hair = (a: V3, b: V3, r: number, q: number, z: number) => put(z, () => { this.cap(a, b, r + 0.009, q + 0.009, shade(S.hair, 0.6)); this.cap(a, b, r, q, S.hair); });
    const back = hd[2] - f[2] * 0.09, z = hd[2] + 0.02;
    if (S.cut === 'long') hair(at(0, 0.02, -0.05), add(at(0, -0.05, -0.07), [0, -0.26, 0]), 0.115, 0.1, back - 0.02);
    if (S.cut === 'tail') hair(at(0, 0.08, -0.12), add(at(0, 0.02, -0.2), [0, -0.24, 0]), 0.05, 0.03, back - 0.02);
    if (S.cut === 'bob') hair(at(0, 0.02, -0.03), at(0, -0.09, -0.03), 0.13, 0.125, back - 0.02);
    if (S.cut === 'buns') for (const s of [-1, 1]) hair(at(s * 0.09, 0.12, -0.02), at(s * 0.09, 0.12, -0.02), 0.055, 0.055, back - 0.01);
    hair(at(0, 0.02, -0.03), at(0, 0.02, -0.03), 0.126, 0.126, z - f[2] * 0.05);
    put(z + f[2] * 0.05, () => {
      this.cap(at(0, -0.012, 0.04), at(0, -0.012, 0.04), 0.096, 0.096, S.skin);
      if (f[2] <= 0.15) return;
      for (const s of [-1, 1]) {
        const e = this.P(at(s * 0.036, -0.004, 0.125)); g.fillStyle = '#2b1630'; g.beginPath(); g.ellipse(e[0], e[1], e[2] * 0.0115, e[2] * 0.017, 0, 0, 7); g.fill();
        const k = this.P(at(s * 0.055, -0.04, 0.11)); g.fillStyle = '#ff6f8f66'; g.beginPath(); g.arc(k[0], k[1], k[2] * 0.016, 0, 7); g.fill();
      }
      const a = this.P(at(-0.022, -0.045, 0.125)), b = this.P(at(0.022, -0.045, 0.125)), q = this.P(at(0, -0.07, 0.125));
      g.strokeStyle = '#a32a4c'; g.lineWidth = Math.max(1, a[2] * 0.009); g.lineCap = 'round'; g.beginPath(); g.moveTo(a[0], a[1]); g.quadraticCurveTo(q[0], q[1], b[0], b[1]); g.stroke();
    });
    if (f[2] > 0.1) hair(at(-0.07, 0.075, 0.055), at(0.05, 0.085, 0.06), 0.034, 0.03, z + f[2] * 0.06);
    it.sort((a, b) => a[0] - b[0]);
    for (const [, draw] of it) draw();
  }
  spot(p: V3, c: string, live: boolean) {
    const g = this.g, q = this.P(p);
    g.beginPath(); g.arc(q[0], q[1], Math.max(4, q[2] * (live ? 0.075 : 0.045)), 0, 7); g.fillStyle = c + (live ? '66' : '99'); g.fill(); g.lineWidth = 2.5; g.strokeStyle = '#ffffff'; g.stroke();
  }
  finger(x0: number, y0: number, x: number, y: number, c: string) {
    const g = this.g;
    g.strokeStyle = c; g.lineCap = 'round'; g.lineWidth = 5; g.globalAlpha = 0.5; g.beginPath(); g.moveTo(x0, y0); g.lineTo(x, y); g.stroke(); g.globalAlpha = 1;
    g.beginPath(); g.arc(x, y, 34, 0, 7); g.fillStyle = c + '33'; g.fill(); g.stroke();
  }
  ring(p: [number, number], c: string, live: boolean) {
    const g = this.g, q = this.P([p[0], 0, p[1]]);
    g.beginPath(); g.ellipse(q[0], q[1], q[2] * 0.36, q[2] * 0.13, 0, 0, 7); g.lineWidth = live ? 6 : 3; g.strokeStyle = c; g.stroke(); if (live) { g.fillStyle = c + '55'; g.fill(); }
  }
}
function shade(c: string, k: number) { const v = parseInt(c.slice(1), 16); return `rgb(${[v >> 16, (v >> 8) & 255, v & 255].map((x) => cl(x * k, 0, 255) | 0).join(',')})`; }
