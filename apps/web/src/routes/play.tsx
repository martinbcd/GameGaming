import { Link, createFileRoute } from '@tanstack/react-router'
import { useEffect, useState } from 'react'

export const Route = createFileRoute('/play')({ component: Play })

declare global {
  interface Window {
    gaming?: {
      include: (
        iframeId: string,
        params: Record<string, string>,
      ) => Promise<void>
    }
  }
}

/** Loads the Haxe client the way a casino would: launcher script + iframe. */
function Play() {
  const [started, setStarted] = useState(false)
  const [error, setError] = useState<string | null>(null)

  useEffect(() => {
    if (!started) return
    const script = document.createElement('script')
    script.src = '/launcher/launcher.min.js'
    script.onload = () => {
      window.gaming
        ?.include('Game', { gameid: 'classic-5x3', mode: 'demo', api: '/api' })
        .catch(() => setError('Could not load the game'))
    }
    script.onerror = () => setError('Could not load the launcher')
    document.body.append(script)
    return () => script.remove()
  }, [started])

  return (
    <main className="flex min-h-screen flex-col items-center gap-4 bg-slate-950 p-4 text-slate-100">
      <h1 className="text-2xl font-bold text-amber-400">Gem Bells</h1>
      {started ? (
        <iframe
          id="Game"
          title="Gem Bells"
          className="aspect-video w-full max-w-6xl rounded-lg border border-slate-700"
        />
      ) : (
        <button
          type="button"
          className="rounded-lg bg-amber-500 px-8 py-3 text-lg font-bold text-slate-950"
          onClick={() => setStarted(true)}
        >
          Try it
        </button>
      )}
      {error && (
        <p role="alert" className="text-red-400">
          {error}
        </p>
      )}
      <Link to="/about" className="text-sm text-amber-300 underline">
        How it is built and the RTP proof
      </Link>
    </main>
  )
}
