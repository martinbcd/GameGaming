import { SCATTER, WILD } from './schema'
import type { Rng } from './rng'
import type { SlotSpec } from './schema'

export type SpinMode = 'base' | 'freeSpins'
type Size = '3' | '4' | '5'

export interface LineWin {
  lineIndex: number
  symbol: string
  count: number
  payout: number
}

export interface SpinResult {
  mode: SpinMode
  stops: Array<number>
  /** grid[reel][row] */
  grid: Array<Array<string>>
  lineWins: Array<LineWin>
  scatterCount: number
  scatterWin: number
  freeSpinsAwarded: number
  spinWin: number
}

export interface RoundResult {
  specId: string
  specVersion: string
  betPerLine: number
  totalBet: number
  totalWin: number
  capped: boolean
  baseSpin: SpinResult
  freeSpins: Array<SpinResult>
}

export function visibleGrid(
  strips: Array<Array<string>>,
  stops: Array<number>,
): Array<Array<string>> {
  return strips.map((strip, r) => {
    const s = stops[r]
    const n = strip.length
    return [strip[s % n], strip[(s + 1) % n], strip[(s + 2) % n]]
  })
}

function pay(spec: SlotSpec, symbol: string, count: number): number {
  return count >= 3 ? spec.paytable[symbol][String(count) as Size] : 0
}

export function evaluatePayline(
  spec: SlotSpec,
  symbols: Array<string>,
  betPerLine: number,
  lineMultiplier: number,
  lineIndex: number,
): LineWin | null {
  let wildCount = 0
  while (wildCount < symbols.length && symbols[wildCount] === WILD) wildCount++
  const wildMult = pay(spec, WILD, wildCount)

  const target = symbols.find((s) => s !== WILD)
  let subCount = 0
  let subMult = 0
  if (target !== undefined && target !== SCATTER) {
    while (
      subCount < symbols.length &&
      (symbols[subCount] === target || symbols[subCount] === WILD)
    )
      subCount++
    subMult = pay(spec, target, subCount)
  }

  if (wildMult === 0 && subMult === 0) return null
  if (wildMult > subMult) {
    return {
      lineIndex,
      symbol: WILD,
      count: wildCount,
      payout: wildMult * betPerLine * lineMultiplier,
    }
  }
  return {
    lineIndex,
    symbol: target as string,
    count: subCount,
    payout: subMult * betPerLine * lineMultiplier,
  }
}

export function evaluateSpin(
  spec: SlotSpec,
  mode: SpinMode,
  stops: Array<number>,
  betPerLine: number,
): SpinResult {
  const grid = visibleGrid(spec.reelStrips[mode], stops)
  const lineMultiplier = mode === 'freeSpins' ? spec.freeSpinMultiplier : 1
  const lineWins: Array<LineWin> = []
  spec.paylines.forEach((rows, i) => {
    const win = evaluatePayline(
      spec,
      rows.map((row, r) => grid[r][row]),
      betPerLine,
      lineMultiplier,
      i,
    )
    if (win) lineWins.push(win)
  })
  let scatterCount = 0
  for (const col of grid) {
    for (const sym of col) {
      if (sym === SCATTER) scatterCount++
    }
  }
  const scatterPay =
    scatterCount >= 3
      ? spec.scatterPayouts[String(scatterCount) as Size]
      : undefined
  const totalBet = betPerLine * spec.paylines.length
  // scatter wins are never multiplied by freeSpinMultiplier
  const scatterWin = scatterPay ? scatterPay.totalBetMultiplier * totalBet : 0
  const freeSpinsAwarded = scatterPay ? scatterPay.freeSpins : 0
  const spinWin = lineWins.reduce((sum, w) => sum + w.payout, 0) + scatterWin
  return {
    mode,
    stops,
    grid,
    lineWins,
    scatterCount,
    scatterWin,
    freeSpinsAwarded,
    spinWin,
  }
}

export function playRound(
  spec: SlotSpec,
  rng: Rng,
  betPerLine: number,
): RoundResult {
  if (!spec.allowedBetsPerLine.includes(betPerLine))
    throw new RangeError('Invalid betPerLine ' + betPerLine)
  const spin = (mode: SpinMode) =>
    evaluateSpin(
      spec,
      mode,
      spec.reelStrips[mode].map((strip) => rng.nextInt(strip.length)),
      betPerLine,
    )
  const totalBet = betPerLine * spec.paylines.length
  const maxWinCap = totalBet * spec.maxWinMultiplier

  const baseSpin = spin('base')
  let runningWin = baseSpin.spinWin
  let capped = false
  let totalFreeSpinsAwarded = Math.min(
    baseSpin.freeSpinsAwarded,
    spec.maxFreeSpinsPerRound,
  )
  let remainingFreeSpins = totalFreeSpinsAwarded
  const freeSpins: Array<SpinResult> = []
  if (runningWin >= maxWinCap) {
    runningWin = maxWinCap
    capped = true
    remainingFreeSpins = 0
  }
  while (remainingFreeSpins > 0) {
    remainingFreeSpins -= 1
    const fs = spin('freeSpins')
    freeSpins.push(fs)
    runningWin += fs.spinWin
    if (fs.freeSpinsAwarded > 0) {
      const added = Math.min(
        fs.freeSpinsAwarded,
        spec.maxFreeSpinsPerRound - totalFreeSpinsAwarded,
      )
      totalFreeSpinsAwarded += added
      remainingFreeSpins += added
    }
    if (runningWin >= maxWinCap) {
      runningWin = maxWinCap
      capped = true
      break
    }
  }
  return {
    specId: spec.id,
    specVersion: spec.version,
    betPerLine,
    totalBet,
    totalWin: runningWin,
    capped,
    baseSpin,
    freeSpins,
  }
}
