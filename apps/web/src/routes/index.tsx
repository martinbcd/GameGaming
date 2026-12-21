import { createFileRoute, redirect } from '@tanstack/react-router'

// the Haxe client at /play is the game; / just sends visitors there
export const Route = createFileRoute('/')({
  beforeLoad: () => {
    throw redirect({ to: '/play' })
  },
})
