import { Link, createFileRoute } from '@tanstack/react-router'
import { CLASSIC_5X3_SPEC } from '@gaming/slot-engine'
import report from '#/data/math-report.json'
import {
  ConvergenceChart,
  ReplicationPlot,
  RtpBar,
  SERIES,
  int,
  pct,
} from '#/components/MathCharts'
import type { ReactNode } from 'react'

export const Route = createFileRoute('/about')({
  head: () => ({ meta: [{ title: 'Gem Bells: how it is built and proven' }] }),
  component: About,
})

const GITHUB = 'https://github.com/martinbcd/GameGaming'
const SPEC = CLASSIC_5X3_SPEC
const { exact, exhaustive, simulation: sim, replications: reps } = report
const EXACT = Number(exact.rtp)
const REP_SE = sim.stdDev / Math.sqrt(sim.roundsPerReplication)
const baseLens = SPEC.reelStrips.base.map((s) => s.length)
const fsLens = SPEC.reelStrips.freeSpins.map((s) => s.length)
const symbolCount = SPEC.symbols.length

function Section({
  id,
  title,
  kicker,
  children,
}: {
  id: string
  title: string
  kicker?: string
  children: ReactNode
}) {
  return (
    <section id={id} aria-labelledby={id + '-h'} className="scroll-mt-16">
      {kicker && (
        <p className="text-xs font-semibold tracking-widest text-amber-400 uppercase">
          {kicker}
        </p>
      )}
      <h2 id={id + '-h'} className="mt-1 text-2xl font-bold text-slate-50">
        {title}
      </h2>
      <div className="mt-4 space-y-4 leading-relaxed text-slate-300">
        {children}
      </div>
    </section>
  )
}

function Card({
  children,
  className = '',
}: {
  children: ReactNode
  className?: string
}) {
  return (
    <div
      className={
        'rounded-xl border border-white/10 bg-slate-900 p-5 ' + className
      }
    >
      {children}
    </div>
  )
}

function Stat({
  label,
  value,
  note,
}: {
  label: string
  value: string
  note?: string
}) {
  return (
    <div className="rounded-lg border border-white/10 bg-slate-900 p-4">
      <div className="text-xs text-slate-400">{label}</div>
      <div className="mt-1 text-xl font-semibold text-slate-50">{value}</div>
      {note && <div className="mt-0.5 text-xs text-slate-500">{note}</div>}
    </div>
  )
}

function Proof({
  n,
  claim,
  children,
}: {
  n: number
  claim: ReactNode
  children: ReactNode
}) {
  return (
    <Card>
      <p className="font-semibold text-slate-50">
        <span className="mr-2 text-amber-400">Claim {n}.</span>
        {claim}
      </p>
      <div className="mt-3 space-y-3 text-sm leading-relaxed text-slate-300">
        {children}
      </div>
    </Card>
  )
}

/** Display formula: monospace block, scrolls instead of wrapping on small screens. */
function F({ children }: { children: ReactNode }) {
  return (
    <div className="overflow-x-auto rounded-md bg-slate-950 px-4 py-3 font-mono text-[13px] whitespace-pre text-slate-200">
      {children}
    </div>
  )
}

function Code({ children }: { children: string }) {
  return (
    <code className="rounded bg-slate-800 px-1 py-0.5 font-mono text-[0.9em] text-slate-200">
      {children}
    </code>
  )
}

const QED = <span className="float-right text-slate-500">∎</span>

function About() {
  const covered = reps.covered95
  return (
    <main className="min-h-screen bg-slate-950 text-slate-100">
      <div className="mx-auto max-w-4xl space-y-16 px-4 py-10">
        <header className="space-y-5">
          <p className="text-xs font-semibold tracking-widest text-amber-400 uppercase">
            Portfolio project · 5×3 video slot
          </p>
          <h1 className="text-4xl font-bold text-slate-50">
            Gem Bells, built like a production slot
          </h1>
          <p className="max-w-2xl text-lg text-slate-300">
            A complete slot stack: a server-side game engine, a WebGL game
            client with a casino-style launcher, cloud infrastructure, and a
            Python math suite that proves the return to player (RTP) is what the
            spec says it is.
          </p>
          <div className="flex flex-wrap gap-3">
            <Link
              to="/play"
              className="rounded-lg bg-amber-500 px-5 py-2.5 font-bold text-slate-950"
            >
              Play the game
            </Link>
            <a
              href={GITHUB}
              className="rounded-lg border border-slate-600 px-5 py-2.5 font-semibold"
            >
              Source on GitHub
            </a>
            <Link
              to="/"
              className="rounded-lg px-3 py-2.5 text-slate-400 underline-offset-4 hover:underline"
            >
              React version
            </Link>
          </div>
          <nav
            aria-label="On this page"
            className="flex flex-wrap gap-x-4 gap-y-1 text-sm text-slate-400"
          >
            {[
              ['game-data', 'Game data'],
              ['architecture', 'Architecture'],
              ['proofs', 'RTP proofs'],
              ['benchmark', 'Benchmark'],
              ['reproduce', 'Reproduce'],
            ].map(([id, label]) => (
              <a key={id} href={'#' + id} className="hover:text-slate-200">
                {label}
              </a>
            ))}
          </nav>
        </header>

        <Section id="game-data" title="Game data" kicker="At a glance">
          <div className="grid grid-cols-2 gap-3 sm:grid-cols-4">
            <Stat
              label="RTP (exact)"
              value={pct(EXACT, 3)}
              note={
                'target ' +
                pct(SPEC.mathBounds.targetRtpMin, 1) +
                '–' +
                pct(SPEC.mathBounds.targetRtpMax, 1)
              }
            />
            <Stat
              label="RTP (100M rounds)"
              value={pct(sim.rtp, 3)}
              note={'95% CI ±' + pct(1.959964 * sim.standardError, 3)}
            />
            <Stat
              label="Hit frequency"
              value={pct(exact.hitFrequency, 2)}
              note={'1 in ' + (1 / exact.hitFrequency).toFixed(2)}
            />
            <Stat
              label="Bonus frequency"
              value={'1 in ' + (1 / exact.bonusProbability).toFixed(1)}
              note="3+ scatters"
            />
            <Stat
              label="Max win"
              value={int(SPEC.maxWinMultiplier) + '×'}
              note="total bet, hard cap"
            />
            <Stat
              label="Std. deviation"
              value={sim.stdDev.toFixed(2) + '×'}
              note="per round, in total bets"
            />
            <Stat
              label="Layout"
              value={
                SPEC.reels +
                '×' +
                SPEC.rows +
                ', ' +
                SPEC.paylines.length +
                ' lines'
              }
              note="left to right"
            />
            <Stat
              label="Free spins"
              value="10 / 15 / 20"
              note={
                SPEC.freeSpinMultiplier +
                '× line wins, retriggers to ' +
                SPEC.maxFreeSpinsPerRound
              }
            />
          </div>
          <Card>
            <h3 className="font-semibold text-slate-50">
              Where the {pct(EXACT, 2)} comes from
            </h3>
            <p className="mt-1 mb-4 text-sm text-slate-400">
              Exact split of the RTP by feature, as a share of total bet.
            </p>
            <RtpBar
              parts={[
                { label: 'Base game line wins', value: exact.baseLines },
                { label: 'Base game scatter pays', value: exact.baseScatter },
                {
                  label: 'Free spins (lines and scatters)',
                  value: exact.freeSpins,
                },
              ]}
            />
            <details className="mt-4 text-sm">
              <summary className="cursor-pointer text-slate-400">
                RTP contribution per symbol (table)
              </summary>
              <table className="mt-2 w-full text-left tabular-nums">
                <thead className="text-slate-400">
                  <tr>
                    <th className="py-1 font-medium">Symbol</th>
                    <th className="py-1 text-right font-medium">Base game</th>
                    <th className="py-1 text-right font-medium">Free spins</th>
                    <th className="py-1 text-right font-medium">Total</th>
                  </tr>
                </thead>
                <tbody>
                  {exact.contributions.map((c) => (
                    <tr key={c.symbol} className="border-t border-white/5">
                      <td className="py-1">{c.symbol}</td>
                      <td className="py-1 text-right">{pct(c.base, 3)}</td>
                      <td className="py-1 text-right">{pct(c.freeSpins, 3)}</td>
                      <td className="py-1 text-right">
                        {pct(c.base + c.freeSpins, 3)}
                      </td>
                    </tr>
                  ))}
                  <tr className="border-t border-white/20 font-semibold">
                    <td className="py-1">Total</td>
                    <td className="py-1 text-right">
                      {pct(exact.baseLines + exact.baseScatter, 3)}
                    </td>
                    <td className="py-1 text-right">
                      {pct(exact.freeSpins, 3)}
                    </td>
                    <td className="py-1 text-right">{pct(EXACT, 3)}</td>
                  </tr>
                </tbody>
              </table>
            </details>
          </Card>
        </Section>

        <Section
          id="architecture"
          title="Architecture"
          kicker="How the pieces fit"
        >
          <p>
            The layout follows what real-money studios ship: the outcome is
            decided on the server, the client only animates a result it is
            given, and one versioned spec file is the single source of truth for
            the reels, paytable and limits.
          </p>
          <ol className="grid gap-3 sm:grid-cols-4">
            {[
              [
                'Launcher',
                'gaming.include() picks the live client version from version.json and mounts it in an iframe, the way a casino lobby embeds a provider game.',
              ],
              [
                'Game client',
                'Haxe 4.3 + Heaps on WebGL 2. Assets come in one .pak, KTX2/Basis textures transcoded to BC7/BC3. It never computes a win.',
              ],
              [
                'RGS endpoint',
                'POST /api/spin on TanStack Start. Zod validates the bet; node:crypto randomInt picks reel stops; the full round (base + free spins) comes back as JSON.',
              ],
              [
                'Slot engine',
                'Pure TypeScript, no I/O. Reads classic-5x3.v1.json, evaluates paylines, scatters, retriggers and the max-win cap in integers.',
              ],
            ].map(([t, d], i) => (
              <li
                key={t}
                className="rounded-lg border border-white/10 bg-slate-900 p-4 text-sm"
              >
                <div className="text-xs text-slate-500">{i + 1}</div>
                <div className="font-semibold text-slate-50">{t}</div>
                <p className="mt-1 text-slate-400">{d}</p>
              </li>
            ))}
          </ol>
          <p>
            Off to the side, the <strong>math suite</strong> (Python) reads the
            same spec file, re-implements the rules independently, and checks
            them three ways: exact analysis, exhaustive enumeration and Monte
            Carlo simulation. A parity test replays 10,000 random rounds and
            hand-built edge cases through both the TypeScript engine and the
            Python evaluator and requires identical JSON.
          </p>
          <Card className="overflow-x-auto p-0">
            <table className="w-full text-left text-sm">
              <thead className="text-slate-400">
                <tr>
                  <th className="px-4 py-2 font-medium">Path</th>
                  <th className="px-4 py-2 font-medium">What it is</th>
                </tr>
              </thead>
              <tbody className="[&_td]:px-4 [&_td]:py-2 [&_tr]:border-t [&_tr]:border-white/5">
                <tr>
                  <td>
                    <Code>packages/slot-engine</Code>
                  </td>
                  <td>
                    TS engine, Zod spec schema, seeded / crypto / stop-queue
                    RNGs, parity CLI
                  </td>
                </tr>
                <tr>
                  <td>
                    <Code>apps/web</Code>
                  </td>
                  <td>
                    TanStack Start: /api/spin, /api/health, this page, /play,
                    React demo
                  </td>
                </tr>
                <tr>
                  <td>
                    <Code>apps/client</Code>
                  </td>
                  <td>
                    Haxe + Heaps WebGL client, launcher, asset pipeline (.pak,
                    KTX2)
                  </td>
                </tr>
                <tr>
                  <td>
                    <Code>math</Code>
                  </td>
                  <td>
                    Python: exact RTP, brute force, Monte Carlo, TS/Python
                    parity (CI only)
                  </td>
                </tr>
                <tr>
                  <td>
                    <Code>infra/gcp</Code>
                  </td>
                  <td>
                    OpenTofu: Cloud Run, Artifact Registry, keyless GitHub
                    deploys (WIF)
                  </td>
                </tr>
                <tr>
                  <td>
                    <Code>.github/workflows</Code>
                  </td>
                  <td>
                    web, math and deploy pipelines; deploy runs both test suites
                    first
                  </td>
                </tr>
              </tbody>
            </table>
          </Card>
          <ul className="grid gap-2 text-sm sm:grid-cols-2">
            {[
              'Integer money only: bets, pays and balances never touch floats.',
              'Server-authoritative: the client cannot influence or compute an outcome.',
              'Deterministic replay: any round can be rebuilt from its reel stops.',
              'Pinned toolchains: Haxe, Heaps commit, Basis Universal and actions by version.',
            ].map((t) => (
              <li key={t} className="flex gap-2">
                <span aria-hidden="true" className="text-amber-400">
                  ▸
                </span>
                {t}
              </li>
            ))}
          </ul>
        </Section>

        <Section id="proofs" title="Proving the RTP" kicker="The math">
          <p>
            RTP is the expected total win of one paid round divided by its
            stake. With total bet <var>B</var> = 20<var>b</var> and round win{' '}
            <var>X</var>, RTP = E[<var>X</var>] / <var>B</var>. The claims below
            derive E[<var>X</var>] in closed form from the spec; the
            implementation in{' '}
            <a
              className="text-amber-300 underline"
              href={GITHUB + '/blob/main/math/src/slot_math/evaluator.py'}
            >
              evaluator.py
            </a>{' '}
            and{' '}
            <a
              className="text-amber-300 underline"
              href={GITHUB + '/blob/main/math/src/slot_math/exact.py'}
            >
              exact.py
            </a>{' '}
            follows them line by line.
          </p>

          <Proof
            n={1}
            claim="Every reel stop is uniform and the five reels are independent."
          >
            <p>
              The server draws each stop with <Code>crypto.randomInt(L)</Code>{' '}
              from Node, which uses rejection sampling, so every stop in{' '}
              {'{0, …, L−1}'} has probability exactly 1/<var>L</var> (no modulo
              bias). Each reel gets its own draw, so the stops are independent.
              The simulation confirms it: a chi-square test of the{' '}
              {int(sim.rounds)} base-game stops per reel gives p-values{' '}
              {sim.reelChiSquareP.map((p) => p.toFixed(2)).join(', ')}, none of
              them small. {QED}
            </p>
          </Proof>

          <Proof
            n={2}
            claim="The symbol in any fixed row of reel r has the strip frequency as its probability."
          >
            <p>
              Row <var>j</var> shows <Code>strip[(S + j) mod L]</Code>. If{' '}
              <var>S</var> is uniform on ℤ<sub>L</sub>, so is <var>S</var> +{' '}
              <var>j</var> mod <var>L</var> (adding a constant is a bijection),
              hence
            </p>
            <F>{'P(row j of reel r shows s) = c_r(s) / L_r'}</F>
            <p>
              where <var>c</var>
              <sub>r</sub>(<var>s</var>) counts symbol <var>s</var> on the
              strip. Base strip lengths are {baseLens.join(', ')}; free spin
              strips {fsLens.join(', ')}. {QED}
            </p>
          </Proof>

          <Proof
            n={3}
            claim="All 20 paylines have the same expected pay, and line RTP is a 5-fold sum."
          >
            <p>
              A payline picks one row on each reel. By claims 1 and 2 the five
              symbols on it are independent with marginals <var>p</var>
              <sub>r</sub>, whatever rows it uses. A line pays <var>b</var>·pay(
              <var>s</var>
              <sub>1</sub>…<var>s</var>
              <sub>5</sub>), where pay() is the left-to-right rule (the higher
              of the pure-wild run and the wild-substituted run). So
            </p>
            <F>
              {'E[line] = b · Σ_{s ∈ Σ⁵} pay(s₁…s₅) · Π_{r=1..5} p_r(s_r)\n\n' +
                'RTP_lines = 20 · E[line] / (20b) = Σ_{s ∈ Σ⁵} pay(s) · Π p_r(s_r)'}
            </F>
            <p>
              The lines overlap and are correlated, but expectation is linear,
              so correlation does not matter. With {symbolCount} symbols the sum
              has {int(symbolCount ** 5)} terms; in free spins every line pay is
              multiplied by {SPEC.freeSpinMultiplier}. Base game line RTP ={' '}
              {pct(exact.baseLines, 4)}. {QED}
            </p>
          </Proof>

          <Proof
            n={4}
            claim="The scatter count K follows a Poisson-binomial distribution."
          >
            <p>
              The spec validator requires scatters to be at least 3 apart on
              every strip, so a 3-row window holds at most one. The window shows
              a scatter exactly when the stop is one of the 3 positions above
              each scatter, and these sets are disjoint, so
            </p>
            <F>
              {'q_r = 3 · n_r / L_r          (n_r = scatters on reel r)\n' +
                'K = Σ_r Bernoulli(q_r),  independent  ⇒  P(K = k) = coefficient of z^k in Π_r (1 − q_r + q_r z)'}
            </F>
            <p>
              Scatter pays are 2×, 10× and 50× total bet for 3, 4 and 5, and are
              not multiplied in free spins. Bonus probability P(K ≥ 3) ={' '}
              {exact.bonusProbability.toFixed(7)}, one in{' '}
              {(1 / exact.bonusProbability).toFixed(2)} rounds. {QED}
            </p>
          </Proof>

          <Proof
            n={5}
            claim="The expected number of free spins solves a finite recursion, and Wald's identity gives their RTP."
          >
            <p>
              Let <var>u</var> be free spins awarded so far (capped at{' '}
              <var>C</var> = {SPEC.maxFreeSpinsPerRound}) and <var>n</var> the
              number still to play. Each free spin retriggers with <var>a</var>
              <sub>k</sub> = 10, 15, 20 spins for <var>K</var> = 3, 4, 5,
              trimmed so the total never exceeds <var>C</var>:
            </p>
            <F>
              {"E[u][n] = 1 + Σ_k P_fs(K = k) · E[u + a'][n − 1 + a'],   a' = min(a_k, C − u)\n" +
                'E[C][n] = n,   E[u][0] = 0'}
            </F>
            <p>
              Every step either lowers <var>n</var> with <var>u</var> fixed or
              raises <var>u</var>, so the recursion is well founded and is
              solved backwards from <var>u</var> = <var>C</var>. The number of
              free spins <var>N</var> is a stopping time (whether spin{' '}
              <var>i</var> happens depends only on spins before it) and{' '}
              <var>N</var> ≤ {SPEC.maxFreeSpinsPerRound}, so Wald's identity
              applies even though a spin's win and its retrigger are correlated:
            </p>
            <F>
              {'E[Σ_{i≤N} W_i] = E[N] · E[W]\n\n' +
                'RTP = RTP_base_lines + RTP_base_scatter + E[N] · (2 · RTP_fs_lines + RTP_fs_scatter)'}
            </F>
            <p>
              A trigger yields {exact.expectedFreeSpinsPerTrigger.toFixed(3)}{' '}
              free spins on average, each returning{' '}
              {pct(exact.freeSpinRtpPerSpin, 2)} of total bet, for a free spin
              RTP of {pct(exact.freeSpins, 3)}. {QED}
            </p>
          </Proof>

          <Proof
            n={6}
            claim="The max-win cap can only lower the RTP, and 100 million rounds never reached it."
          >
            <p>
              A round's running win never decreases, so stopping when it reaches{' '}
              {int(SPEC.maxWinMultiplier)}
              <var>B</var> pays exactly min(
              <var>X</var>, {int(SPEC.maxWinMultiplier)}
              <var>B</var>). Hence
            </p>
            <F>{'RTP_capped = RTP − E[(X − 5000B)⁺] / B  ≤  RTP'}</F>
            <p>
              The figures above are the uncapped RTP. In {int(sim.rounds)}{' '}
              simulated rounds the cap was hit {sim.capHits} times (largest win{' '}
              {sim.maxWin.toFixed(2)}×), so P(cap) &lt; 3 / {int(sim.rounds)} at
              95% confidence (rule of three). {QED}
            </p>
          </Proof>

          <Card>
            <h3 className="font-semibold text-slate-50">
              Checking the derivation, not just trusting it
            </h3>
            <ol className="mt-3 list-decimal space-y-2 pl-5 text-sm">
              <li>
                <strong>Rational arithmetic.</strong> Claims 2–5 are evaluated
                with Python's <Code>fractions.Fraction</Code>, so the RTP is an
                exact fraction whose denominator has {exact.denominatorDigits}{' '}
                digits: <Code>{exact.rtp + '…'}</Code>. It agrees with the
                floating-point solver to 10⁻¹⁵.
              </li>
              <li>
                <strong>Brute force.</strong> One base spin is played for every
                one of the {int(exhaustive.base.combinations)} stop combinations
                ({baseLens.join(' × ')}), and one free spin for all{' '}
                {int(exhaustive.freeSpins.combinations)}, summing pays as
                integers. Both totals equal the exact fractions from claims 3
                and 4 to the last digit (
                {exhaustive.base.matchesExact &&
                exhaustive.freeSpins.matchesExact
                  ? 'match'
                  : 'MISMATCH'}
                ). This checks the derivation without using it.
              </li>
              <li>
                <strong>Engine parity.</strong> The production TypeScript engine
                and the independent Python evaluator produce identical JSON for
                10,000 random rounds and for edge cases that hit the{' '}
                {SPEC.maxFreeSpinsPerRound}-spin retrigger cap and the max-win
                cap. So the numbers on this page describe the code that runs.
              </li>
              <li>
                <strong>Simulation.</strong> The one part not enumerated, the
                free spin chain of claim 5, is covered by the Monte Carlo
                benchmark below.
              </li>
            </ol>
          </Card>
        </Section>

        <Section
          id="benchmark"
          title="Statistical benchmark"
          kicker="Monte Carlo"
        >
          <p>
            {int(sim.rounds)} complete rounds (base game plus all free spins),
            in {sim.replications} independent replications of{' '}
            {int(sim.roundsPerReplication)}, each with its own PCG64 stream from
            one seed ({sim.seed}). By the central limit theorem the simulated
            RTP is approximately normal around the true RTP with standard error
            σ/√n, where σ = {sim.stdDev.toFixed(3)} total bets per round.
          </p>
          <div className="grid grid-cols-2 gap-3 sm:grid-cols-4">
            <Stat
              label="Simulated RTP"
              value={pct(sim.rtp, 3)}
              note={'exact ' + pct(EXACT, 3)}
            />
            <Stat
              label="95% confidence interval"
              value={pct(sim.ci95[0], 2) + '–' + pct(sim.ci95[1], 2)}
              note={
                sim.ci95[0] <= EXACT && EXACT <= sim.ci95[1]
                  ? 'contains the exact RTP'
                  : 'does NOT contain the exact RTP'
              }
            />
            <Stat
              label="z-score"
              value={sim.z.toFixed(2)}
              note={'two-sided p = ' + sim.pValue.toFixed(2)}
            />
            <Stat
              label="Hit frequency"
              value={pct(sim.hitFrequency, 3)}
              note={'exact ' + pct(exact.hitFrequency, 3)}
            />
          </div>

          <Card>
            <h3 className="font-semibold text-slate-50">
              Running RTP converges on the exact value
            </h3>
            <p className="mt-1 mb-3 text-sm text-slate-400">
              RTP after the first <var>n</var> rounds. The shaded funnel is the
              95% band exact ± 1.96σ/√n; the dashed line is the exact RTP.
            </p>
            <ConvergenceChart
              points={report.convergence}
              exact={EXACT}
              sd={sim.stdDev}
            />
            <details className="mt-3 text-sm">
              <summary className="cursor-pointer text-slate-400">
                Data (table)
              </summary>
              <table className="mt-2 w-full text-left tabular-nums">
                <thead className="text-slate-400">
                  <tr>
                    <th className="py-1 font-medium">Rounds</th>
                    <th className="py-1 text-right font-medium">Running RTP</th>
                    <th className="py-1 text-right font-medium">95% band</th>
                  </tr>
                </thead>
                <tbody>
                  {report.convergence.map((c) => (
                    <tr key={c.rounds} className="border-t border-white/5">
                      <td className="py-1">{int(c.rounds)}</td>
                      <td className="py-1 text-right">{pct(c.rtp, 3)}</td>
                      <td className="py-1 text-right">
                        ±{pct((1.959964 * sim.stdDev) / Math.sqrt(c.rounds), 3)}
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </details>
          </Card>

          <Card>
            <h3 className="font-semibold text-slate-50">
              {sim.replications} replications behave like the theory says
            </h3>
            <p className="mt-1 mb-3 text-sm text-slate-400">
              Each dot is the RTP of one run of {int(sim.roundsPerReplication)}{' '}
              rounds. The dashed curve is the normal distribution the exact RTP
              predicts. If the exact figure were wrong, the dots would sit off
              centre.
            </p>
            <ReplicationPlot means={reps.means} exact={EXACT} se={REP_SE} />
            <ul className="mt-3 space-y-1 text-sm">
              <li>
                <strong>Coverage:</strong> {covered} of {sim.replications} 95%
                confidence intervals contain the exact RTP (expected 95;
                binomial 95% range {pct(reps.coverageCi[0], 0)}–
                {pct(reps.coverageCi[1], 0)}).
              </li>
              <li>
                <strong>Normality:</strong> Kolmogorov–Smirnov test of the{' '}
                {sim.replications} z-scores against N(0, 1): p ={' '}
                {reps.ksPValue.toFixed(2)}.
              </li>
            </ul>
            <details className="mt-3 text-sm">
              <summary className="cursor-pointer text-slate-400">
                All replication means (table)
              </summary>
              <div className="mt-2 grid grid-cols-4 gap-x-4 tabular-nums sm:grid-cols-5">
                {reps.means.map((m, i) => (
                  <span key={i}>
                    <span className="text-slate-500">{i + 1}.</span> {pct(m, 3)}
                  </span>
                ))}
              </div>
            </details>
          </Card>

          <Card className="overflow-x-auto">
            <h3 className="font-semibold text-slate-50">Win distribution</h3>
            <p className="mt-1 mb-3 text-sm text-slate-400">
              How often each size of round win happens and how much of the RTP
              it carries. Median win {sim.percentiles.p50}×, 99th percentile{' '}
              {sim.percentiles.p99}×, 99.99th {sim.percentiles.p9999}×.
            </p>
            <table className="w-full text-left text-sm tabular-nums">
              <thead className="text-slate-400">
                <tr>
                  <th className="py-1 font-medium">Round win (× total bet)</th>
                  <th className="py-1 text-right font-medium">Probability</th>
                  <th className="py-1 text-right font-medium">1 in</th>
                  <th className="py-1 pl-4 font-medium">Share of RTP</th>
                </tr>
              </thead>
              <tbody>
                {report.distribution.map((d) => {
                  const label =
                    d.to === 0
                      ? 'No win'
                      : d.from === 0
                        ? 'Under 1×'
                        : d.from +
                          '× to ' +
                          (d.to === SPEC.maxWinMultiplier
                            ? int(d.to) + '× (cap)'
                            : 'under ' + d.to + '×')
                  return (
                    <tr key={label} className="border-t border-white/5">
                      <td className="py-1.5">{label}</td>
                      <td className="py-1.5 text-right">
                        {d.probability >= 0.001
                          ? pct(d.probability, 3)
                          : (d.probability * 100).toPrecision(2) + '%'}
                      </td>
                      <td className="py-1.5 text-right">
                        {d.probability
                          ? int(Math.round(1 / d.probability))
                          : '–'}
                      </td>
                      <td className="py-1.5 pl-4">
                        <div className="flex items-center gap-2">
                          <div className="h-2 w-28 shrink-0 rounded-full bg-slate-800">
                            <div
                              className="h-2 rounded-full"
                              style={{
                                width: (d.rtp / sim.rtp) * 100 + '%',
                                background: SERIES[0],
                              }}
                            />
                          </div>
                          {pct(d.rtp / sim.rtp, 1)}
                        </div>
                      </td>
                    </tr>
                  )
                })}
              </tbody>
            </table>
          </Card>
        </Section>

        <Section id="reproduce" title="Reproduce it" kicker="Run it yourself">
          <p>Everything on this page is generated from the repository:</p>
          <F>
            {'git clone ' +
              GITHUB +
              '\n' +
              'cd GameGaming/math\n' +
              'uv run pytest                        # exact = brute force = float solver, simulation, TS/Python parity\n' +
              'uv run python -m slot_math.report    # RTP / volatility report\n' +
              'uv run python -m slot_math.benchmark # writes the JSON behind this page'}
          </F>
          <p className="text-sm text-slate-400">
            Benchmark run with Python {report.environment.python}, NumPy{' '}
            {report.environment.numpy}, SciPy {report.environment.scipy} in{' '}
            {Math.round(report.environment.seconds)} s. Spec {report.spec.id} v
            {report.spec.version}.
          </p>
        </Section>

        <footer className="border-t border-white/10 pt-6 text-sm text-slate-500">
          Demo only: no real money, no accounts. Credits live in your browser.
          Original game, art and sound. ·{' '}
          <a href={GITHUB} className="text-slate-300 underline">
            github.com/martinbcd/GameGaming
          </a>
        </footer>
      </div>
    </main>
  )
}
