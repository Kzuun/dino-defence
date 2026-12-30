/** Samler mus, tastatur og controller til ett sett handlinger, og husker hva som ble brukt sist. */
export type Action = 'fire' | 'aim' | 'jump' | 'sprint' | 'reload' | 'interact' | 'repair' | 'drop' | 'build' | 'start' | 'perk' | 'pause' | 'help' | 'swap' | 'speed' | 'auto' | 'map'
  | 'place' | 'cancel' | 'upgrade' | 'sell' | 'next' | 'prev' | 'up' | 'down' | 'left' | 'right' | 'ok'
  | 'roll' | 'melee' | 'throw' | 'swapthrow' | 'ab1' | 'ab2' | 'ab3' | 'pet' | 'fixall' | 'diary' | 'move' | 'undo';
const KEYS: Record<string, Action[]> = {
  Space: ['jump'], ShiftLeft: ['sprint'], ShiftRight: ['sprint'], KeyR: ['reload'], KeyE: ['interact'], KeyF: ['repair'], KeyQ: ['drop', 'melee'], KeyC: ['roll', 'move'], KeyZ: ['swapthrow', 'undo'], KeyY: ['pet'], KeyJ: ['fixall'], KeyL: ['diary'],
  KeyB: ['build'], KeyG: ['start'], KeyT: ['perk'], KeyH: ['help'], Escape: ['pause'], KeyU: ['upgrade'], KeyX: ['sell', 'throw'], KeyV: ['speed'], KeyN: ['auto'], KeyM: ['map'],
  ArrowUp: ['up'], ArrowDown: ['down'], ArrowLeft: ['left'], ArrowRight: ['right'], Enter: ['ok'],
};
const MOUSE: Record<number, Action[]> = { 0: ['fire', 'place'], 2: ['aim'] };
/** Standardoppsett: 0 A, 1 B, 2 X, 3 Y, 4 LB, 5 RB, 6 LT, 7 RT, 8 visning, 9 meny, 10 venstre spak, 12-15 styrekryss */
const PAD: Record<number, Action[]> = {
  0: ['jump', 'place', 'ok'], 1: ['drop', 'cancel'], 2: ['interact'], 3: ['build'], 4: ['repair', 'prev'], 5: ['reload', 'next'], 6: ['aim'], 7: ['fire'],
  8: ['help'], 9: ['pause'], 10: ['sprint'], 11: ['speed'], 12: ['start', 'up'], 13: ['sell', 'down', 'swap'], 14: ['perk', 'left'], 15: ['upgrade', 'right'],
};
/** Holder man LB utenfor byggemodus, betyr knappene noe annet. */
const COMBO: Record<number, Action[]> = { 0: ['roll'], 1: ['melee'], 2: ['throw'], 3: ['fixall'], 11: ['pet'], 12: ['ab2'], 13: ['swapthrow'], 14: ['ab1'], 15: ['ab3'] };
const BUILDPAD: Record<number, Action[]> = { 10: ['undo'], 11: ['move'] };
const LABEL: Record<'kb' | 'pad', Partial<Record<Action, string>>> = {
  kb: { interact: 'E', repair: 'F', drop: 'Q', build: 'B', start: 'G', perk: 'T', upgrade: 'U', sell: 'X', reload: 'R', place: 'Venstreklikk', cancel: 'B', help: 'H', speed: 'V', auto: 'N', map: 'M', roll: 'C', melee: 'Q', throw: 'X', swapthrow: 'Z', ab1: '5', ab2: '6', ab3: '7', pet: 'Y', fixall: 'J', diary: 'L', move: 'C', undo: 'Z' },
  pad: { interact: 'X', repair: 'LB', drop: 'B', build: 'Y', start: '▲', perk: '◀', upgrade: '▶', sell: '▼', reload: 'RB', place: 'A', cancel: 'B', help: 'View', speed: 'R3', roll: 'LB+A', melee: 'LB+B', throw: 'LB+X', swapthrow: 'LB+▼', ab1: 'LB+◀', ab2: 'LB+▲', ab3: 'LB+▶', pet: 'LB+R3', fixall: 'LB+Y', diary: 'Meny', move: 'R3', undo: 'L3' },
};

export class Input {
  device: 'kb' | 'pad' = 'kb';
  move = { x: 0, y: 0 };
  look = { x: 0, y: 0 }; // piksler (mus) eller -1..1 (spak)
  wheel = 0;
  digit = 0;
  private keys = new Set<string>();
  private held = new Set<Action>();
  private edge = new Set<Action>();
  private padDown = new Set<number>();
  private sprintLatch = false;
  private mouse = { x: 0, y: 0 };
  onDevice = () => {};
  /** Settes av hovedløkken: i byggemodus er LB og stikkene noe annet. */
  building = false; inMenu = false;

  constructor(private canvas: HTMLElement, private playing: () => boolean) {
    addEventListener('keydown', e => {
      if ((e.target as HTMLElement).tagName === 'INPUT' && e.code !== 'Escape') return;
      if (['Space', 'Tab', 'ArrowUp', 'ArrowDown'].includes(e.code)) e.preventDefault();
      if (e.repeat) return;
      this.use('kb'); this.keys.add(e.code);
      for (const a of KEYS[e.code] ?? []) this.press(a);
      if (/^Digit[1-9]$/.test(e.code)) this.digit = +e.code[5];
    });
    addEventListener('keyup', e => { this.keys.delete(e.code); for (const a of KEYS[e.code] ?? []) this.held.delete(a); });
    addEventListener('blur', () => { this.keys.clear(); this.held.clear(); });
    canvas.addEventListener('contextmenu', e => e.preventDefault());
    canvas.addEventListener('mousedown', e => {
      this.use('kb');
      if (!this.playing()) return;
      if (!this.locked) { this.lock(); return; }
      for (const a of MOUSE[e.button] ?? []) this.press(a);
    });
    addEventListener('mouseup', e => { for (const a of MOUSE[e.button] ?? []) this.held.delete(a); });
    addEventListener('mousemove', e => {
      if (!this.locked) return;
      if (Math.abs(e.movementX) + Math.abs(e.movementY) > 2) this.use('kb');
      // Enkelte nettlesere sender av og til ett enkelt kjempehopp.
      if (Math.abs(e.movementX) < 400 && Math.abs(e.movementY) < 400) { this.mouse.x += e.movementX; this.mouse.y += e.movementY; }
    });
    addEventListener('wheel', e => { if (this.locked) this.wheel += Math.sign(e.deltaY); }, { passive: true });
  }
  get locked() { return document.pointerLockElement === this.canvas; }
  lock() { try { (this.canvas.requestPointerLock() as any)?.catch?.(() => {}); } catch { /* ikke støttet */ } }
  unlock() { if (this.locked) document.exitPointerLock(); }
  private use(d: 'kb' | 'pad') { if (this.device !== d) { this.device = d; this.onDevice(); } }
  private press(a: Action) { this.held.add(a); this.edge.add(a); }
  label(a: Action) { return LABEL[this.device][a] ?? ''; }
  down(a: Action) { return this.held.has(a); }
  hit(a: Action) { return this.edge.has(a); }

  /** Kalles én gang per bilde, før handlingene leses. */
  poll() {
    const k = (c: string) => (this.keys.has(c) ? 1 : 0);
    this.move.x = k('KeyD') - k('KeyA'); this.move.y = k('KeyW') - k('KeyS');
    this.look.x = this.mouse.x; this.look.y = this.mouse.y; this.mouse.x = this.mouse.y = 0;
    const pad = Array.from(navigator.getGamepads?.() ?? []).find(p => p && p.mapping === 'standard');
    if (!pad) return;
    const dz = (v: number) => (Math.abs(v) < 0.16 ? 0 : (v - Math.sign(v) * 0.16) / 0.84);
    const [lx, ly, rx, ry] = pad.axes.map(dz);
    pad.buttons.forEach((b, i) => {
      const on = b.value > 0.4, was = this.padDown.has(i);
      if (on && !was) { this.use('pad'); this.padDown.add(i); const combo = !this.building && !this.inMenu && i !== 4 && this.padDown.has(4) ? COMBO[i] : this.building && !this.inMenu ? BUILDPAD[i] : undefined; if (combo) { for (const a of combo) this.press(a); this.held.delete('repair'); } else if (i === 10) this.sprintLatch = !this.sprintLatch; else for (const a of PAD[i] ?? []) this.press(a); }
      else if (!on && was) { this.padDown.delete(i); for (const l of [PAD, COMBO, BUILDPAD]) for (const a of l[i] ?? []) this.held.delete(a); }
    });
    if (lx || ly || rx || ry) this.use('pad');
    if (this.device !== 'pad') return;
    this.move.x = lx; this.move.y = -ly;
    this.look.x = Math.sign(rx) * rx * rx; this.look.y = Math.sign(ry) * ry * ry;
    if (Math.hypot(lx, ly) < 0.3) this.sprintLatch = false;
    if (this.sprintLatch) this.held.add('sprint'); else this.held.delete('sprint');
  }
  end() { this.edge.clear(); this.wheel = 0; this.digit = 0; }
}
