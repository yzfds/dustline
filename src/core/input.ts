/**
 * Input layer.
 *
 * The simulation only ever sees a `Command`: a snapshot of intent for exactly one
 * fixed step. Edge-triggered presses are latched and cleared when consumed, so a
 * key pressed between two simulation steps is never dropped 鈥?and never fires twice.
 */

export interface Command {
  /** -1 left 鈥?+1 right (screen X). */
  moveX: number;
  /** -1 toward the camera 鈥?+1 away from it (screen "up"/forward = -Z). */
  moveZ: number;
  jumpPressed: boolean;
  jumpHeld: boolean;
  attackPressed: boolean;
  dashPressed: boolean;
  grapplePressed: boolean;
  /** -1 when no weapon hotkey was pressed this step. */
  weaponIndex: number;
  cycleWeaponPressed: boolean;
  resetPressed: boolean;
  helpPressed: boolean;
}

const LEFT = new Set(['KeyA', 'ArrowLeft']);
const RIGHT = new Set(['KeyD', 'ArrowRight']);
const FORWARD = new Set(['KeyW', 'ArrowUp']);
const BACK = new Set(['KeyS', 'ArrowDown']);
const JUMP = new Set(['Space']);
const ATTACK = new Set(['KeyJ']);
const DASH = new Set(['ShiftLeft', 'ShiftRight', 'KeyK']);
const GRAPPLE = new Set(['KeyE']);
const CYCLE_WEAPON = new Set(['KeyQ']);
const RESET = new Set(['KeyR']);
const HELP = new Set(['KeyH']);

const BLOCK_DEFAULT = new Set(['Space', 'ArrowLeft', 'ArrowRight', 'ArrowUp', 'ArrowDown']);

const WEAPON_HOTKEYS: Record<string, number> = { Digit1: 0, Digit2: 1, Digit3: 2 };

const GAMEPAD_JUMP = 0;

export class Input {
  private readonly held = new Set<string>();
  private readonly latched = new Set<string>();
  private readonly gamepadLatched = new Set<string>();
  private gamepadHeld = new Set<string>();
  private disposers: Array<() => void> = [];

  constructor(target: Window = window) {
    const onKeyDown = (event: KeyboardEvent) => {
      if (BLOCK_DEFAULT.has(event.code)) event.preventDefault();
      if (event.repeat) return;
      this.held.add(event.code);
      this.latched.add(event.code);
    };
    const onKeyUp = (event: KeyboardEvent) => {
      this.held.delete(event.code);
    };
    const onBlur = () => {
      this.held.clear();
    };
    const onPointerDown = (event: PointerEvent) => {
      if (event.button === 0) this.latched.add('KeyJ');
    };

    target.addEventListener('keydown', onKeyDown, { passive: false });
    target.addEventListener('keyup', onKeyUp);
    target.addEventListener('blur', onBlur);
    target.addEventListener('pointerdown', onPointerDown);
    this.disposers.push(
      () => target.removeEventListener('keydown', onKeyDown),
      () => target.removeEventListener('keyup', onKeyUp),
      () => target.removeEventListener('blur', onBlur),
      () => target.removeEventListener('pointerdown', onPointerDown),
    );
  }

  /** Snapshot intent for exactly one fixed step, then clear the latches. */
  beginStep(): Command {
    this.pollGamepad();

    return {
      moveX: this.axis(LEFT, RIGHT, 0),
      moveZ: this.axis(FORWARD, BACK, 1),
      jumpHeld: this.hasHeld(JUMP) || this.gamepadHeld.has('jump'),
      jumpPressed: this.consume(JUMP) || this.gamepadLatched.delete('jump'),
      attackPressed: this.consume(ATTACK),
      dashPressed: this.consume(DASH) || this.gamepadLatched.delete('dash'),
      grapplePressed: this.consume(GRAPPLE),
      weaponIndex: this.readWeaponHotkey(),
      cycleWeaponPressed: this.consume(CYCLE_WEAPON),
      resetPressed: this.consume(RESET),
      helpPressed: this.consume(HELP),
    };
  }

  dispose(): void {
    for (const dispose of this.disposers) dispose();
    this.disposers = [];
  }

  private readWeaponHotkey(): number {
    for (const [code, index] of Object.entries(WEAPON_HOTKEYS)) {
      if (this.latched.delete(code)) return index;
    }
    return -1;
  }

  private hasHeld(codes: ReadonlySet<string>): boolean {
    for (const code of codes) if (this.held.has(code)) return true;
    return false;
  }

  private consume(codes: ReadonlySet<string>): boolean {
    let found = false;
    for (const code of codes) {
      if (this.latched.delete(code)) found = true;
    }
    return found;
  }

  /** `axisIndex`: 0 = left stick X, 1 = left stick Y (inverted: up = forward = -Z). */
  private axis(negative: ReadonlySet<string>, positive: ReadonlySet<string>, axisIndex: 0 | 1): number {
    let axis = 0;
    for (const code of negative) if (this.held.has(code)) axis -= 1;
    for (const code of positive) if (this.held.has(code)) axis += 1;

    const pad = this.firstGamepad();
    if (pad && axis === 0) {
      const stick = pad.axes[axisIndex] ?? 0;
      if (Math.abs(stick) > 0.25) axis = Math.sign(stick);
      else if (axisIndex === 1) {
        if (pad.buttons[12]?.pressed) axis = -1;
        if (pad.buttons[13]?.pressed) axis = 1;
      } else {
        if (pad.buttons[14]?.pressed) axis = -1;
        if (pad.buttons[15]?.pressed) axis = 1;
      }
    }
    return Math.max(-1, Math.min(1, axis));
  }

  private pollGamepad(): void {
    const pad = this.firstGamepad();
    const nextHeld = new Set<string>();
    if (pad?.buttons[GAMEPAD_JUMP]?.pressed) nextHeld.add('jump');
    for (const name of nextHeld) {
      if (!this.gamepadHeld.has(name)) this.gamepadLatched.add(name);
    }
    this.gamepadHeld = nextHeld;
  }

  private firstGamepad(): Gamepad | null {
    if (typeof navigator === 'undefined' || !navigator.getGamepads) return null;
    for (const pad of navigator.getGamepads()) {
      if (pad && pad.connected) return pad;
    }
    return null;
  }
}
