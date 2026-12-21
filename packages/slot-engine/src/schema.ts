import { z } from 'zod'

export const WILD = 'WILD'
export const SCATTER = 'SCATTER'

const count = z.int().min(0)
const PayBySize = z.object({ '3': count, '4': count, '5': count })
const ScatterPay = z.object({ totalBetMultiplier: count, freeSpins: count })
const Strip = z.array(z.string()).min(3)

export const SlotSpecSchema = z
  .object({
    id: z.string().min(1),
    version: z.string().min(1),
    rows: z.literal(3),
    reels: z.literal(5),
    allowedBetsPerLine: z.array(z.int().positive()).min(1),
    freeSpinMultiplier: z.int().positive(),
    maxFreeSpinsPerRound: count,
    maxWinMultiplier: z.int().positive(),
    symbols: z
      .array(
        z.object({
          id: z.string().min(1),
          label: z.string().min(1),
          isWild: z.boolean().optional(),
          isScatter: z.boolean().optional(),
        }),
      )
      .min(1),
    paylines: z.array(z.array(z.int().min(0).max(2)).length(5)).min(1),
    paytable: z.record(z.string(), PayBySize),
    scatterPayouts: z.object({
      '3': ScatterPay,
      '4': ScatterPay,
      '5': ScatterPay,
    }),
    reelStrips: z.object({
      base: z.array(Strip).length(5),
      freeSpins: z.array(Strip).length(5),
    }),
    mathBounds: z.object({
      targetRtpMin: z.number(),
      targetRtpMax: z.number(),
      expectedAnalyticalRtp: z.number(),
      minHitFrequency: z.number(),
      maxHitFrequency: z.number(),
    }),
  })
  .superRefine((spec, ctx) => {
    const issue = (message: string) => ctx.addIssue({ code: 'custom', message })
    const ids = new Set(spec.symbols.map((s) => s.id))
    if (ids.size !== spec.symbols.length) issue('Duplicate symbol ids')
    if (!spec.symbols.some((s) => s.id === WILD && s.isWild))
      issue('Missing WILD symbol')
    if (!spec.symbols.some((s) => s.id === SCATTER && s.isScatter))
      issue('Missing SCATTER symbol')
    for (const id of ids) {
      if (id !== SCATTER && !(id in spec.paytable))
        issue('No paytable entry for ' + id)
    }
    for (const id of Object.keys(spec.paytable)) {
      if (!ids.has(id) || id === SCATTER)
        issue('Paytable entry for unknown or scatter symbol ' + id)
    }
    if (
      new Set(spec.paylines.map((l) => l.join())).size !== spec.paylines.length
    )
      issue('Duplicate paylines')
    for (const [mode, strips] of Object.entries(spec.reelStrips)) {
      strips.forEach((strip, r) => {
        for (const sym of strip)
          if (!ids.has(sym))
            issue(mode + ' reel ' + r + ' has unknown symbol ' + sym)
        const pos = strip.flatMap((sym, i) => (sym === SCATTER ? [i] : []))
        // circular gap >= 3 keeps at most one scatter visible per reel
        if (pos.length > 1) {
          pos.forEach((p, i) => {
            const next = pos[(i + 1) % pos.length]
            if ((next - p + strip.length) % strip.length < 3)
              issue(mode + ' reel ' + r + ' has scatters closer than 3')
          })
        }
      })
    }
  })

export type SlotSpec = z.infer<typeof SlotSpecSchema>
