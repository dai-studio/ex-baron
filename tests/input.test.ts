import { afterEach, describe, expect, it, vi } from 'vitest';
import { digitThrottle, Input } from '../src/core/input';

describe('number-key throttle', () => {
  it('1 is idle and 0 is full power', () => {
    expect(digitThrottle(1)).toBe(0);
    expect(digitThrottle(0)).toBe(1);
  });

  it('rises in even steps from 1 through 9 to 0', () => {
    const keys = [1, 2, 3, 4, 5, 6, 7, 8, 9, 0].map(digitThrottle);
    for (let i = 1; i < keys.length; i++) expect(keys[i] - keys[i - 1]).toBeCloseTo(1 / 9, 10);
  });
});

describe('gamepad buttons', () => {
  afterEach(() => vi.unstubAllGlobals());

  function holdButtons() {
    const pad = { connected: true, buttons: [{ pressed: true }, { pressed: true }] };
    vi.stubGlobal('window', new EventTarget());
    vi.stubGlobal('navigator', { getGamepads: () => [pad] });
    const input = new Input(new EventTarget() as HTMLElement);
    input.pollPad();
    input.endFrame();
    return { input, pad };
  }

  it('releases smoke on disconnect and detects A again on reconnect', () => {
    const { input, pad } = holdButtons();
    expect(input.padHeld(0)).toBe(true);
    pad.connected = false;
    input.pollPad();
    expect(input.padHeld(0)).toBe(false);
    input.endFrame();

    pad.connected = true;
    input.pollPad();
    expect(input.padWasPressed(0)).toBe(true);
  });

  it('drops missing buttons without repeating a continuing press', () => {
    const { input, pad } = holdButtons();
    pad.buttons.pop();
    input.pollPad();
    expect(input.padHeld(1)).toBe(false);
    expect(input.padHeld(0)).toBe(true);
    expect(input.padWasPressed(0)).toBe(false);
  });
});
