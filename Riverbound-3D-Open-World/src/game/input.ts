/** Keyboard, mouse and touch input merged into one state */
export class Input {
  keys = new Set<string>();
  private pressed = new Set<string>();
  lookX = 0;
  lookY = 0;
  zoom = 0;
  // touch
  stickX = 0;
  stickY = 0;
  held = { jump: false, sprint: false };
  private dragging = false;
  private touchId: number | null = null;
  private last = { x: 0, y: 0 };
  sensitivity = 1;
  private off: (() => void)[] = [];
  enabled = false;

  constructor(canvas: HTMLElement) {
    const on = <K extends keyof WindowEventMap>(t: EventTarget, type: K, fn: (e: WindowEventMap[K]) => void, opts?: AddEventListenerOptions) => {
      t.addEventListener(type, fn as EventListener, opts);
      this.off.push(() => t.removeEventListener(type, fn as EventListener));
    };
    on(window, 'keydown', (e) => {
      if (['Space', 'ArrowUp', 'ArrowDown', 'ArrowLeft', 'ArrowRight'].includes(e.code) && this.enabled) e.preventDefault();
      if (!e.repeat) this.pressed.add(e.code);
      this.keys.add(e.code);
    });
    on(window, 'keyup', (e) => this.keys.delete(e.code));
    on(window, 'blur', () => { this.keys.clear(); this.dragging = false; });
    on(canvas, 'pointerdown', (e) => {
      if (e.pointerType === 'touch') {
        this.touchId = e.pointerId;
      } else {
        this.dragging = true;
        if (this.enabled && !document.pointerLockElement) {
          try { void Promise.resolve(canvas.requestPointerLock?.()).catch(() => {}); } catch { /* not available in this frame */ }
        }
      }
      this.last = { x: e.clientX, y: e.clientY };
    });
    on(window, 'pointermove', (e) => {
      if (document.pointerLockElement === canvas) {
        this.lookX += e.movementX;
        this.lookY += e.movementY;
      } else if (this.dragging || e.pointerId === this.touchId) {
        const k = e.pointerType === 'touch' ? 1.6 : 1;
        this.lookX += (e.clientX - this.last.x) * k;
        this.lookY += (e.clientY - this.last.y) * k;
        this.last = { x: e.clientX, y: e.clientY };
      }
    });
    const up = (e: PointerEvent) => {
      if (e.pointerId === this.touchId) this.touchId = null;
      if (e.pointerType !== 'touch') this.dragging = false;
    };
    on(window, 'pointerup', up);
    on(window, 'pointercancel', up);
    on(canvas, 'wheel', (e) => { this.zoom += Math.sign(e.deltaY); }, { passive: true });
  }

  press(code: string) { this.pressed.add(code); }
  hit(...codes: string[]) { return codes.some((c) => this.pressed.has(c)); }
  down(...codes: string[]) { return codes.some((c) => this.keys.has(c)); }

  get forward() {
    const v = (this.down('KeyW', 'ArrowUp') ? 1 : 0) - (this.down('KeyS', 'ArrowDown') ? 1 : 0) - this.stickY;
    return Math.max(-1, Math.min(1, v));
  }
  get right() {
    const v = (this.down('KeyD', 'ArrowRight') ? 1 : 0) - (this.down('KeyA', 'ArrowLeft') ? 1 : 0) + this.stickX;
    return Math.max(-1, Math.min(1, v));
  }
  get jump() { return this.down('Space') || this.held.jump; }
  get sprint() { return this.down('ShiftLeft', 'ShiftRight') || this.held.sprint; }

  /** drop anything buffered while a menu was open */
  reset() {
    this.keys.clear();
    this.pressed.clear();
    this.stickX = this.stickY = this.lookX = this.lookY = this.zoom = 0;
    this.held.jump = this.held.sprint = false;
  }

  endFrame() {
    this.pressed.clear();
    this.lookX = this.lookY = this.zoom = 0;
  }

  dispose() {
    this.off.forEach((f) => f());
  }
}
