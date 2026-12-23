import { describe, expect, it } from "vitest";
import { mouseHand, type Hand } from "./hand";
import { HandForces } from "./HandForces";

const open = mouseHand(0, 0, false);
const pinched = mouseHand(0, 0, true);
// fingertips curled back to the palm
const fist: Hand = open.map((p, i) => (i > 4 && i % 4 === 0 ? [open[i - 3][0], open[i - 3][1] - 0.05, 0] : p));

/** Feeds the same hands for a while, at 60 frames a second. Returns how often the world changed. */
const hold = (forces: HandForces, hands: Hand[], seconds: number) => {
  let changes = 0;
  for (let i = 0; i < seconds * 60; i++) if (forces.update(hands, 1 / 60)) changes++;
  return changes;
};

describe("HandForces", () => {
  it("fades a hand in, and out again when it leaves", () => {
    const forces = new HandForces();
    hold(forces, [open], 1);
    expect(forces.points[3]).toBeGreaterThan(0.95);
    hold(forces, [], 1);
    expect(forces.points[3]).toBeLessThan(0.05);
  });

  it("pinches when thumb and index meet, and not with an open hand", () => {
    const forces = new HandForces();
    hold(forces, [open], 0.5);
    expect(forces.pinch[3]).toBeLessThan(0.01);
    hold(forces, [pinched], 1);
    expect(forces.pinch[3]).toBeGreaterThan(0.95);
  });

  it("changes world once for a held fist, and never for an open hand or a pinch", () => {
    expect(hold(new HandForces(), [open], 2)).toBe(0);
    expect(hold(new HandForces(), [pinched], 2)).toBe(0);
    expect(hold(new HandForces(), [fist], 0.4)).toBe(0);
    expect(hold(new HandForces(), [fist], 1.5)).toBe(1);
  });

  it("stretches along the line between two hands as they move apart", () => {
    const forces = new HandForces();
    hold(forces, [mouseHand(-0.2, 0, false), mouseHand(0.2, 0, false)], 0.2);
    hold(forces, [mouseHand(-0.8, 0, false), mouseHand(0.8, 0, false)], 1);
    expect(Math.abs(forces.stretch[0])).toBeGreaterThan(0.95);
    expect(forces.stretch[2]).toBeGreaterThan(0.8);
  });
});
