export type WorldId = 0 | 1 | 2 | 3;

export const WORLDS = ["Sphere", "Galaxy", "Nebula", "Your hand"] as const;

/** Three colours per world: inner, outer, and the one particles turn when they move fast (linear RGB). */
export const PALETTE = new Float32Array([
  // Sphere: electric blue, white where it is moving
  0.1, 0.2, 1.0, 0.2, 0.42, 1.0, 0.92, 0.95, 1.0,
  // Galaxy: warm core, blue arms
  1.0, 0.62, 0.28, 0.22, 0.45, 1.0, 1.0, 0.94, 0.84,
  // Nebula: crimson and teal
  1.0, 0.08, 0.22, 0.1, 0.7, 0.86, 1.0, 0.86, 0.8,
  // Your hand: ice blue
  0.3, 0.48, 1.0, 0.55, 0.82, 1.0, 1.0, 1.0, 1.0,
]);
