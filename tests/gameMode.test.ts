import { describe, expect, it } from 'vitest';
import type { CameraRig } from '@/camera/CameraRig';
import { GameMode, type Mode } from '@/gameplay/GameMode';

/**
 * The state machine is the one place where a wrong transition would corrupt a run,
 * so it is tested with fakes: no WebGL, no GSAP, no Rapier.
 *
 * The invariant that matters most for the 2.5D design: the camera flips, the
 * *rules* never do. Nothing in this machine may touch the player.
 */

class FakeRig {
  readonly transitions: number[] = [];
  transition(to: 0 | 1): Promise<void> {
    this.transitions.push(to);
    return Promise.resolve();
  }
  dispose(): void {}
}

function setup(): { mode: GameMode; rig: FakeRig; seen: Mode[] } {
  const rig = new FakeRig();
  const seen: Mode[] = [];
  const mode = new GameMode(rig as unknown as CameraRig, 0);
  mode.onChange((m) => seen.push(m));
  return { mode, rig, seen };
}

const flush = async (): Promise<void> => {
  await Promise.resolve();
  await Promise.resolve();
};

describe('GameMode', () => {
  it('starts flat and reports it to new listeners', () => {
    const { mode, seen } = setup();
    expect(mode.mode).toBe('flat');
    expect(seen).toEqual(['flat']);
  });

  it('tilts flat → tilting → oblique', async () => {
    const { mode, rig } = setup();
    expect(mode.tilt()).toBe(true);
    expect(mode.mode).toBe('tilting');
    expect(mode.isTransitioning).toBe(true);
    await flush();
    expect(mode.mode).toBe('oblique');
    expect(mode.isOblique).toBe(true);
    expect(rig.transitions).toEqual([1]);
  });

  it('untils oblique → untilt → flat', async () => {
    const { mode, rig } = setup();
    mode.tilt();
    await flush();
    expect(mode.untilt()).toBe(true);
    expect(mode.mode).toBe('untilt');
    await flush();
    expect(mode.mode).toBe('flat');
    expect(rig.transitions).toEqual([1, 0]);
  });

  it('ignores repeat requests while a transition is in flight', async () => {
    const { mode } = setup();
    expect(mode.tilt()).toBe(true);
    expect(mode.tilt()).toBe(false);
    await flush();
    expect(mode.untilt()).toBe(true);
    expect(mode.untilt()).toBe(false);
    await flush();
    expect(mode.tilt()).toBe(true);
  });

  it('reset returns to flat without a camera animation', () => {
    const { mode } = setup();
    mode.tilt();
    mode.reset();
    expect(mode.mode).toBe('flat');
    expect(mode.isTransitioning).toBe(false);
  });
});
