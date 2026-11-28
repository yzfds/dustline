/**
 * GameMode — the 2.5D state machine.
 *
 *   flat ──enter volume──▶ tilting ──camera done──▶ oblique
 *     ▲                                              │
 *     └──────────── untilt ◀──enter volume────────────┘
 *
 * The world never changes physics: the player is always walking on the XZ plane.
 * What changes is *how the camera reads depth* — from a steep orthographic
 * top-down to a low oblique perspective. That is the whole 2.5D idea: no second
 * ruleset, no Y axis, no jump — just a different eye.
 *
 * Rules that matter:
 * · Requests are ignored while a transition is in flight (no queued flips).
 * · The trigger is edge-based, so the player has to leave and re-enter the volume
 *   to flip back — no cooldown hack, no immediate re-trigger.
 */

import type { CameraRig } from '@/camera/CameraRig';

export type Mode = 'flat' | 'tilting' | 'oblique' | 'untilt';

export interface ModeListener {
  (mode: Mode): void;
}

export class GameMode {
  private current: Mode = 'flat';
  private readonly listeners = new Set<ModeListener>();

  constructor(
    private readonly rig: CameraRig,
    private readonly transitionSeconds = 1.15,
  ) {}

  get mode(): Mode {
    return this.current;
  }

  get isOblique(): boolean {
    return this.current === 'oblique';
  }

  get isTransitioning(): boolean {
    return this.current === 'tilting' || this.current === 'untilt';
  }

  onChange(listener: ModeListener): () => void {
    this.listeners.add(listener);
    listener(this.current);
    return () => this.listeners.delete(listener);
  }

  /** Flat → oblique 3D. Returns false when the request cannot be honoured. */
  tilt(): boolean {
    if (this.current !== 'flat') return false;
    this.set('tilting');
    void this.rig.transition(1, this.transitionSeconds).then(() => {
      if (this.current === 'tilting') this.set('oblique');
    });
    return true;
  }

  /** Oblique → flat. */
  untilt(): boolean {
    if (this.current !== 'oblique') return false;
    this.set('untilt');
    void this.rig.transition(0, this.transitionSeconds).then(() => {
      if (this.current === 'untilt') this.set('flat');
    });
    return true;
  }

  /** Hard reset on respawn: straight back to flat, no animation. */
  reset(): void {
    this.rig.dispose();
    this.set('flat');
    void this.rig.transition(0, 0.001);
  }

  private set(mode: Mode): void {
    if (this.current === mode) return;
    this.current = mode;
    for (const listener of this.listeners) listener(mode);
  }
}
