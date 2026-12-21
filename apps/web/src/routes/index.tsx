import { Link, createFileRoute } from '@tanstack/react-router'
import { useEffect, useState } from 'react'
import { CLASSIC_5X3_SPEC } from '@gaming/slot-engine'
import report from '#/data/math-report.json'
import { int, pct } from '#/components/MathCharts'

export const Route = createFileRoute('/')({ component: Home })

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

const GITHUB = 'https://github.com/martinbcd/GameGaming'
const SPEC = CLASSIC_5X3_SPEC
const { exact, exhaustive, simulation: sim } = report
const scatter = SPEC.scatterPayouts

const STATS = [
  {
    label: 'Return to player',
    value: pct(Number(exact.rtp)),
    note: pct(sim.rtp) + ' over ' + int(sim.rounds / 1e6) + 'M rounds',
  },
  {
    label: 'Hit frequency',
    value: pct(exact.hitFrequency, 1),
    note: '1 in ' + (1 / exact.hitFrequency).toFixed(2) + ' rounds win',
  },
  {
    label: 'Free spins',
    value: [scatter['3'], scatter['4'], scatter['5']]
      .map((s) => s.freeSpins)
      .join(' / '),
    note: '1 in ' + Math.round(1 / exact.bonusProbability) + ' rounds',
  },
  {
    label: 'Free spin wins',
    value: SPEC.freeSpinMultiplier + '×',
    note: 'retriggers, max ' + SPEC.maxFreeSpinsPerRound + ' a round',
  },
  {
    label: 'Max win',
    value: int(SPEC.maxWinMultiplier) + '×',
    note: 'total bet',
  },
]

const FEATURES = [
  {
    title: 'The server decides',
    body: 'Each spin is a POST to /api/spin. node:crypto picks the reel stops and the server settles the whole round, free spins included. The client only animates the result.',
  },
  {
    title: 'One spec, two engines',
    body: 'A TypeScript engine plays the game and a Python suite checks its math. Both read the same JSON spec, and a parity test replays rounds through both.',
  },
  {
    title: 'Proven, then measured',
    body:
      'The RTP is worked out as an exact fraction, matched by playing all ' +
      int(exhaustive.base.combinations + exhaustive.freeSpins.combinations) +
      ' stop combinations, and confirmed by a ' +
      int(sim.rounds / 1e6) +
      'M-round simulation.',
  },
]

/** Loads the Haxe client the way a casino would: launcher script + iframe. */
function Game() {
  const [error, setError] = useState<string | null>(null)

  useEffect(() => {
    let cancelled = false
    const launch = () => {
      if (cancelled) return
      if (!window.gaming) {
        setError('Could not load the launcher')
        return
      }
      window.gaming
        .include('Game', { gameid: 'classic-5x3', mode: 'demo', api: '/api' })
        .catch(() => {
          if (!cancelled) setError('Could not load the game')
        })
    }

    // already loaded on an earlier visit to this page
    if (window.gaming) {
      launch()
      return () => {
        cancelled = true
      }
    }

    const script = document.createElement('script')
    script.src = '/launcher/launcher.min.js'
    script.onload = launch
    script.onerror = () => {
      if (!cancelled) setError('Could not load the launcher')
    }
    document.body.append(script)
    return () => {
      cancelled = true
      script.onload = null
      script.onerror = null
      script.remove()
    }
  }, [])

  return (
    <div className="relative mx-auto max-w-5xl">
      <div
        aria-hidden
        className="absolute -inset-6 -z-10 rounded-[2rem] bg-amber-500/15 blur-3xl"
      />
      <iframe
        id="Game"
        title="Gem Bells, playable demo"
        className="block aspect-[2/3] w-full rounded-2xl sm:aspect-[4/3] lg:aspect-video bg-black shadow-2xl ring-1 shadow-black/60 ring-white/10"
      />
      {error && (
        <p role="alert" className="mt-3 text-center text-red-400">
          {error}
        </p>
      )}
    </div>
  )
}

function Home() {
  return (
    <div className="min-h-screen overflow-x-hidden bg-slate-950 bg-[radial-gradient(ellipse_80%_50%_at_50%_-10%,rgba(245,158,11,0.18),transparent),radial-gradient(ellipse_60%_40%_at_100%_30%,rgba(147,51,234,0.12),transparent)] text-slate-100">
      <header className="mx-auto flex max-w-6xl items-center justify-between px-4 py-5">
        <span className="flex items-center gap-2 text-lg font-bold tracking-tight">
          <span aria-hidden className="text-amber-400">
            ◆
          </span>
          Gem Bells
        </span>
        <nav className="flex items-center gap-5 text-sm text-slate-300">
          <Link to="/about" className="hover:text-white">
            How it is built
          </Link>
          <a href={GITHUB} className="hover:text-white">
            GitHub
          </a>
        </nav>
      </header>

      <main className="mx-auto max-w-6xl space-y-16 px-4 pb-16">
        <section className="space-y-6 sm:pt-4">
          <div className="mx-auto max-w-3xl space-y-4 text-center">
            <p className="text-xs font-semibold tracking-widest text-amber-400 uppercase">
              Original 5×3 video slot · playable demo
            </p>
            <h1 className="bg-linear-to-b from-amber-200 to-amber-500 bg-clip-text text-4xl font-extrabold tracking-tight text-transparent sm:text-6xl">
              Gem Bells
            </h1>
            <p className="text-base text-slate-300 sm:text-lg">
              {SPEC.paylines.length} lines, wilds and scatter free spins that
              pay {SPEC.freeSpinMultiplier}×. Built with Haxe and Heaps on the
              front, TypeScript on the server, and a Python suite that proves
              the {pct(Number(exact.rtp))} RTP.
            </p>
          </div>

          <Game />

          <p className="text-center text-sm text-slate-400">
            Demo credits only, stored in this browser. No real money.
          </p>

          <dl className="grid grid-cols-2 gap-3 sm:grid-cols-3 lg:grid-cols-5">
            {STATS.map((s) => (
              <div
                key={s.label}
                className="rounded-xl border border-white/10 bg-slate-900/70 p-4 backdrop-blur last:col-span-2 sm:last:col-span-1"
              >
                <dt className="text-xs text-slate-400">{s.label}</dt>
                <dd className="mt-1 text-2xl font-semibold text-slate-50">
                  {s.value}
                </dd>
                <dd className="mt-0.5 text-xs text-slate-500">{s.note}</dd>
              </div>
            ))}
          </dl>
        </section>

        <section aria-labelledby="built-h" className="space-y-6">
          <div className="space-y-2 text-center">
            <p className="text-xs font-semibold tracking-widest text-amber-400 uppercase">
              Under the hood
            </p>
            <h2 id="built-h" className="text-2xl font-bold sm:text-3xl">
              Built like a production slot
            </h2>
          </div>
          <div className="grid gap-4 md:grid-cols-3">
            {FEATURES.map((f) => (
              <div
                key={f.title}
                className="rounded-xl border border-white/10 bg-slate-900/70 p-5"
              >
                <h3 className="font-semibold text-slate-50">{f.title}</h3>
                <p className="mt-2 text-sm leading-relaxed text-slate-400">
                  {f.body}
                </p>
              </div>
            ))}
          </div>
          <div className="flex flex-wrap justify-center gap-3">
            <Link
              to="/about"
              className="rounded-lg bg-amber-500 px-5 py-2.5 font-bold text-slate-950 hover:bg-amber-400"
            >
              Read the RTP proofs
            </Link>
            <a
              href={GITHUB}
              className="rounded-lg border border-slate-600 px-5 py-2.5 font-semibold hover:border-slate-400"
            >
              Source on GitHub
            </a>
          </div>
        </section>
      </main>

      <footer className="border-t border-white/10 py-6 text-center text-xs text-slate-500">
        Gem Bells is a portfolio demo. Demo credits only, no real-money play.
      </footer>
    </div>
  )
}
