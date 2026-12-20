// input.js — keyboard + mouse controls. Arrows / A,D pitch and roll, Q/E
// rudder, W/S (or Shift/Ctrl) throttle, SPACE drops cargo, C camera, P pause,
// R restart, M mute, 1-5 pick a sortie. Holding the mouse steers toward it.

export class Input {
  constructor(canvas, onAction) {
    this.keys = new Set();
    this.mouse = { x: 0.5, y: 0.5, down: false, seen: false };
    this.onAction = onAction;
    window.addEventListener('keydown', (e) => {
      const k = e.key.toLowerCase();
      if (['arrowup', 'arrowdown', 'arrowleft', 'arrowright', ' '].includes(k)) e.preventDefault();
      if (!e.repeat) this.onAction(k);
      this.keys.add(k);
    });
    window.addEventListener('keyup', (e) => this.keys.delete(e.key.toLowerCase()));
    canvas.addEventListener('pointermove', (e) => {
      const r = canvas.getBoundingClientRect();
      this.mouse.x = (e.clientX - r.left) / r.width;
      this.mouse.y = (e.clientY - r.top) / r.height;
      this.mouse.seen = true;
    });
    canvas.addEventListener('pointerdown', (e) => {
      this.mouse.down = true;
      const r = canvas.getBoundingClientRect();
      this.onAction('click', { x: (e.clientX - r.left) / r.width, y: (e.clientY - r.top) / r.height });
    });
    window.addEventListener('pointerup', () => { this.mouse.down = false; });
  }

  // Current flight controls, keyboard first, mouse-steer while held.
  controls() {
    const k = this.keys;
    let pitch = 0, roll = 0, yaw = 0, throttleDelta = 0;
    if (k.has('arrowup')) pitch -= 1;      // push nose down
    if (k.has('arrowdown')) pitch += 1;    // pull nose up (flight-stick style)
    if (k.has('arrowleft') || k.has('a')) roll -= 1;
    if (k.has('arrowright') || k.has('d')) roll += 1;
    if (k.has('q')) yaw -= 1;
    if (k.has('e')) yaw += 1;
    if (k.has('w') || k.has('shift')) throttleDelta += 1;
    if (k.has('s') || k.has('control')) throttleDelta -= 1;
    if (this.mouse.down && this.mouse.seen) {
      roll = Math.max(-1, Math.min(1, (this.mouse.x - 0.5) * 2.6));
      pitch = Math.max(-1, Math.min(1, (0.5 - this.mouse.y) * 2.2));
    }
    return { pitch, roll, yaw, throttleDelta, boost: k.has(' ') && false };
  }

  // Scripted controls for the headless play-test and demo autopilot.
  static scripted(pitch, roll, throttleDelta = 0) {
    return { pitch, roll, yaw: 0, throttleDelta, boost: false };
  }
}
