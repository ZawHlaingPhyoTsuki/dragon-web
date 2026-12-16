class DragonAudioProcessor extends AudioWorkletProcessor {
  constructor() {
    super();
    this.rate = sampleRate;
    this.frames = 128; // not used directly; process gives quantum
    this.music = null;
    this.film = null;
    this.musicLen = 0;
    this.filmLen = 0;
    this.state = {
      mode: 0, speed: 0, flap: 0, phase: 0, cinematic: 0, stream: 0, forest: 0,
      silent: true, bell: -1, age: 20, near: 0, turn: 0
    };
    this.volume = 0; this.wind = 0; this.water = 0; this.flutter = 0;
    this.l1 = 0; this.l2 = 0; this.h1 = 0; this.h2 = 0; this.h3 = 0; this.thunder = 0;
    this.cursor = 0; this.air = 0; this.chime = -1; this.ringFrame = 0;
    this.skim = 0; this.bend = 0; this.mode = 0;
    this.prevL = 0; this.prevR = 0;
    this.rng = 146;
    this.port.onmessage = (e) => {
      const d = e.data;
      if (d.type === 'buffers') {
        this.music = d.music; this.film = d.film;
        this.musicLen = d.music ? (d.music[0].length) : 0;
        this.filmLen = d.film ? (d.film[0].length) : 0;
      } else if (d.type === 'state') {
        this.state = d.state;
      }
    };
  }
  rand() { // simple LCG like Rand-ish noise
    this.rng = (Math.imul(this.rng, 1664525) + 1013904223) | 0;
    return ((this.rng >>> 0) / 4294967296);
  }
  bell(index, t) {
    const chimeHz = [880, 1046.50, 698.456, 880, 783.99, 1174.66];
    if (index < 0 || index >= 6 || t <= 0 || t >= 2.44) return 0;
    const f = chimeHz[index] * Math.PI * 2 * t;
    const attack = this.smooth(0, .009, t) * this.smooth(2.44, 1.59, t);
    const env = Math.exp(-2.161 * t);
    const a = Math.sin(f) + .386 * Math.sin(f * 1.00263);
    const air = Math.sin(f * 2.015) + .487 * Math.sin(f * 2.79);
    const harmony = Math.sin(f * 1.4994) * this.window(.094, .182, .715, 1.771, t);
    return attack * env * (.071 * a + .036 * env * air + .043 * harmony);
  }
  smooth(a,b,x){ const t = Math.max(0, Math.min(1, (x-a)/(b-a || 1e-6))); return t*t*(3-2*t); }
  window(a,b,c,d,x){ return this.smooth(a,b,x) * (1 - this.smooth(c,d,x)); }
  limit(x,a,b){ return Math.max(a, Math.min(b, x)); }

  process(inputs, outputs) {
    const out = outputs[0];
    const L = out[0];
    const R = out[1] || out[0];
    const n = L.length;
    const s = this.state;
    const transition = this.mode !== s.mode;
    if (transition) {
      if (s.mode === 0 || s.mode === 1) this.cursor = 0; // Perched or Guided
      if (s.mode === 2) this.cursor = Math.floor(this.rate * 2); // Leap
      this.mode = s.mode;
    }
    const auto = this.mode === 1 && this.film; // Guided
    const seek = Math.floor(s.cinematic * this.rate) + n;
    if (auto && Math.abs(this.cursor - seek) > this.rate * .174) {
      this.cursor = Math.min(this.filmLen - n - 1, Math.max(0, seek));
    }
    if (this.chime !== s.bell) {
      this.chime = s.bell;
      this.ringFrame = Math.floor(Math.min(3, s.age) * this.rate);
    }
    let leftCorrection = 0, rightCorrection = 0;
    const perch = this.mode === 0;
    const wave = s.flap * Math.pow(this.limit(-Math.cos(s.phase - .32), 0, 1), 3);
    for (let i = 0; i < n; i++) {
      this.volume += .0024 * ((s.silent ? 0 : 1) - this.volume);
      this.wind += .00017 * (s.speed - this.wind);
      this.water += .00016 * (s.stream - this.water);
      this.flutter += .00029 * (wave - this.flutter);
      const n1 = this.rand() * 2 - 1, n2 = this.rand() * 2 - 1;
      this.l1 += .011 * (n1 - this.l1); this.l2 += .011 * (n2 - this.l2);
      this.h1 += .193 * (n1 - this.h1); this.h2 += .221 * (n2 - this.h2); this.h3 += .737 * (n1 - this.h3);
      this.thunder += .0025 * (this.l1 - this.l2 - this.thunder);
      const rustle = s.forest * (.46 + .53 * Math.sin(this.air * .001299));
      const a = .13 + .37 * this.wind + 1.12 * this.flutter;
      const b = .013 + .039 * this.wind + .17 * this.flutter + .122 * this.water + .013 * rustle;
      const stereo = (.04 + .13 * this.flutter) * this.thunder + .013 * this.h3 * (rustle + this.water);
      let l = this.l1 * a + this.h1 * b + stereo;
      let r = this.l2 * a + this.h2 * b + stereo;
      if (auto && this.film && this.cursor < this.filmLen) {
        l = this.film[0][this.cursor]; r = this.film[1][this.cursor];
      } else if (!perch && this.music && this.musicLen > 0) {
        const idx = this.cursor % this.musicLen;
        l += this.music[0][idx] * .812;
        r += this.music[1][idx] * .812;
      } else if (perch) {
        const t = ((this.air % 672000) / this.rate);
        const x = t % 7;
        const bell = Math.sin(6.28318 * 587.33 * x) + .43 * Math.sin(6.28318 * 1175.12 * x);
        const perchBell = bell * this.smooth(0, .018, x) * Math.exp(-Math.pow(x/1.93*2,2)) * .025;
        const bass = .041 * Math.sin(6.28318 * 73.416 * t) * this.smooth(0, .71, t) * this.smooth(14, 12.5, t);
        l += bass + perchBell; r += bass + perchBell * .66;
      }
      if (!auto && !perch) {
        this.skim += .00028 * (s.near * s.speed - this.skim);
        this.bend += .00021 * (s.turn - this.bend);
        const rush = (.21 * (this.l1 - this.l2) + .056 * (this.h1 + this.h2) + .031 * this.h3) * this.skim;
        l += rush * (1 + .475 * this.bend); r += rush * (1 - .475 * this.bend);
        if (this.chime >= 0 && this.ringFrame < this.rate * 2.7) {
          const t = this.ringFrame / this.rate;
          const clear = this.bell(this.chime, t);
          const reply = this.bell(this.chime, t - .162) * .285;
          const pan = this.chime % 2 === 0 ? .68 : 1.23;
          l += pan * clear + (2 - pan) * reply; r += (2 - pan) * clear + pan * reply;
          if (!s.silent) this.ringFrame++;
        }
      }
      l *= this.volume; r *= this.volume;
      if (i === 0 && transition) {
        leftCorrection = this.prevL - l;
        rightCorrection = this.prevR - r;
      }
      l = this.limit(l + leftCorrection, -.967, .967);
      r = this.limit(r + rightCorrection, -.967, .967);
      leftCorrection *= .9902; rightCorrection *= .9902;
      L[i] = l; R[i] = r;
      this.prevL = l; this.prevR = r;
      if (!s.silent) { this.cursor++; if (this.musicLen > 0 && this.cursor >= this.musicLen && !auto) this.cursor = 0; this.air = (this.air + 1) % 672000; }
      if (auto && this.film && this.cursor >= this.filmLen) this.cursor = this.filmLen - 1;
    }
    return true;
  }
}
registerProcessor('dragon-audio', DragonAudioProcessor);
