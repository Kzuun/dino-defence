/** All lyd lages i koden, så det er ingen lydfiler med lisens å holde styr på. */
export class Sfx {
  private ctx: AudioContext | null = null;
  private out!: GainNode;
  private noise!: AudioBuffer;
  private last = new Map<string, number>();
  private volume = 0.6;
  private song!: GainNode; private songVol = 0.5; private wet!: GainNode; private step = 0; private nextAt = 0; private heat = 0; private rainGain: GainNode | null = null;
  /** Hva musikken skal gjøre: 0 er ro, 1 er full kamp. Settes hvert bilde. */
  mood = { on: false, heat: 0, boss: false, night: 0, storm: 0, stage: 0 };
  setMusic(v: number) { this.songVol = v; if (this.ctx) this.song.gain.value = v * 0.55; }
  /** Musikken spilles av denne steg for steg, og får flere lag når det koker. */
  private music() {
    const c = this.ctx!, L = this.mood; if (c.state !== 'running') return; this.heat += ((L.on ? L.heat : 0) - this.heat) * 0.02; if (this.rainGain) this.rainGain.gain.value = 0.13 * L.storm;
    if (!L.on || this.songVol <= 0) { this.nextAt = c.currentTime + 0.1; return; } if (this.nextAt < c.currentTime - 0.3) this.nextAt = c.currentTime + 0.05;
    while (this.nextAt < c.currentTime + 0.14) {
      const h = L.boss ? 1 : this.heat, bpm = L.boss ? 138 : 84 + 34 * h, d = 60 / bpm / 4, t = this.nextAt, s = this.step % 16, bar = Math.floor(this.step / 16), root = [45, 43, 48, 41, 46, 44, 40, 42, 47, 45, 50][L.stage] - (L.night > 0.5 ? 2 : 0), ch = (L.boss ? [0, 1, 0, -2] : [0, -4, 3, -2])[bar % 4], minor = L.boss || ch === 0, tri = [0, minor ? 3 : 4, 7];
      if (s === 0) for (const n of tri) this.note(root + 12 + ch + n, t, d * 17, 0.05 + 0.02 * h, 'triangle', 900 + 900 * h, 0.5);
      if (h < 0.3 && (s === 0 || s === 6 || s === 12 || (s === 10 && bar % 2)) && (this.step * 7 + bar) % 5) this.note(root + 24 + ch + [0, 7, 12, tri[1], 14][(this.step * 3 + bar * 5) % 5], t, d * 5, 0.045, 'sine', 3000, 0.02);
      if (h > 0.18 && (s % 8 === 0 || (h > 0.5 && s % 2 === 0) || (h > 0.3 && s % 8 === 6))) this.note(root - 12 + ch + (s === 14 ? 7 : 0), t, d * 1.7, 0.16, 'sawtooth', 240 + 420 * h, 0.01);
      if (h > 0.25 && (s % 8 === 0 || (h > 0.7 && s === 10))) this.drum(t, 0.4 + 0.2 * h);
      if (h > 0.4 && s % 8 === 4) this.hiss(t, 0.16, 1700, 0.13 + 0.07 * h, 'bandpass'); if (h > 0.45 && (s % 4 === 2 || (h > 0.75 && s % 2))) this.hiss(t, 0.045, 7500, 0.045 * h, 'highpass');
      if (h > 0.6 && s % 2 === 0) this.note(root + 24 + ch + [0, 7, 12, 7, tri[1] + 12, 12, 7, tri[1]][(s / 2 + bar) % 8], t, d * 1.5, 0.035 * h, 'square', 2200, 0.005);
      if (L.boss && (s === 0 || s === 3 || s === 6)) for (const n of [0, 7, 12]) this.note(root + ch + n, t, d * 2.4, 0.075, 'sawtooth', 1300, 0.01);
      this.step++; this.nextAt += d;
    }
  }
  private note(m: number, t: number, len: number, g: number, type: OscillatorType, cut: number, soft: number) { const c = this.ctx!, o = c.createOscillator(), f = c.createBiquadFilter(), a = c.createGain(); o.type = type; o.frequency.value = 440 * 2 ** ((m - 69) / 12); o.detune.value = Math.random() * 8 - 4; f.type = 'lowpass'; f.frequency.value = cut; a.gain.setValueAtTime(0.0001, t); a.gain.linearRampToValueAtTime(g, t + Math.max(0.006, soft)); a.gain.linearRampToValueAtTime(0.0001, t + len); o.connect(f).connect(a).connect(this.song); o.start(t); o.stop(t + len + 0.02); }
  private drum(t: number, g: number) { const c = this.ctx!, o = c.createOscillator(), a = c.createGain(); o.frequency.setValueAtTime(130, t); o.frequency.exponentialRampToValueAtTime(42, t + 0.13); a.gain.setValueAtTime(g, t); a.gain.exponentialRampToValueAtTime(0.001, t + 0.26); o.connect(a).connect(this.song); o.start(t); o.stop(t + 0.28); }
  private hiss(t: number, len: number, freq: number, g: number, type: BiquadFilterType) { const c = this.ctx!, s = c.createBufferSource(), f = c.createBiquadFilter(), a = c.createGain(); s.buffer = this.noise; f.type = type; f.frequency.value = freq; a.gain.setValueAtTime(g, t); a.gain.exponentialRampToValueAtTime(0.0008, t + len); s.connect(f).connect(a).connect(this.song); s.start(t, Math.random()); s.stop(t + len); }
  listener = { x: 0, z: 0, yaw: 0 };

  start() {
    if (this.ctx) { void this.ctx.resume(); return; }
    try { this.ctx = new AudioContext(); } catch { return; }
    const c = this.ctx, comp = c.createDynamicsCompressor();
    this.out = c.createGain(); this.out.gain.value = this.volume; this.out.connect(comp); comp.connect(c.destination);
    this.noise = c.createBuffer(1, c.sampleRate * 2, c.sampleRate);
    const d = this.noise.getChannelData(0); for (let i = 0; i < d.length; i++) d[i] = Math.random() * 2 - 1;
    this.song = c.createGain(); this.song.gain.value = this.songVol * 0.55; this.song.connect(this.out); this.ambient(); setInterval(() => this.music(), 40);
  }
  setVolume(v: number) { this.volume = v; if (this.ctx) this.out.gain.value = v; }
  suspend(on: boolean) { if (this.ctx) void (on ? this.ctx.suspend() : this.ctx.resume()); }

  private at(x?: number, z?: number): { node: AudioNode; gain: number } {
    if (x === undefined || z === undefined) return { node: this.out, gain: 1 };
    const dx = x - this.listener.x, dz = z - this.listener.z, d = Math.hypot(dx, dz), y = this.listener.yaw;
    const pan = this.ctx!.createStereoPanner(); pan.pan.value = d < 1 ? 0 : 0.8 * (-dx * Math.cos(y) + dz * Math.sin(y)) / d;
    pan.connect(this.out);
    return { node: pan, gain: 1 / (1 + (d / 14) ** 2) };
  }
  private burst(o: { t: number; f: number; f2?: number; q?: number; g: number; type?: BiquadFilterType; x?: number; z?: number; delay?: number }) {
    const c = this.ctx!, now = c.currentTime + (o.delay ?? 0), s = c.createBufferSource(), f = c.createBiquadFilter(), g = c.createGain(), at = this.at(o.x, o.z);
    s.buffer = this.noise; f.type = o.type ?? 'lowpass'; f.Q.value = o.q ?? 0.7;
    f.frequency.setValueAtTime(o.f, now); f.frequency.exponentialRampToValueAtTime(o.f2 ?? o.f * 0.3, now + o.t);
    g.gain.setValueAtTime(o.g * at.gain, now); g.gain.exponentialRampToValueAtTime(0.0008, now + o.t);
    s.connect(f).connect(g).connect(at.node); s.start(now, Math.random()); s.stop(now + o.t);
  }
  private tone(o: { t: number; f: number; f2?: number; g: number; type?: OscillatorType; x?: number; z?: number; delay?: number; vib?: number }) {
    const c = this.ctx!, now = c.currentTime + (o.delay ?? 0), s = c.createOscillator(), g = c.createGain(), at = this.at(o.x, o.z);
    s.type = o.type ?? 'sine'; s.frequency.setValueAtTime(o.f, now); s.frequency.exponentialRampToValueAtTime(o.f2 ?? o.f, now + o.t);
    if (o.vib) { const l = c.createOscillator(), lg = c.createGain(); l.frequency.value = 23; lg.gain.value = o.vib; l.connect(lg).connect(s.frequency); l.start(now); l.stop(now + o.t); }
    g.gain.setValueAtTime(0.0008, now); g.gain.exponentialRampToValueAtTime(Math.max(0.001, o.g * at.gain), now + Math.min(0.03, o.t / 4)); g.gain.exponentialRampToValueAtTime(0.0008, now + o.t);
    s.connect(g).connect(at.node); s.start(now); s.stop(now + o.t);
  }
  private ambient() { // vind og innimellom en fugl
    const c = this.ctx!, s = c.createBufferSource(), f = c.createBiquadFilter(), g = c.createGain();
    s.buffer = this.noise; s.loop = true; f.type = 'lowpass'; f.frequency.value = 380; g.gain.value = 0.035; s.connect(f).connect(g).connect(this.out); s.start();
    { const r = c.createBufferSource(), q = c.createBiquadFilter(); this.rainGain = c.createGain(); r.buffer = this.noise; r.loop = true; q.type = 'highpass'; q.frequency.value = 1400; this.rainGain.gain.value = 0; r.connect(q).connect(this.rainGain).connect(this.out); r.start(); }
    setInterval(() => { if (c.state !== 'running' || Math.random() > 0.4) return; const b = 1500 + Math.random() * 1400; for (let i = 0; i < 3; i++) this.tone({ t: 0.12, f: b, f2: b * 1.25, g: 0.018, delay: i * 0.17 }); }, 4000);
  }
  play(name: string, x?: number, z?: number) {
    if (!this.ctx || this.ctx.state !== 'running') return;
    const now = this.ctx.currentTime, gap = name === 'flame' || name === 'frost' || name === 'ice' || name === 'fence' ? 0.09 : name === 'step' ? 0.12 : name === 'bigstep' ? 0.2 : name === 'hit' ? 0.05 : 0.03;
    if (now - (this.last.get(name) ?? -1) < gap) return;
    this.last.set(name, now);
    const p = { x, z };
    switch (name) {
      case 'rifle': this.burst({ t: 0.16, f: 3800, g: 0.42, ...p }); this.tone({ t: 0.09, f: 210, f2: 60, g: 0.35, ...p }); break;
      case 'mg': this.burst({ t: 0.11, f: 2600, g: 0.34, ...p }); this.tone({ t: 0.07, f: 150, f2: 55, g: 0.35, ...p }); break;
      case 'cannon': this.burst({ t: 0.5, f: 1100, g: 0.6, ...p }); this.tone({ t: 0.4, f: 120, f2: 32, g: 0.7, ...p }); break;
      case 'flame': this.burst({ t: 0.28, f: 900, f2: 500, g: 0.16, type: 'bandpass', ...p }); break;
      case 'smg': this.burst({ t: 0.08, f: 3400, g: 0.28, ...p }); this.tone({ t: 0.05, f: 260, f2: 90, g: 0.22, ...p }); break;
      case 'shotgun': this.burst({ t: 0.32, f: 2300, f2: 200, g: 0.6, ...p }); this.tone({ t: 0.16, f: 130, f2: 40, g: 0.5, ...p }); break;
      case 'heavy': this.burst({ t: 0.3, f: 3200, f2: 300, g: 0.5, ...p }); this.tone({ t: 0.18, f: 170, f2: 45, g: 0.5, ...p }); break;
      case 'sniper': this.burst({ t: 0.6, f: 4200, f2: 180, g: 0.62, ...p }); this.tone({ t: 0.25, f: 150, f2: 35, g: 0.6, ...p }); break;
      case 'bow': this.tone({ t: 0.16, f: 330, f2: 110, g: 0.3, type: 'triangle', ...p }); this.burst({ t: 0.12, f: 2600, g: 0.2, type: 'bandpass', ...p }); break;
      case 'rail': this.tone({ t: 0.5, f: 1800, f2: 70, g: 0.3, type: 'sawtooth', ...p }); this.burst({ t: 0.5, f: 3000, f2: 120, g: 0.5, ...p }); break;
      case 'thump': this.tone({ t: 0.2, f: 190, f2: 55, g: 0.6, ...p }); this.burst({ t: 0.14, f: 900, g: 0.35, ...p }); break;
      case 'laser': this.tone({ t: 0.1, f: 1500, f2: 420, g: 0.13, type: 'sawtooth', ...p }); break;
      case 'plasma': this.tone({ t: 0.2, f: 700, f2: 130, g: 0.24, type: 'square', ...p }); this.burst({ t: 0.14, f: 1300, g: 0.2, ...p }); break;
      case 'zap': this.tone({ t: 0.16, f: 900, f2: 200, g: 0.16, type: 'sawtooth', vib: 400, ...p }); this.burst({ t: 0.16, f: 5200, g: 0.25, type: 'highpass', ...p }); break;
      case 'frost': this.burst({ t: 0.25, f: 4200, f2: 2600, g: 0.12, type: 'bandpass', ...p }); break;
      case 'open': this.tone({ t: 0.35, f: 120, f2: 210, g: 0.16, type: 'sawtooth', vib: 18, ...p }); this.burst({ t: 0.1, f: 900, g: 0.25, ...p }); break;
      case 'close': this.tone({ t: 0.25, f: 200, f2: 110, g: 0.14, type: 'sawtooth', vib: 18, ...p }); this.burst({ t: 0.14, f: 700, g: 0.45, delay: 0.2, ...p }); break;
      case 'boom': this.burst({ t: 0.9, f: 900, f2: 60, g: 0.8, ...p }); this.tone({ t: 0.7, f: 80, f2: 25, g: 0.8, ...p }); break;
      case 'hit': this.burst({ t: 0.05, f: 1800, g: 0.16, type: 'bandpass' }); break;
      case 'crit': this.tone({ t: 0.09, f: 1250, f2: 900, g: 0.12, type: 'triangle' }); break;
      case 'raptor': this.tone({ t: 0.32, f: 900 + Math.random() * 300, f2: 420, g: 0.16, type: 'sawtooth', vib: 90, ...p }); break;
      case 'ptero': this.tone({ t: 0.4, f: 1500, f2: 800, g: 0.17, type: 'sawtooth', vib: 160, ...p }); break;
      case 'digger': this.tone({ t: 0.45, f: 420, f2: 190, g: 0.2, type: 'sawtooth', vib: 40, ...p }); break;
      case 'dug': this.burst({ t: 0.6, f: 500, f2: 90, g: 0.6, ...p }); break;
      case 'stego': this.tone({ t: 0.8, f: 105, f2: 60, g: 0.38, type: 'sawtooth', vib: 10, ...p }); break;
      case 'apato': this.tone({ t: 2, f: 95, f2: 42, g: 0.7, type: 'sawtooth', vib: 8, ...p }); break;
      case 'clank': this.tone({ t: 0.07, f: 2100, f2: 1500, g: 0.09, type: 'triangle' }); break;
      case 'trike': this.tone({ t: 0.7, f: 130, f2: 75, g: 0.35, type: 'sawtooth', vib: 14, ...p }); break;
      case 'trex': this.tone({ t: 1.7, f: 170, f2: 48, g: 0.7, type: 'sawtooth', vib: 26, ...p }); this.burst({ t: 1.6, f: 700, f2: 160, g: 0.5, type: 'bandpass', ...p }); break;
      case 'spitter': this.tone({ t: 0.35, f: 620, f2: 240, g: 0.2, type: 'sawtooth', vib: 210, ...p }); this.burst({ t: 0.3, f: 2600, f2: 900, g: 0.22, type: 'bandpass', ...p }); break;
      case 'alpha': this.tone({ t: 0.9, f: 260, f2: 480, g: 0.3, type: 'sawtooth', vib: 60, ...p }); this.tone({ t: 0.7, f: 390, f2: 200, g: 0.22, type: 'sawtooth', vib: 40, delay: 0.75, ...p }); break;
      case 'king': this.tone({ t: 2.4, f: 120, f2: 34, g: 0.8, type: 'sawtooth', vib: 30, ...p }); this.tone({ t: 2.2, f: 181, f2: 50, g: 0.4, type: 'square', vib: 18, ...p }); this.burst({ t: 2.2, f: 900, f2: 130, g: 0.6, type: 'bandpass', ...p }); break;
      case 'gold': [1047, 1319, 1568, 2093].forEach((f, i) => this.tone({ t: 0.3, f, g: 0.09, type: 'triangle', delay: i * 0.05, ...p })); break;
      case 'pet': this.tone({ t: 0.12, f: 700, f2: 1150, g: 0.16, type: 'triangle', vib: 40 }); this.tone({ t: 0.16, f: 900, f2: 1400, g: 0.14, type: 'triangle', delay: 0.14 }); break;
      case 'petdown': this.tone({ t: 0.6, f: 900, f2: 300, g: 0.18, type: 'triangle', vib: 60, ...p }); break;
      case 'bite': this.burst({ t: 0.07, f: 1500, g: 0.25, type: 'bandpass', ...p }); this.tone({ t: 0.14, f: 520, f2: 260, g: 0.13, type: 'sawtooth', vib: 90, ...p }); break;
      case 'step': this.burst({ t: 0.12, f: 260, f2: 70, g: 0.4, ...p }); break;
      case 'bigstep': this.burst({ t: 0.3, f: 190, f2: 45, g: 0.9, ...p }); this.tone({ t: 0.25, f: 62, f2: 30, g: 0.7, ...p }); break;
      case 'thud': this.burst({ t: 0.35, f: 320, f2: 50, g: 0.7, ...p }); this.tone({ t: 0.22, f: 80, f2: 35, g: 0.5, ...p }); break;
      case 'roll': this.burst({ t: 0.3, f: 500, f2: 1500, g: 0.22, type: 'bandpass' }); break;
      case 'dodge': this.tone({ t: 0.18, f: 700, f2: 1400, g: 0.13, type: 'triangle' }); break;
      case 'swing': this.burst({ t: 0.18, f: 700, f2: 2400, g: 0.2, type: 'bandpass' }); break;
      case 'smack': this.burst({ t: 0.14, f: 900, g: 0.5 }); this.tone({ t: 0.12, f: 170, f2: 70, g: 0.5 }); break;
      case 'acid': this.burst({ t: 0.7, f: 3400, f2: 700, g: 0.3, type: 'bandpass', ...p }); this.tone({ t: 0.2, f: 240, f2: 90, g: 0.25, ...p }); break;
      case 'glass': [2600, 3300, 4100].forEach((f, i) => this.tone({ t: 0.12, f, f2: f * 0.8, g: 0.07, type: 'triangle', delay: i * 0.02, ...p })); break;
      case 'flare': this.burst({ t: 1.4, f: 2600, f2: 1900, g: 0.22, type: 'bandpass', ...p }); break;
      case 'hurl': this.burst({ t: 0.12, f: 500, g: 0.4, ...p }); this.tone({ t: 0.3, f: 90, f2: 240, g: 0.3, type: 'triangle', ...p }); break;
      case 'cry': [147, 220, 294].forEach((f, i) => this.tone({ t: 1.1 - i * 0.2, f, f2: f * 1.02, g: 0.2, type: 'sawtooth', vib: 5, delay: i * 0.12 })); break;
      case 'strike': this.tone({ t: 1.3, f: 1600, f2: 260, g: 0.18, type: 'sine' }); this.burst({ t: 1.3, f: 400, f2: 1600, g: 0.2, type: 'bandpass' }); break;
      case 'shield': this.tone({ t: 0.8, f: 180, f2: 540, g: 0.25, type: 'triangle', vib: 12 }); break;
      case 'thunder': this.burst({ t: 0.12, f: 5000, g: 0.4, type: 'highpass', ...p }); this.burst({ t: 2.4, f: 420, f2: 45, g: 0.9, delay: 0.06, ...p }); break;
      case 'combo': [784, 1175].forEach((f, i) => this.tone({ t: 0.14, f, g: 0.1, type: 'triangle', delay: i * 0.06 })); break;
      case 'award': [523, 784, 1047].forEach((f, i) => this.tone({ t: 0.4, f, g: 0.13, type: 'triangle', delay: i * 0.1 })); break;
      case 'trader': [659, 988, 659, 988].forEach((f, i) => this.tone({ t: 0.5, f, g: 0.08, delay: i * 0.16 })); break;
      case 'intro': [55, 52, 49].forEach((m, i) => [0, 7, 12].forEach(n => this.tone({ t: 0.9, f: 440 * 2 ** ((m + n - 81) / 12), g: 0.2, type: 'sawtooth', delay: i * 0.45 }))); break;
      case 'structhit': this.burst({ t: 0.18, f: 700, g: 0.4, ...p }); this.tone({ t: 0.12, f: 180, f2: 90, g: 0.22, type: 'square', ...p }); break;
      case 'destroyed': this.burst({ t: 0.8, f: 1500, f2: 120, g: 0.6, ...p }); break;
      case 'place': this.tone({ t: 0.1, f: 190, f2: 120, g: 0.4, type: 'square' }); this.burst({ t: 0.12, f: 1500, g: 0.25 }); break;
      case 'upgrade': [520, 660, 880].forEach((f, i) => this.tone({ t: 0.16, f, g: 0.14, type: 'triangle', delay: i * 0.07 })); break;
      case 'sell': this.tone({ t: 0.15, f: 600, f2: 300, g: 0.15, type: 'triangle' }); break;
      case 'detach': this.burst({ t: 0.12, f: 2400, g: 0.3, type: 'bandpass' }); this.tone({ t: 0.2, f: 260, f2: 420, g: 0.2, type: 'square', delay: 0.06 }); break;
      case 'attach': this.tone({ t: 0.15, f: 420, f2: 210, g: 0.2, type: 'square' }); this.burst({ t: 0.12, f: 2400, g: 0.3, type: 'bandpass', delay: 0.08 }); break;
      case 'repair': this.burst({ t: 0.06, f: 3200, g: 0.12, type: 'bandpass' }); break;
      case 'reload': this.burst({ t: 0.05, f: 2600, g: 0.16, type: 'bandpass' }); break;
      case 'empty': this.burst({ t: 0.04, f: 3500, g: 0.16, type: 'bandpass' }); break;
      case 'ouch': this.tone({ t: 0.18, f: 240, f2: 130, g: 0.3, type: 'triangle' }); this.burst({ t: 0.12, f: 900, g: 0.25 }); break;
      case 'corehit': this.tone({ t: 0.35, f: 300, f2: 220, g: 0.25, type: 'square', ...p }); break;
      case 'wave': [196, 196, 262].forEach((f, i) => this.tone({ t: i === 2 ? 0.9 : 0.25, f, g: 0.2, type: 'sawtooth', delay: i * 0.3 })); break;
      case 'cleared': [392, 494, 587, 784].forEach((f, i) => this.tone({ t: 0.35, f, g: 0.15, type: 'triangle', delay: i * 0.12 })); break;
      case 'lost': [330, 262, 196, 131].forEach((f, i) => this.tone({ t: 0.6, f, g: 0.2, type: 'sawtooth', delay: i * 0.3 })); break;
      case 'level': [660, 880, 1100].forEach((f, i) => this.tone({ t: 0.2, f, g: 0.12, delay: i * 0.09 })); break;
      case 'magout': this.burst({ t: 0.05, f: 2400, g: 0.2, type: 'bandpass' }); this.burst({ t: 0.09, f: 700, g: 0.18, delay: 0.42 }); break;
      case 'magin': this.burst({ t: 0.04, f: 1700, g: 0.26, type: 'bandpass' }); this.tone({ t: 0.05, f: 320, f2: 190, g: 0.12, type: 'square' }); break;
      case 'ice': this.burst({ t: 0.25, f: 4200, f2: 2600, g: 0.1, type: 'bandpass', ...p }); break;
      case 'volt': this.tone({ t: 0.2, f: 760, f2: 140, g: 0.18, type: 'sawtooth', vib: 420, ...p }); this.burst({ t: 0.2, f: 5600, g: 0.26, type: 'highpass', ...p }); break;
      case 'fence': this.burst({ t: 0.1, f: 6200, g: 0.16, type: 'highpass', ...p }); break;
      case 'spike': this.burst({ t: 0.09, f: 3000, g: 0.25, type: 'bandpass', ...p }); this.tone({ t: 0.1, f: 1200, f2: 500, g: 0.09, type: 'triangle', ...p }); break;
      case 'forge': [0, 0.22, 0.44].forEach(d => { this.tone({ t: 0.35, f: 1450, f2: 1380, g: 0.16, type: 'triangle', delay: d }); this.burst({ t: 0.05, f: 4200, g: 0.3, type: 'bandpass', delay: d }); }); break;
      case 'bone': [880, 1175].forEach((f, i) => this.tone({ t: 0.16, f, g: 0.1, type: 'triangle', delay: i * 0.06, ...p })); break;
      case 'part': [523, 659, 784, 1047, 1319].forEach((f, i) => this.tone({ t: 0.6, f, g: 0.12, delay: i * 0.1 })); break;
      case 'portal': this.tone({ t: 1.6, f: 90, f2: 620, g: 0.25, type: 'sawtooth', vib: 30 }); this.burst({ t: 1.6, f: 300, f2: 3600, g: 0.3, type: 'bandpass' }); break;
      case 'ui': this.tone({ t: 0.05, f: 700, g: 0.08, type: 'triangle' }); break;
      case 'no': this.tone({ t: 0.12, f: 160, g: 0.18, type: 'square' }); break;
    }
  }
}
