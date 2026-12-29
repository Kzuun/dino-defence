/** All lyd lages i koden, så det er ingen lydfiler med lisens å holde styr på. */
export class Sfx {
  private ctx: AudioContext | null = null;
  private out!: GainNode;
  private noise!: AudioBuffer;
  private last = new Map<string, number>();
  private volume = 0.6;
  listener = { x: 0, z: 0, yaw: 0 };

  start() {
    if (this.ctx) { void this.ctx.resume(); return; }
    try { this.ctx = new AudioContext(); } catch { return; }
    const c = this.ctx, comp = c.createDynamicsCompressor();
    this.out = c.createGain(); this.out.gain.value = this.volume; this.out.connect(comp); comp.connect(c.destination);
    this.noise = c.createBuffer(1, c.sampleRate * 2, c.sampleRate);
    const d = this.noise.getChannelData(0); for (let i = 0; i < d.length; i++) d[i] = Math.random() * 2 - 1;
    this.ambient();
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
    setInterval(() => { if (c.state !== 'running' || Math.random() > 0.4) return; const b = 1500 + Math.random() * 1400; for (let i = 0; i < 3; i++) this.tone({ t: 0.12, f: b, f2: b * 1.25, g: 0.018, delay: i * 0.17 }); }, 4000);
  }
  play(name: string, x?: number, z?: number) {
    if (!this.ctx || this.ctx.state !== 'running') return;
    const now = this.ctx.currentTime, gap = name === 'flame' || name === 'frost' || name === 'ice' || name === 'fence' ? 0.09 : name === 'hit' ? 0.05 : 0.03;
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
