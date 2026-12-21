import { describe, expect, it } from 'vitest'
import {
  CLASSIC_5X3_SPEC,
  SlotSpecSchema,
  createSeededRng,
  createStopQueueRng,
  evaluatePayline,
  evaluateSpin,
  playRound,
  visibleGrid,
} from '../src/index'
import type { SlotSpec } from '../src/index'

// One strip for every reel, so stops are easy to reason about:
//   0-2 WILD, 3-5 10, 6-8 J, 9 SCATTER, 10-12 K, 13-15 SEVEN, 16 GEM, 17 BELL, 18 Q, 19 WILD
const STRIP = [
  'WILD',
  'WILD',
  'WILD',
  '10',
  '10',
  '10',
  'J',
  'J',
  'J',
  'SCATTER',
  'K',
  'K',
  'K',
  'SEVEN',
  'SEVEN',
  'SEVEN',
  'GEM',
  'BELL',
  'Q',
  'WILD',
]
const DEAD = [3, 6, 3, 3, 3] // 10s then Js: no line, no scatter
const THREE_SCATTERS = [9, 6, 9, 3, 9]
const FOUR_SCATTERS = [9, 6, 9, 8, 9]
const FIVE_SCATTERS = [9, 7, 9, 7, 9]
const ALL_WILD = [0, 0, 0, 0, 0]

function testSpec(overrides: Partial<SlotSpec> = {}): SlotSpec {
  return SlotSpecSchema.parse({
    ...CLASSIC_5X3_SPEC,
    paytable: {
      '10': { '3': 5, '4': 15, '5': 50 },
      'J': { '3': 5, '4': 15, '5': 60 },
      'Q': { '3': 5, '4': 20, '5': 75 },
      'K': { '3': 10, '4': 25, '5': 100 },
      'GEM': { '3': 15, '4': 50, '5': 200 },
      'BELL': { '3': 20, '4': 75, '5': 300 },
      'SEVEN': { '3': 25, '4': 100, '5': 500 },
      'WILD': { '3': 50, '4': 200, '5': 1000 },
    },
    reelStrips: { base: Array(5).fill(STRIP), freeSpins: Array(5).fill(STRIP) },
    ...overrides,
  })
}

const spec = testSpec()
const BET = 5
const TOTAL_BET = BET * 20
const queue = (...tuples: Array<Array<number>>) => createStopQueueRng(tuples)

describe('reels', () => {
  it('wraps circularly at index L - 1', () => {
    expect(visibleGrid([['A', 'B', 'C', 'D']], [3])).toEqual([['D', 'A', 'B']])
    expect(evaluateSpin(spec, 'base', [18, 3, 3, 3, 3], BET).grid[0]).toEqual([
      'Q',
      'WILD',
      'WILD',
    ])
  })
})

describe('payline precedence', () => {
  const line = (symbols: Array<string>, mult = 1) =>
    evaluatePayline(spec, symbols, BET, mult, 0)

  it('prefers the substituted symbol when it pays more', () => {
    expect(line(['WILD', 'WILD', 'WILD', 'WILD', 'SEVEN'])).toEqual({
      lineIndex: 0,
      symbol: 'SEVEN',
      count: 5,
      payout: 500 * BET,
    })
  })
  it('prefers pure wilds when they pay more', () => {
    expect(line(['WILD', 'WILD', 'WILD', '10', 'J'])).toEqual({
      lineIndex: 0,
      symbol: 'WILD',
      count: 3,
      payout: 50 * BET,
    })
  })
  it('gives a tie to the substituted symbol', () => {
    expect(line(['WILD', 'WILD', 'WILD', 'GEM', '10'])).toEqual({
      lineIndex: 0,
      symbol: 'GEM',
      count: 4,
      payout: 50 * BET,
    })
  })
  it('never substitutes for scatter', () => {
    expect(line(['WILD', 'WILD', 'SCATTER', 'SCATTER', 'SCATTER'])).toBeNull()
  })
  it('applies the line multiplier', () => {
    expect(line(['K', 'K', 'K', 'Q', 'Q'], 2)?.payout).toBe(10 * BET * 2)
  })
})

describe('scatters', () => {
  it.each([
    [THREE_SCATTERS, 3, 2, 10],
    [FOUR_SCATTERS, 4, 10, 15],
    [FIVE_SCATTERS, 5, 50, 20],
  ])('pays anywhere: %j', (stops, count, mult, freeSpins) => {
    const s = evaluateSpin(spec, 'base', stops, BET)
    expect(s.scatterCount).toBe(count)
    expect(s.scatterWin).toBe(mult * TOTAL_BET)
    expect(s.freeSpinsAwarded).toBe(freeSpins)
    expect(s.lineWins).toEqual([])
  })
  it('is not multiplied in free spins', () => {
    expect(
      evaluateSpin(spec, 'freeSpins', THREE_SCATTERS, BET).scatterWin,
    ).toBe(2 * TOTAL_BET)
  })
})

describe('playRound', () => {
  it('plays a dead round', () => {
    const r = playRound(spec, queue(DEAD), BET)
    expect(r).toMatchObject({
      totalBet: TOTAL_BET,
      totalWin: 0,
      capped: false,
      freeSpins: [],
    })
  })

  it('triggers free spins with doubled line wins', () => {
    const r = playRound(
      spec,
      queue(THREE_SCATTERS, ALL_WILD, ...Array(9).fill(DEAD)),
      BET,
    )
    expect(r.freeSpins).toHaveLength(10)
    expect(r.freeSpins[0].lineWins).toHaveLength(20)
    expect(r.freeSpins[0].lineWins[0].payout).toBe(1000 * BET * 2)
    expect(r.totalWin).toBe(2 * TOTAL_BET + 20 * 1000 * BET * 2)
  })

  it('retriggers up to maxFreeSpinsPerRound', () => {
    const r = playRound(spec, queue(...Array(80).fill(THREE_SCATTERS)), BET)
    expect(r.freeSpins).toHaveLength(50)
    expect(r.totalWin).toBe(51 * 2 * TOTAL_BET)
  })

  it('caps the base spin and skips free spins', () => {
    const capped = testSpec({ maxWinMultiplier: 100 })
    const r = playRound(capped, queue(ALL_WILD), BET)
    expect(r).toMatchObject({
      totalWin: 100 * TOTAL_BET,
      capped: true,
      freeSpins: [],
    })
  })

  it('stops the free spin loop as soon as the cap is hit', () => {
    const capped = testSpec({ maxWinMultiplier: 100 })
    const r = playRound(
      capped,
      queue(THREE_SCATTERS, ALL_WILD, ...Array(9).fill(DEAD)),
      BET,
    )
    expect(r.freeSpins).toHaveLength(1)
    expect(r).toMatchObject({ totalWin: 100 * TOTAL_BET, capped: true })
  })

  it('rejects bets outside allowedBetsPerLine', () => {
    expect(() => playRound(spec, queue(DEAD), 3)).toThrow(RangeError)
  })

  it('is deterministic with a seeded rng', () => {
    const a = playRound(CLASSIC_5X3_SPEC, createSeededRng(42), 1)
    const b = playRound(CLASSIC_5X3_SPEC, createSeededRng(42), 1)
    expect(a).toEqual(b)
  })
})

describe('spec validation', () => {
  it('accepts the shipped spec', () => {
    expect(CLASSIC_5X3_SPEC.paylines).toHaveLength(20)
  })
  it('rejects a non-integer payout', () => {
    const bad = {
      ...spec,
      paytable: { ...spec.paytable, '10': { '3': 5.5, '4': 15, '5': 50 } },
    }
    expect(SlotSpecSchema.safeParse(bad).success).toBe(false)
  })
  it('rejects scatters closer than 3', () => {
    const close = [
      'SCATTER',
      'K',
      'SCATTER',
      ...STRIP.slice(3).filter((s) => s !== 'SCATTER'),
    ]
    const bad = {
      ...spec,
      reelStrips: {
        ...spec.reelStrips,
        base: [close, ...spec.reelStrips.base.slice(1)],
      },
    }
    expect(SlotSpecSchema.safeParse(bad).success).toBe(false)
  })
  it('rejects an out-of-range payline row', () => {
    const bad = {
      ...spec,
      paylines: [[3, 1, 1, 1, 1], ...spec.paylines.slice(1)],
    }
    expect(SlotSpecSchema.safeParse(bad).success).toBe(false)
  })
})
