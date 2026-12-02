// A small seeded random number generator (mulberry32): the same seed gives the same
// race, which is what makes the screenshot scenes repeatable.

export function createRandom(seed) {
  let a = seed | 0;
  function next() {
    a = (a + 0x6d2b79f5) | 0;
    let t = Math.imul(a ^ (a >>> 15), 1 | a);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  }
  /** A float in [min, max). */
  next.range = (min, max) => min + next() * (max - min);
  /** An integer in [min, max]. */
  next.int = (min, max) => Math.floor(next.range(min, max + 1));
  /** One element of an array. */
  next.pick = (items) => items[Math.floor(next() * items.length)];
  return next;
}
