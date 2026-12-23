/** A point in world units: y is up, the screen is 2 units high, z points at the viewer. */
export type Point = readonly [x: number, y: number, z: number];

/** The 21 MediaPipe landmarks of one hand, in order. */
export type Hand = readonly Point[];

/** Half the visible width and height, in world units. */
export interface View { x: number; y: number }

/** Narrow screens zoom out, so the shapes still fit. */
export const viewFor = (aspect: number): View => {
  const zoom = Math.min(1, aspect / 0.75);
  return { x: aspect / zoom, y: 1 / zoom };
};

/** Pairs of landmarks joined by a bone. */
export const BONES: readonly (readonly [number, number])[] = [
  [0, 1], [1, 2], [2, 3], [3, 4],
  [0, 5], [5, 6], [6, 7], [7, 8],
  [5, 9], [9, 10], [10, 11], [11, 12],
  [9, 13], [13, 14], [14, 15], [15, 16],
  [13, 17], [17, 18], [18, 19], [19, 20],
  [0, 17],
];

/** Depth from a single camera is a guess, so it counts half. */
export const distance = (a: Point, b: Point) =>
  Math.hypot(a[0] - b[0], a[1] - b[1], (a[2] - b[2]) * 0.5);

// a flat, open right hand around the palm
const OPEN_HAND: readonly (readonly [number, number])[] = [
  [0, -0.2], [-0.07, -0.16], [-0.12, -0.1], [-0.16, -0.05], [-0.2, 0],
  [-0.06, 0.02], [-0.07, 0.09], [-0.075, 0.14], [-0.08, 0.19],
  [-0.02, 0.03], [-0.02, 0.11], [-0.02, 0.17], [-0.02, 0.22],
  [0.025, 0.02], [0.03, 0.09], [0.033, 0.14], [0.035, 0.19],
  [0.065, 0], [0.08, 0.05], [0.088, 0.09], [0.095, 0.13],
];

/** A stand-in hand under the mouse pointer, for people without a webcam. */
export const mouseHand = (x: number, y: number, pinching: boolean): Hand =>
  OPEN_HAND.map(([dx, dy], i) =>
    pinching && (i === 4 || i === 8) ? [x - 0.1, y + 0.1, 0] : [x + dx, y + dy, 0],
  );
