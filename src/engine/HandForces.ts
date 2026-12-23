import { distance, type Hand } from "./hand";

const FIST_HOLD = 0.6; // seconds
const FIST_COOLDOWN = 1.2;

const clamp = (v: number, lo: number, hi: number) => Math.max(lo, Math.min(hi, v));

/**
 * Turns tracked hands into the numbers the simulation shader needs.
 * Everything is eased, so jittery landmarks and dropped frames don't kick the particles.
 */
export class HandForces {
  /** 21 points for each of 2 hands: x, y, z, and how present the hand is (0 to 1). */
  readonly points = new Float32Array(2 * 21 * 4);
  readonly velocity = new Float32Array(2 * 21 * 4);
  /** Per hand: where thumb and index meet, and how much it is pinching. */
  readonly pinch = new Float32Array(2 * 4);
  /** Axis between two hands (x, y), how far apart they moved, and how present the pair is. */
  readonly stretch = new Float32Array([1, 0, 0, 0]);
  readonly middle = new Float32Array(3);

  private readonly pinching = [false, false];
  private restDistance = 0;
  private fistTime = 0;

  /** Returns true once, when a fist has been held long enough to change worlds. */
  update(hands: readonly Hand[], dt: number): boolean {
    const follow = 1 - Math.exp(-dt * 22);
    const fade = 1 - Math.exp(-dt * 7);
    let fist = false;
    for (let h = 0; h < 2; h++) {
      this.followHand(h, hands[h], dt, follow, fade);
      if (this.readPinch(h, hands[h], fade)) fist = true;
    }
    this.readStretch(hands, fade);

    this.fistTime = fist ? this.fistTime + dt : Math.min(this.fistTime + dt, 0);
    if (this.fistTime <= FIST_HOLD) return false;
    this.fistTime = -FIST_COOLDOWN;
    return true;
  }

  private followHand(h: number, hand: Hand | undefined, dt: number, follow: number, fade: number) {
    const { points, velocity } = this;
    for (let j = 0; j < 21; j++) {
      const k = (h * 21 + j) * 4;
      const wasHere = points[k + 3] > 0.05;
      for (let c = 0; c < 3; c++) {
        if (!hand) {
          velocity[k + c] *= 1 - fade;
          continue;
        }
        const next = wasHere ? points[k + c] + (hand[j][c] - points[k + c]) * follow : hand[j][c];
        const speed = wasHere ? (next - points[k + c]) / dt : 0;
        velocity[k + c] += (speed - velocity[k + c]) * 0.5;
        points[k + c] = next;
      }
      points[k + 3] += ((hand ? 1 : 0) - points[k + 3]) * fade;
    }
  }

  /** Updates the pinch of one hand and returns whether that hand is a fist. */
  private readPinch(h: number, hand: Hand | undefined, fade: number): boolean {
    let fist = false;
    if (hand) {
      // measure in palm lengths, so distance from the camera doesn't matter
      const palm = distance(hand[0], hand[9]) || 1;
      const gap = distance(hand[4], hand[8]) / palm;
      const indexReach = distance(hand[8], hand[0]) / palm;
      const reach = [8, 12, 16, 20].reduce((sum, i) => sum + distance(hand[i], hand[0]), 0) / 4 / palm;
      // the pinch latches: closes at 0.32, opens at 0.66, so a loose pinch doesn't flicker
      this.pinching[h] = gap < 0.32 ? indexReach > 0.9 : gap < 0.66 && this.pinching[h];
      fist = reach < 1.15 && !this.pinching[h];
      for (let c = 0; c < 3; c++) this.pinch[h * 4 + c] = (hand[4][c] + hand[8][c]) / 2;
    } else {
      this.pinching[h] = false;
    }
    this.pinch[h * 4 + 3] += ((this.pinching[h] ? 1 : 0) - this.pinch[h * 4 + 3]) * fade;
    return fist;
  }

  private readStretch(hands: readonly Hand[], fade: number) {
    const s = this.stretch;
    const [a, b] = [hands[0]?.[9], hands[1]?.[9]];
    if (a && b) {
      const dx = b[0] - a[0];
      const dy = b[1] - a[1];
      const d = Math.hypot(dx, dy) || 1;
      if (s[3] < 0.05) this.restDistance = Math.min(d, 0.5);
      const sign = dx * s[0] + dy * s[1] < 0 ? -1 : 1; // an axis has no direction, so don't spin it
      s[0] += ((sign * dx) / d - s[0]) * fade;
      s[1] += ((sign * dy) / d - s[1]) * fade;
      s[2] += (clamp((d - this.restDistance) * 1.1, -0.5, 1.3) - s[2]) * fade;
      for (let c = 0; c < 3; c++) this.middle[c] += ((a[c] + b[c]) / 2 - this.middle[c]) * fade;
    }
    s[3] += ((a && b ? 1 : 0) - s[3]) * fade * 0.7;
  }
}
