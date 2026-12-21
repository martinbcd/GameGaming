import { createFileRoute, redirect } from '@tanstack/react-router'

// the game now lives on the front page; keep old /play links working
export const Route = createFileRoute('/play')({
  beforeLoad: () => {
    throw redirect({ to: '/' })
  },
})
