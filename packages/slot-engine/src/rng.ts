export interface Rng {
  nextInt: (maxExclusive: number) => number
}

/** Mulberry32: deterministic, browser-safe. Not for real-money outcomes. */
export function createSeededRng(seed: number): Rng {
  let a = seed >>> 0
  return {
    nextInt(maxExclusive) {
      a = (a + 0x6d2b79f5) >>> 0
      let t = a
      t = Math.imul(t ^ (t >>> 15), t | 1)
      t ^= t + Math.imul(t ^ (t >>> 7), t | 61)
      return Math.floor((((t ^ (t >>> 14)) >>> 0) / 4294967296) * maxExclusive)
    },
  }
}

/** Replays pre-chosen reel stops in order (one tuple per spin); extra tuples are ignored. */
export function createStopQueueRng(stopTuples: Array<Array<number>>): Rng {
  const queue = stopTuples.flat()
  let i = 0
  return {
    nextInt(maxExclusive) {
      if (i >= queue.length) throw new Error('Stop queue exhausted')
      const v = queue[i++]
      if (!Number.isInteger(v) || v < 0 || v >= maxExclusive) {
        throw new RangeError(
          'Stop ' + v + ' out of range [0, ' + maxExclusive + ')',
        )
      }
      return v
    },
  }
}
