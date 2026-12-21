import { createInterface } from 'node:readline'
import { CLASSIC_5X3_SPEC, createStopQueueRng, playRound } from './index'

// JSONL in: {"betPerLine", "baseStops", "freeSpinStops"}; JSONL out: RoundResult
const lines = createInterface({ input: process.stdin, crlfDelay: Infinity })
for await (const line of lines) {
  if (!line.trim()) continue
  const req = JSON.parse(line) as {
    betPerLine: number
    baseStops: Array<number>
    freeSpinStops?: Array<Array<number>>
  }
  const rng = createStopQueueRng([req.baseStops, ...(req.freeSpinStops ?? [])])
  process.stdout.write(
    JSON.stringify(playRound(CLASSIC_5X3_SPEC, rng, req.betPerLine)) + '\n',
  )
}
