import specJson from '../specs/classic-5x3.v1.json'
import { SlotSpecSchema } from './schema'

export * from './schema'
export * from './rng'
export * from './engine'

/** Parsed once at import so bundlers embed the spec (no runtime file reads). */
export const CLASSIC_5X3_SPEC = SlotSpecSchema.parse(specJson)
