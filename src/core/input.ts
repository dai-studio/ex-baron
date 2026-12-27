import { FLAP_NOTCHES, type ControlInput } from '../plane/flight';
import { coarsePointer } from './device';
import { TouchControls, stickCurve } from './touch';

/**
 * Controls & input (design §3): keyboard, mouse "virtual stick" and gamepad
 * mapped to a normalised ControlInput. Assists are applied later by the game.
 */
const AXIS_RATE = 4.5; // keyboard axes ramp instead of snapping
const THROTTLE_RATE = 0.6;

/** Number-row throttle: 1 = idle, 2–9 in even steps, 0 = full (the keys left to right). */
export function digitThrottle(digit: number): number {
  return digit === 0 ? 1 : (digit - 1) / 9;
}

export class Input {
  readonly keys = new Set<string>();
  private pressed = new Set<string>();
  mouse = { x: 0, y: 0, down: false };
  mouseStick = false;
  throttle = 0;
  /** flap lever notch: index into FLAP_NOTCHES (0 = up) */
  flapNotch = 0;
  /** elevator trim -1 (nose down) .. +1 (nose up) */
  trim = 0;
  /** mouse-wheel trim steps since the game last read them (+ = nose up) */
  private wheelSteps = 0;
  invertPitch = false;
  private axes = { pitch: 0, roll: 0, yaw: 0 };
  private padPressed = new Set<number>();
  private padPrev: boolean[] = [];
  /** true while any keyboard/pad/touch flight input is active this frame */
  manual = false;
  /** touch controls (design §9.1) */
  readonly touch: TouchControls;
  /** what the player used last: drives the touch HUD, hints and menus */
  lastInput: 'touch' | 'desktop' = coarsePointer() ? 'touch' : 'desktop';
  onInputKind: ((k: 'touch' | 'desktop') => void) | null = null;

  constructor(private target: HTMLElement) {
    this.touch = new TouchControls(target);
    window.addEventListener('pointerdown', (e) => this.setKind(e.pointerType === 'touch' ? 'touch' : 'desktop'), true);
    window.addEventListener('pointermove', (e) => {
      if (e.pointerType === 'mouse' && (e.movementX || e.movementY)) this.setKind('desktop');
    });
    window.addEventListener('keydown', (e) => {
      this.setKind('desktop');
      // typing in a text box (seed, skywriting message) is not a game key
      if (e.target instanceof HTMLInputElement && e.target.type === 'text') return;
      if (e.repeat) return;
      this.keys.add(e.code);
      this.pressed.add(e.code);
      if (['Space', 'ArrowUp', 'ArrowDown', 'ArrowLeft', 'ArrowRight'].includes(e.code)) {
        if (!(e.target instanceof HTMLInputElement)) e.preventDefault();
      }
    });
    window.addEventListener('keyup', (e) => this.keys.delete(e.code));
    // mouse wheel trims like a trim wheel: roll it forward (away) for nose down, back for nose up
    this.target.addEventListener(
      'wheel',
      (e) => {
        e.preventDefault();
        if (e.deltaY) this.wheelSteps += e.deltaY > 0 ? 1 : -1;
      },
      { passive: false },
    );
    window.addEventListener('blur', () => {
      this.keys.clear();
      this.mouse.down = false;
    });
    window.addEventListener('mousemove', (e) => {
      this.mouse.x = (e.clientX / window.innerWidth) * 2 - 1;
      this.mouse.y = -((e.clientY / window.innerHeight) * 2 - 1);
    });
    this.target.addEventListener('mousedown', (e) => {
      if (e.button === 0) this.mouse.down = true;
    });
    window.addEventListener('mouseup', (e) => {
      if (e.button === 0) this.mouse.down = false;
    });
  }

  private setKind(k: 'touch' | 'desktop') {
    if (k === this.lastInput) return;
    this.lastInput = k;
    this.onInputKind?.(k);
  }

  /** Edge-triggered key check; cleared by endFrame(). */
  wasPressed(code: string): boolean {
    return this.pressed.has(code);
  }
  padWasPressed(button: number): boolean {
    return this.padPressed.has(button);
  }
  /** Gamepad button held down (as of the last pollPad). */
  padHeld(button: number): boolean {
    return !!this.padPrev[button];
  }

  endFrame() {
    this.pressed.clear();
    this.padPressed.clear();
  }

  private gamepad(): Gamepad | null {
    const pads = navigator.getGamepads ? navigator.getGamepads() : [];
    for (const p of pads) if (p && p.connected) return p;
    return null;
  }

  /** Poll gamepad buttons once per frame for edge detection. */
  pollPad() {
    const pad = this.gamepad();
    this.padPrev.length = pad?.buttons.length ?? 0;
    if (!pad) return;
    pad.buttons.forEach((b, i) => {
      if (b.pressed && !this.padPrev[i]) {
        this.padPressed.add(i);
        this.setKind('desktop');
      }
      this.padPrev[i] = b.pressed;
    });
  }

  resetThrottle(v = 0) {
    this.throttle = v;
  }

  /** Move the flap lever one notch (+1 = more flap). Returns true if it moved. */
  stepFlaps(dir: number): boolean {
    const n = Math.max(0, Math.min(FLAP_NOTCHES.length - 1, this.flapNotch + dir));
    if (n === this.flapNotch) return false;
    this.flapNotch = n;
    return true;
  }

  /** Move the elevator trim by `d` (+ = nose up), clamped to ±1. Returns true if it moved. */
  stepTrim(d: number): boolean {
    const t = Math.round(Math.max(-1, Math.min(1, this.trim + d)) * 100) / 100;
    if (t === this.trim) return false;
    this.trim = t;
    return true;
  }

  /** Mouse-wheel trim steps since the last call (+ = nose up). */
  takeWheelSteps(): number {
    const n = this.wheelSteps;
    this.wheelSteps = 0;
    return n;
  }

  sample(dt: number, out: ControlInput) {
    const k = this.keys;
    const kPitch = (k.has('KeyS') || k.has('ArrowDown') ? 1 : 0) - (k.has('KeyW') || k.has('ArrowUp') ? 1 : 0);
    const kRoll = (k.has('KeyD') || k.has('ArrowRight') ? 1 : 0) - (k.has('KeyA') || k.has('ArrowLeft') ? 1 : 0);
    const kYaw = (k.has('KeyE') ? 1 : 0) - (k.has('KeyQ') ? 1 : 0);
    const ramp = (cur: number, target: number) => {
      const step = AXIS_RATE * dt;
      if (target === 0) return Math.abs(cur) <= step * 1.5 ? 0 : cur - Math.sign(cur) * step * 1.5;
      return cur + Math.max(-step, Math.min(step, target - cur));
    };
    this.axes.pitch = ramp(this.axes.pitch, kPitch);
    this.axes.roll = ramp(this.axes.roll, kRoll);
    this.axes.yaw = ramp(this.axes.yaw, kYaw);

    let pitch = this.axes.pitch;
    let roll = this.axes.roll;
    let yaw = this.axes.yaw;
    let brake = k.has('KeyB');

    // throttle: number row only (Shift / Ctrl clashed with browser shortcuts such as Ctrl+W)
    for (let d = 0; d <= 9; d++) if (k.has(`Digit${d}`)) this.throttle = digitThrottle(d);

    // gamepad (standard mapping)
    const pad = this.gamepad();
    if (pad) {
      const dz = (v: number) => (Math.abs(v) < 0.12 ? 0 : (v - Math.sign(v) * 0.12) / 0.88);
      const lx = dz(pad.axes[0] ?? 0);
      const ly = dz(pad.axes[1] ?? 0);
      const rx = dz(pad.axes[2] ?? 0);
      const ry = dz(pad.axes[3] ?? 0);
      if (lx || ly || rx || ry) this.setKind('desktop');
      if (lx || ly) {
        roll = lx;
        pitch = ly; // stick back (positive y) = pull up
      }
      if (rx) yaw = rx;
      if (ry) this.throttle -= ry * THROTTLE_RATE * 1.5 * dt;
      if (pad.buttons[1]?.pressed) brake = true;
    }

    // touch: the stick thumb (or, without it, device tilt) and the throttle lever
    const t = this.touch;
    const m = t.model;
    if (t.enabled) {
      const st = m.stick();
      const tilt = st ? null : t.tilt();
      if (st) {
        this.axes.roll = roll = stickCurve(st.x);
        this.axes.pitch = pitch = stickCurve(st.y); // drag down (towards you) = pull up
      } else if (tilt) {
        roll = tilt.x;
        pitch = tilt.y;
      }
      if (m.leverHeld) this.throttle = m.throttle;
      if (m.brake) brake = true;
    }
    if (!m.leverHeld) m.throttle = Math.max(0, Math.min(1, this.throttle));

    this.manual = pitch !== 0 || roll !== 0 || yaw !== 0;

    // mouse virtual stick: cursor offset from centre = stick deflection
    if (this.mouseStick && !this.manual) {
      const dz = (v: number) => (Math.abs(v) < 0.05 ? 0 : Math.max(-1, Math.min(1, (v - Math.sign(v) * 0.05) * 2.2)));
      roll = dz(this.mouse.x);
      pitch = dz(this.mouse.y); // cursor above centre = nose up
    }

    if (this.invertPitch) pitch = -pitch;

    this.throttle = Math.max(0, Math.min(1, this.throttle));
    out.pitch = Math.max(-1, Math.min(1, pitch));
    out.roll = Math.max(-1, Math.min(1, roll));
    out.yaw = Math.max(-1, Math.min(1, yaw));
    out.throttle = this.throttle;
    out.brake = brake;
    out.flaps = FLAP_NOTCHES[this.flapNotch];
    out.pitchTrim = this.trim;
  }
}
