import { createFileRoute } from '@tanstack/react-router'
import { CLASSIC_5X3_SPEC } from '@gaming/slot-engine'

export const Route = createFileRoute('/api/health')({
  server: {
    handlers: {
      GET: () =>
        Response.json(
          {
            status: 'ok',
            specId: CLASSIC_5X3_SPEC.id,
            specVersion: CLASSIC_5X3_SPEC.version,
          },
          { headers: { 'Cache-Control': 'no-store' } },
        ),
    },
  },
})
