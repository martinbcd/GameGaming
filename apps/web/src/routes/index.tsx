import { Link, createFileRoute } from '@tanstack/react-router'
import { useEffect, useRef, useState } from 'react'
import { CLASSIC_5X3_SPEC, visibleGrid } from '@gaming/slot-engine'
import { ReelGrid } from '#/components/ReelGrid'
import { DEFAULT_SAVE, loadSave, persistSave, resetSave } from '#/lib/save'
import type { LineWin, RoundResult } from '@gaming/slot-engine'
import type { SaveData } from '#/lib/save'

export const Route = createFileRoute('/')({ component: Home })

const SPEC = CLASSIC_5X3_SPEC
const LINES = SPEC.paylines.length
const REEL_STAGGER_MS = 180
const RESULT_PAUSE_MS = 700
const wait = (ms: number) => new Promise((resolve) => setTimeout(resolve, ms))
const fmt = (n: number) => n.toLocaleString('en-US')

function Home() {
  const [save, setSave] = useState<SaveData>(DEFAULT_SAVE)
  const [hydrated, setHydrated] = useState(false)
  const [grid, setGrid] = useState(() =>
    visibleGrid(SPEC.reelStrips.base, [0, 5, 10, 15, 20]),
  )
  const [lineWins, setLineWins] = useState<Array<LineWin>>([])
  const [stoppedReels, setStoppedReels] = useState(5)
  const [spinning, setSpinning] = useState(false)
  const [freeSpin, setFreeSpin] = useState<{
    current: number
    total: number
  } | null>(null)
  const [error, setError] = useState<string | null>(null)
  const spinningRef = useRef(false)

  // read localStorage only after hydration so server and client HTML match
  useEffect(() => {
    setSave(loadSave())
    setHydrated(true)
  }, [])

  const totalBet = save.betPerLine * LINES
  const canSpin = hydrated && !spinning && save.credits >= totalBet

  async function reveal(result: RoundResult['baseSpin'], stagger: number) {
    setLineWins(result.lineWins)
    setGrid(result.grid)
    for (let reel = 1; reel <= 5; reel++) {
      await wait(stagger)
      setStoppedReels(reel)
    }
    await wait(result.spinWin > 0 ? RESULT_PAUSE_MS : stagger)
  }

  async function spin() {
    if (spinningRef.current || !canSpin) return
    spinningRef.current = true
    setSpinning(true)
    setError(null)
    setStoppedReels(0)
    setLineWins([])
    const stagger = window.matchMedia('(prefers-reduced-motion: reduce)')
      .matches
      ? 0
      : REEL_STAGGER_MS
    const debited = { ...save, credits: save.credits - totalBet, lastWin: 0 }
    setSave(debited)
    persistSave(debited)
    try {
      const res = await fetch('/api/spin', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ betPerLine: save.betPerLine }),
      })
      if (!res.ok) throw new Error('Spin failed (' + res.status + ')')
      const round = (await res.json()) as RoundResult
      await reveal(round.baseSpin, stagger)
      for (const [i, fs] of round.freeSpins.entries()) {
        setFreeSpin({ current: i + 1, total: round.freeSpins.length })
        setStoppedReels(0)
        await reveal(fs, stagger)
      }
      const settled = {
        ...debited,
        credits: debited.credits + round.totalWin,
        lastWin: round.totalWin,
      }
      setSave(settled)
      persistSave(settled)
    } catch (e) {
      // refund the stake when the round never resolved
      const refunded = { ...debited, credits: debited.credits + totalBet }
      setSave(refunded)
      persistSave(refunded)
      setError(e instanceof Error ? e.message : 'Spin failed')
      setStoppedReels(5)
    } finally {
      setFreeSpin(null)
      setSpinning(false)
      spinningRef.current = false
    }
  }

  const spinRef = useRef(spin)
  spinRef.current = spin
  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      const tag = (e.target as HTMLElement | null)?.tagName
      if (
        e.code !== 'Space' ||
        tag === 'BUTTON' ||
        tag === 'SELECT' ||
        tag === 'INPUT'
      )
        return
      e.preventDefault()
      void spinRef.current()
    }
    window.addEventListener('keydown', onKey)
    return () => window.removeEventListener('keydown', onKey)
  }, [])

  function changeBet(betPerLine: number) {
    const next = { ...save, betPerLine }
    setSave(next)
    persistSave(next)
  }

  return (
    <main className="mx-auto flex min-h-screen max-w-3xl flex-col gap-4 bg-slate-950 p-4 text-slate-100">
      <h1 className="text-center text-2xl font-bold text-amber-400">
        Slot Demo
      </h1>

      <div className="flex justify-between text-lg" aria-live="polite">
        <span>
          Credits: <strong>{fmt(save.credits)}</strong>
        </span>
        <span>
          Last win: <strong>{fmt(save.lastWin)}</strong>
        </span>
      </div>

      <div
        className="h-8 text-center font-semibold text-purple-300"
        aria-live="polite"
      >
        {freeSpin &&
          'Free Spin ' +
            freeSpin.current +
            ' / ' +
            freeSpin.total +
            ' — ' +
            SPEC.freeSpinMultiplier +
            '×'}
      </div>

      <ReelGrid
        grid={grid}
        stoppedReels={stoppedReels}
        lineWins={lineWins}
        paylines={SPEC.paylines}
      />

      {error && (
        <p role="alert" className="text-center text-red-400">
          {error}
        </p>
      )}

      <div className="flex flex-wrap items-center justify-center gap-3">
        <label className="flex items-center gap-2">
          Bet per line
          <select
            className="rounded bg-slate-800 px-2 py-1"
            value={save.betPerLine}
            disabled={spinning}
            onChange={(e) => changeBet(Number(e.target.value))}
          >
            {SPEC.allowedBetsPerLine.map((b) => (
              <option key={b} value={b}>
                {b}
              </option>
            ))}
          </select>
        </label>
        <span>Total bet: {fmt(totalBet)}</span>
        <button
          type="button"
          className="rounded-lg bg-amber-500 px-8 py-3 text-lg font-bold text-slate-950 disabled:opacity-40"
          disabled={!canSpin}
          onClick={() => void spin()}
        >
          {spinning ? 'Spinning…' : 'Spin'}
        </button>
        <button
          type="button"
          className="rounded-lg border border-slate-600 px-4 py-2 disabled:opacity-40"
          disabled={spinning}
          onClick={() => setSave(resetSave(save))}
        >
          Reset credits
        </button>
      </div>
      <p className="text-center text-sm text-slate-400">
        Press Space to spin. Demo credits only, stored in this browser.
      </p>
      <p className="text-center text-sm">
        <Link to="/play" className="text-amber-300 underline">
          WebGL version
        </Link>{' '}
        ·{' '}
        <Link to="/about" className="text-amber-300 underline">
          How it is built and the RTP proof
        </Link>
      </p>

      <details className="rounded-lg bg-slate-900 p-3">
        <summary className="cursor-pointer font-semibold">Paytable</summary>
        <table className="mt-2 w-full text-left text-sm">
          <thead>
            <tr>
              <th>Symbol</th>
              <th>3</th>
              <th>4</th>
              <th>5</th>
            </tr>
          </thead>
          <tbody>
            {SPEC.symbols
              .filter((s) => s.id in SPEC.paytable)
              .map((s) => (
                <tr key={s.id}>
                  <td>{s.label}</td>
                  <td>{SPEC.paytable[s.id]['3']}×</td>
                  <td>{SPEC.paytable[s.id]['4']}×</td>
                  <td>{SPEC.paytable[s.id]['5']}×</td>
                </tr>
              ))}
          </tbody>
        </table>
        <p className="mt-2 text-sm">
          Line pays are × bet per line, left to right on {LINES} lines. Wild
          substitutes for all but Scatter. Free spin line wins pay{' '}
          {SPEC.freeSpinMultiplier}×.
        </p>
        <ul className="mt-2 text-sm">
          {(['3', '4', '5'] as const).map((k) => (
            <li key={k}>
              {k} Scatters anywhere: {SPEC.scatterPayouts[k].totalBetMultiplier}
              × total bet + {SPEC.scatterPayouts[k].freeSpins} free spins
            </li>
          ))}
        </ul>
        <p className="mt-2 text-sm">
          Theoretical RTP:{' '}
          {(SPEC.mathBounds.expectedAnalyticalRtp * 100).toFixed(2)}%. Max win{' '}
          {fmt(SPEC.maxWinMultiplier)}× total bet.
        </p>
      </details>
    </main>
  )
}
