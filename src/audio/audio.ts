import { FlightState, type Flight } from "../flight/flight.ts";

export class GameAudio {
  private ctx: AudioContext | null = null;
  private node: AudioWorkletNode | null = null;
  private started = false;
  private muted = false;
  private ready = false;
  private hidden = false;
  private lastState: any = { mode:0, speed:0, flap:0, phase:0, cinematic:0, stream:0, forest:0, silent:true, bell:-1, age:20, near:0, turn:0 };

  get isMuted(): boolean { return this.muted; }

  setMuted(v: boolean): void {
    this.muted = v;
    this.syncState(null);
  }

  toggleMute(): void {
    this.muted = !this.muted;
    this.syncState(null);
  }

  async start(): Promise<void> {
    if (this.started) {
      if (this.ctx?.state === "suspended") await this.ctx.resume();
      return;
    }
    this.started = true;
    try {
      this.ctx = new AudioContext({ sampleRate: 48000 });
      await this.ctx.audioWorklet.addModule("/audio-worklet.js");
      this.node = new AudioWorkletNode(this.ctx, "dragon-audio", { outputChannelCount: [2] });
      this.node.connect(this.ctx.destination);
      const [music, film] = await Promise.all([this.loadWav("/data/Music.wav"), this.loadWav("/data/Journey.wav")]);
      this.node.port.postMessage({ type: "buffers", music, film }, this.transferables(music, film));
      this.ready = true;
      if (this.ctx.state === "suspended") await this.ctx.resume();
    } catch (err) {
      console.warn("Audio unavailable:", err);
    }
  }

  private transferables(music: Float32Array[] | null, film: Float32Array[] | null): Transferable[] {
    const out: Transferable[] = [];
    if (music) for (const c of music) out.push(c.buffer);
    if (film) for (const c of film) out.push(c.buffer);
    return out;
  }

  private async loadWav(url: string): Promise<Float32Array[] | null> {
    if (!this.ctx) return null;
    try {
      const res = await fetch(url);
      if (!res.ok) return null;
      const buf = await res.arrayBuffer();
      const decoded = await this.ctx.decodeAudioData(buf.slice(0));
      const channels: Float32Array[] = [];
      for (let i = 0; i < decoded.numberOfChannels; i++) channels.push(decoded.getChannelData(i).slice(0));
      if (channels.length === 1) channels.push(channels[0].slice(0));
      return [channels[0], channels[1]];
    } catch {
      return null;
    }
  }

  update(flight: Flight): void { this.syncState(flight); }

  private fireGain: GainNode | null = null;
  private fireTone: BiquadFilterNode | null = null;

  /** Roaring flame noise for the dragon's breath; level is 0..1. */
  setFire(level: number): void {
    const ctx = this.ctx;
    if (!ctx) return;
    if (!this.fireGain) {
      if (level <= 0) return;
      // Brown-ish noise loop: a deep rumble with a hissing top.
      const len = ctx.sampleRate * 2;
      const buf = ctx.createBuffer(1, len, ctx.sampleRate);
      const data = buf.getChannelData(0);
      let last = 0;
      for (let i = 0; i < len; i++) {
        const w = Math.random() * 2 - 1;
        last = (last + 0.06 * w) / 1.06;
        data[i] = last * 3.2 + w * 0.18;
      }
      const src = ctx.createBufferSource();
      src.buffer = buf;
      src.loop = true;
      this.fireTone = ctx.createBiquadFilter();
      this.fireTone.type = "lowpass";
      this.fireTone.Q.value = 0.8;
      this.fireGain = ctx.createGain();
      this.fireGain.gain.value = 0;
      src.connect(this.fireTone).connect(this.fireGain).connect(ctx.destination);
      src.start();
    }
    const silent = this.muted || this.hidden;
    const now = ctx.currentTime;
    const flicker = 0.85 + 0.15 * Math.random();
    this.fireGain.gain.setTargetAtTime(silent ? 0 : 0.55 * level * flicker, now, 0.05);
    this.fireTone!.frequency.setTargetAtTime(300 + 2600 * level * flicker, now, 0.05);
  }

  private syncState(flight: Flight | null): void {
    if (!this.node || !this.ready) return;
    if (!flight) {
      this.node.port.postMessage({ type: "state", state: { ...this.lastState, silent: this.muted || this.hidden } });
      return;
    }
    const a = flight.pose;
    const y = smooth(65, 11, a.p.y);
    const falls = window(910, 972, 1514, 1644, a.p.z) * smooth(131, 34, Math.abs(a.p.x)) * y;
    const forest = window(529, 636, 907, 983, a.p.z) * smooth(193, 27, Math.abs(a.p.x)) * y;
    const mode = flight.mode === FlightState.Perched ? 0
      : flight.mode === FlightState.Guided ? 1
      : flight.mode === FlightState.Leap ? 2
      : flight.mode === FlightState.Free ? 3 : 4;
    this.lastState = {
      mode, speed: clamp01(a.speed / 86), flap: a.flap, phase: a.phase,
      cinematic: flight.cinematic, stream: falls, forest,
      silent: this.muted || this.hidden || flight.paused,
      bell: flight.bell, age: flight.bellTime, near: flight.Skimming, turn: a.bank,
    };
    this.node.port.postMessage({ type: "state", state: this.lastState });
  }

  handleVisibility(): void {
    this.hidden = document.visibilityState === "hidden";
    if (this.ctx) {
      if (this.hidden) void this.ctx.suspend();
      else if (this.started) void this.ctx.resume();
    }
    this.syncState(null);
  }
}

function clamp01(x: number): number { return Math.max(0, Math.min(1, x)); }
function smooth(a: number, b: number, x: number): number { const t = clamp01((x - a) / (b - a || 1e-6)); return t * t * (3 - 2 * t); }
function window(a: number, b: number, c: number, d: number, x: number): number { return smooth(a, b, x) * (1 - smooth(c, d, x)); }
