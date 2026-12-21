/** Every leg number lives here. T3 adds `dash`, T4 adds `bounce` + `coyote`. */

/** Ground and air running. `airControl` scales steering while off the floor. */
export const run = {
  speed: 6,
  airControl: 0.85,
};

/** Jump: one impulse off the floor, one more inside the air window, then nothing. */
export const jump = {
  impulse: 7.5,
  doubleImpulse: 7,
  airWindow: 0.9,
  maxJumps: 2,
};
