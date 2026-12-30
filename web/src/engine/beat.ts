// The music: made here from simple tones, so there is no recording and nothing to download.
import { mod } from './steps';

type Tune = { name: string; bpm: number; chords: number[][]; kick: string; snare: string; hat: string; bass: string; arp: string; wave: OscillatorType; lead: (number | 0)[]; soft: number };
/** Sixteen steps a bar, four bars. Digits in bass and arp pick a note of the chord. */
export const TUNES: Tune[] = [
  {
    name: 'Pop', bpm: 108, chords: [[45, 57, 60, 64], [41, 57, 60, 65], [48, 55, 60, 64], [43, 55, 59, 62]],
    kick: 'x...x...x...x...', snare: '....x.......x..x', hat: '..x...x...x...x.', bass: '0..0..0.0..0..0.', arp: '1.2.3.2.1.2.3.2.', wave: 'square',
    lead: [76, 0, 0, 74, 0, 0, 72, 0, 0, 0, 69, 0, 72, 0, 0, 0, 77, 0, 0, 76, 0, 0, 74, 0, 0, 0, 72, 0, 69, 0, 0, 0, 67, 0, 0, 72, 0, 0, 76, 0, 0, 0, 79, 0, 76, 0, 0, 0, 74, 0, 0, 74, 0, 0, 71, 0, 0, 0, 67, 0, 71, 0, 74, 0], soft: 0,
  },
  {
    name: 'Power', bpm: 116, chords: [[40, 52, 55, 59], [40, 52, 55, 59], [36, 52, 55, 60], [38, 50, 54, 57]],
    kick: 'x..x..x.x..x..x.', snare: '....x.......x...', hat: 'x.x.x.x.x.x.x.xx', bass: '0.00..0.0.00..00', arp: '3..3..3...2.2...', wave: 'sawtooth',
    lead: [0, 0, 0, 0, 76, 0, 76, 0, 0, 0, 74, 0, 71, 0, 0, 0, 0, 0, 0, 0, 76, 0, 79, 0, 0, 0, 76, 0, 74, 0, 0, 0, 0, 0, 0, 0, 72, 0, 72, 0, 0, 0, 76, 0, 79, 0, 0, 0, 78, 0, 0, 78, 0, 0, 74, 0, 76, 0, 78, 0, 81, 0, 0, 0], soft: 0.15,
  },
  {
    name: 'Chill', bpm: 92, chords: [[38, 57, 60, 65], [46, 58, 62, 65], [41, 57, 60, 64], [48, 55, 58, 64]],
    kick: 'x.....x.x.......', snare: '....x.......x...', hat: '..x...x...x..xx.', bass: '0.....0...0.....', arp: '1..2..3...2..1..', wave: 'triangle',
    lead: [81, 0, 0, 0, 0, 0, 77, 0, 0, 0, 76, 0, 0, 0, 74, 0, 0, 0, 0, 0, 74, 0, 0, 0, 77, 0, 0, 0, 0, 0, 0, 0, 76, 0, 0, 0, 0, 0, 72, 0, 0, 0, 69, 0, 0, 0, 72, 0, 0, 0, 0, 0, 70, 0, 0, 0, 72, 0, 0, 0, 0, 0, 0, 0], soft: 0.4,
  },
];
const hz = (m: number) => 440 * 2 ** ((m - 69) / 12);

/** The band. Its clock leads: while it plays, the dance goes by it, so steps and drums never drift apart. */
export class Band {
  private ac: AudioContext | null = null;
  private out: GainNode | null = null;
  private tape: MediaStreamAudioDestinationNode | null = null;
  private noise: AudioBuffer | null = null;
  private t0 = 0;
  private step = 0;
  private spb = 0.5;
  tune = 0;

  get on() { return !!this.out; }
  /** Beats since the start of the dance, by the sound card's clock. */
  get beat() { return this.ac ? (this.ac.currentTime - this.t0) / this.spb : 0; }
  start(beat: number, bpm: number, tune: number) {
    this.ac ??= new AudioContext();
    void this.ac.resume();
    this.stop();
    this.out = this.ac.createGain();
    this.out.gain.value = 0.42;
    this.out.connect(this.ac.destination);
    if (this.tape) this.out.connect(this.tape);
    this.spb = 60 / bpm; this.tune = tune;
    this.t0 = this.ac.currentTime + 0.06 - beat * this.spb;
    this.step = Math.ceil(beat * 4);
  }
  stop() { this.out?.disconnect(); this.out = null; }
  /** Goes back or on by whole beats without missing a drum. */
  jump(beats: number) { this.t0 -= beats * this.spb; this.step += beats * 4; }
  sleep(yes: boolean) { if (this.ac) void (yes ? this.ac.suspend() : this.ac.resume()); }
  /** The sound as something that can go into a video. */
  record(): MediaStreamTrack | undefined {
    this.ac ??= new AudioContext();
    this.tape ??= this.ac.createMediaStreamDestination();
    return this.tape.stream.getAudioTracks()[0];
  }
  private tone(at: number, f: number, to: number, d: number, v: number, type: OscillatorType, cut = 0) {
    const ac = this.ac!, o = ac.createOscillator(), a = ac.createGain();
    o.type = type; o.frequency.setValueAtTime(f, at);
    if (to) o.frequency.exponentialRampToValueAtTime(to, at + d * 0.6);
    a.gain.setValueAtTime(0.0001, at); a.gain.linearRampToValueAtTime(v, at + 0.006); a.gain.exponentialRampToValueAtTime(0.0008, at + d);
    if (cut) { const l = ac.createBiquadFilter(); l.type = 'lowpass'; l.frequency.value = cut; o.connect(l).connect(a); } else o.connect(a);
    a.connect(this.out!); o.start(at); o.stop(at + d + 0.02);
  }
  private hiss(at: number, d: number, v: number, above: number) {
    const ac = this.ac!;
    if (!this.noise) { this.noise = ac.createBuffer(1, ac.sampleRate * 0.3, ac.sampleRate); const c = this.noise.getChannelData(0); for (let i = 0; i < c.length; i++) c[i] = Math.random() * 2 - 1; }
    const s = ac.createBufferSource(), f = ac.createBiquadFilter(), a = ac.createGain();
    s.buffer = this.noise; f.type = 'highpass'; f.frequency.value = above;
    a.gain.setValueAtTime(v, at); a.gain.exponentialRampToValueAtTime(0.001, at + d);
    s.connect(f).connect(a).connect(this.out!); s.start(at); s.stop(at + d);
  }
  /** Writes the next moment of music. Called for every picture. */
  play() {
    if (!this.out || !this.ac) return;
    const T = TUNES[this.tune] ?? TUNES[0]!, S = this.spb / 4, now = this.ac.currentTime;
    if (this.t0 + this.step * S < now - 0.3) this.step = Math.ceil((now - this.t0) / S);
    while (this.t0 + this.step * S < now + 0.18) {
      const s = mod(this.step, 64), i = s % 16, at = Math.max(now, this.t0 + this.step * S), chord = T.chords[s >> 4]!;
      if (T.kick[i] === 'x') this.tone(at, 150, 44, 0.22, 0.9, 'sine');
      if (T.snare[i] === 'x') { this.hiss(at, 0.16, 0.42 - T.soft * 0.4, 1500); this.tone(at, 210, 150, 0.09, 0.25, 'triangle'); }
      if (T.hat[i] === 'x') this.hiss(at, i % 4 === 2 ? 0.07 : 0.035, 0.16, 7500);
      if (T.bass[i] !== '.') this.tone(at, hz(chord[0]!), 0, 0.24, 0.42, 'triangle', 900);
      const p = T.arp[i]!; if (p !== '.') this.tone(at, hz(chord[+p]!), 0, 0.2, T.wave === 'triangle' ? 0.13 : 0.05, T.wave, 1800);
      const m = T.lead[s]; if (m) this.tone(at, hz(m), 0, 0.3 + T.soft * 0.5, T.wave === 'triangle' ? 0.16 : 0.07, T.wave === 'sawtooth' ? 'sawtooth' : 'square', T.soft > 0.3 ? 1100 : 2600);
      this.step++;
    }
  }
}
