import { createFileRoute } from '@tanstack/react-router'
import { z } from 'zod'
import { CLASSIC_5X3_SPEC, playRound } from '@gaming/slot-engine'
import { createCryptoRng } from '@gaming/slot-engine/server'

const SpinRequestSchema = z.object({
  betPerLine: z
    .number()
    .int()
    .refine(
      (v) => CLASSIC_5X3_SPEC.allowedBetsPerLine.includes(v),
      'Invalid betPerLine',
    ),
})

const rng = createCryptoRng()

export const Route = createFileRoute('/api/spin')({
  server: {
    handlers: {
      POST: async ({ request }) => {
        let body: unknown
        try {
          body = await request.json()
        } catch {
          return Response.json({ error: 'Invalid JSON' }, { status: 400 })
        }
        const parsed = SpinRequestSchema.safeParse(body)
        if (!parsed.success) {
          return Response.json({ error: 'Invalid betPerLine' }, { status: 400 })
        }
        const result = playRound(CLASSIC_5X3_SPEC, rng, parsed.data.betPerLine)
        return Response.json(result, {
          headers: { 'Cache-Control': 'no-store' },
        })
      },
    },
  },
})
