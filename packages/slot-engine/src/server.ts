import { randomInt } from 'node:crypto'
import type { Rng } from './rng'

export function createCryptoRng(): Rng {
  return { nextInt: (maxExclusive) => randomInt(maxExclusive) }
}
