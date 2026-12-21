import { useId, useMemo, useState } from 'react'
import type { KeyboardEvent, PointerEvent, ReactNode } from 'react'

// dark-mode categorical slots 1-3, validated against the card surface #0f172a
export const SERIES = ['#338ced', '#e76624', '#00a888'] as const
const GRID = '#1e293b'
const AXIS = '#475569'
const INK2 = '#94a3b8'

export const pct = (x: number, digits = 2) => (x * 100).toFixed(digits) + '%'
export const int = (n: number) => n.toLocaleString('en-US')
// two-sided 95% normal quantile
export const Z_95 = 1.959964
// SVG coordinates are rounded so the server render and the browser agree to the digit (no hydration mismatch)
const r1 = (v: number) => Math.round(v * 10) / 10

function Tip({
  x,
  y,
  children,
}: {
  x: number
  y: number
  children: ReactNode
}) {
  return (
    <div
      role="status"
      className="pointer-events-none absolute z-10 -translate-x-1/2 -translate-y-full rounded-md border border-white/10 bg-slate-800 px-2 py-1 text-xs whitespace-nowrap text-slate-100 shadow-lg"
      style={{ left: x + '%', top: y + '%' }}
    >
      {children}
    </div>
  )
}

/** Tall segmented bar: one whole (the RTP) split into its parts. */
export function RtpBar({
  parts,
}: {
  parts: Array<{ label: string; value: number }>
}) {
  const total = parts.reduce((s, p) => s + p.value, 0)
  const [hover, setHover] = useState<number | null>(null)
  if (total <= 0) return null
  return (
    <figure className="relative">
      <div
        className="flex h-7 w-full gap-[2px]"
        role="img"
        aria-label={parts.map((p) => p.label + ' ' + pct(p.value)).join(', ')}
      >
        {parts.map((p, i) => (
          <div
            key={p.label}
            tabIndex={0}
            className="flex items-center overflow-hidden rounded px-2 text-xs font-semibold text-white outline-offset-2 hover:brightness-110 focus:brightness-110"
            style={{
              width: (p.value / total) * 100 + '%',
              background: SERIES[i],
            }}
            onPointerEnter={() => setHover(i)}
            onPointerLeave={() => setHover(null)}
            onFocus={() => setHover(i)}
            onBlur={() => setHover(null)}
          >
            {p.value / total > 0.08 ? pct(p.value) : ''}
          </div>
        ))}
      </div>
      {hover !== null && (
        <Tip
          x={
            ((parts.slice(0, hover).reduce((s, p) => s + p.value, 0) +
              parts[hover].value / 2) /
              total) *
            100
          }
          y={0}
        >
          <strong>{pct(parts[hover].value, 3)}</strong>{' '}
          <span className="text-slate-400">
            {parts[hover].label} · {pct(parts[hover].value / total, 1)} of RTP
          </span>
        </Tip>
      )}
      <figcaption className="mt-2 flex flex-wrap gap-x-4 gap-y-1 text-xs text-slate-400">
        {parts.map((p, i) => (
          <span key={p.label} className="flex items-center gap-1.5">
            <span
              className="inline-block h-2.5 w-2.5 rounded-sm"
              style={{ background: SERIES[i] }}
            />
            {p.label}
          </span>
        ))}
      </figcaption>
    </figure>
  )
}

const W = 640
const H = 280
const M = { top: 16, right: 16, bottom: 36, left: 52 }

/** Running RTP against log10(rounds), with the exact RTP and its 95% band. */
export function ConvergenceChart({
  points,
  exact,
  sd,
}: {
  points: Array<{ rounds: number; rtp: number }>
  exact: number
  sd: number
}) {
  const [active, setActive] = useState<number | null>(null)
  const clipId = useId()
  // static geometry: recomputed when the data changes, not on every hover
  const g = useMemo(() => {
    if (points.length < 2) return null
    const x0 = Math.log10(points[0].rounds)
    const x1 = Math.log10(points[points.length - 1].rounds)
    const rtps = points.map((q) => q.rtp)
    const step = 0.05
    const y0 =
      Math.floor((Math.min(...rtps, exact - 0.02) - 0.005) / step) * step
    const y1 =
      Math.ceil((Math.max(...rtps, exact + 0.02) + 0.005) / step) * step
    const sx = (n: number) =>
      r1(M.left + ((Math.log10(n) - x0) / (x1 - x0)) * (W - M.left - M.right))
    const sy = (v: number) =>
      r1(M.top + ((y1 - v) / (y1 - y0)) * (H - M.top - M.bottom))
    const clampY = (v: number) => sy(Math.min(y1, Math.max(y0, v)))
    const band = (n: number) => (Z_95 * sd) / Math.sqrt(n)
    const ns = Array.from(
      { length: 81 },
      (_, i) => 10 ** (x0 + ((x1 - x0) * i) / 80),
    )
    const bandPath =
      ns
        .map((n, i) => (i ? 'L' : 'M') + sx(n) + ',' + clampY(exact + band(n)))
        .join('') +
      ns
        .slice()
        .reverse()
        .map((n) => 'L' + sx(n) + ',' + clampY(exact - band(n)))
        .join('') +
      'Z'
    const yTicks: Array<number> = []
    for (let v = y0; v <= y1 + 1e-9; v += step) yTicks.push(v)
    const xTicks = []
    for (let e = Math.ceil(x0); e <= x1; e++) xTicks.push(e)
    const pointXs = points.map((q) => sx(q.rounds))
    const line = points.map((q, i) => pointXs[i] + ',' + sy(q.rtp)).join(' ')
    return { sx, sy, clampY, band, bandPath, yTicks, xTicks, pointXs, line }
  }, [points, exact, sd])
  if (!g) return null
  const { sx, sy, clampY, band, bandPath, yTicks, xTicks, pointXs, line } = g

  function onMove(e: PointerEvent<SVGSVGElement>) {
    const box = e.currentTarget.getBoundingClientRect()
    if (box.width === 0) return
    const px = ((e.clientX - box.left) / box.width) * W
    let best = 0
    pointXs.forEach((x, i) => {
      if (Math.abs(x - px) < Math.abs(pointXs[best] - px)) best = i
    })
    setActive(best)
  }
  function onKey(e: KeyboardEvent<SVGSVGElement>) {
    if (e.key !== 'ArrowLeft' && e.key !== 'ArrowRight') return
    e.preventDefault()
    const d = e.key === 'ArrowRight' ? 1 : -1
    setActive((a) =>
      Math.min(
        points.length - 1,
        Math.max(0, (a ?? (d > 0 ? -1 : points.length)) + d),
      ),
    )
  }

  const p = active === null ? null : points[active]
  return (
    <div className="relative">
      <svg
        viewBox={'0 0 ' + W + ' ' + H}
        className="w-full touch-none"
        tabIndex={0}
        role="img"
        aria-label={
          'Running RTP converges from ' +
          pct(points[0].rtp) +
          ' after ' +
          int(points[0].rounds) +
          ' rounds to ' +
          pct(points[points.length - 1].rtp) +
          ' after ' +
          int(points[points.length - 1].rounds) +
          ' rounds; exact RTP ' +
          pct(exact, 3) +
          '. Use the arrow keys to step through the points.'
        }
        onPointerMove={onMove}
        onPointerLeave={() => setActive(null)}
        onKeyDown={onKey}
        onBlur={() => setActive(null)}
      >
        <defs>
          <clipPath id={clipId}>
            <rect
              x={M.left}
              y={M.top}
              width={W - M.left - M.right}
              height={H - M.top - M.bottom}
            />
          </clipPath>
        </defs>
        {yTicks.map((v) => (
          <g key={v}>
            <line
              x1={M.left}
              x2={W - M.right}
              y1={sy(v)}
              y2={sy(v)}
              stroke={GRID}
            />
            <text
              x={M.left - 8}
              y={sy(v)}
              dy="0.32em"
              textAnchor="end"
              fontSize="11"
              fill={INK2}
              className="tabular-nums"
            >
              {Math.round(v * 100) + '%'}
            </text>
          </g>
        ))}
        {xTicks.map((e) => (
          <text
            key={e}
            x={sx(10 ** e)}
            y={H - M.bottom + 18}
            textAnchor="middle"
            fontSize="11"
            fill={INK2}
          >
            {e < 6 ? int(10 ** e) : 10 ** (e - 6) + 'M'}
          </text>
        ))}
        <text
          x={W - M.right}
          y={H - 4}
          textAnchor="end"
          fontSize="11"
          fill={INK2}
        >
          rounds played (log scale)
        </text>
        <line
          x1={M.left}
          x2={W - M.right}
          y1={H - M.bottom}
          y2={H - M.bottom}
          stroke={AXIS}
        />
        <g clipPath={'url(#' + clipId + ')'}>
          <path d={bandPath} fill={SERIES[0]} opacity={0.1} />
          <line
            x1={M.left}
            x2={W - M.right}
            y1={sy(exact)}
            y2={sy(exact)}
            stroke={INK2}
            strokeWidth={1.5}
            strokeDasharray="6 4"
          />
          <polyline
            points={line}
            fill="none"
            stroke={SERIES[0]}
            strokeWidth={2}
            strokeLinejoin="round"
            strokeLinecap="round"
          />
        </g>
        <text
          x={W - M.right - 4}
          y={sy(exact) - 6}
          textAnchor="end"
          fontSize="11"
          fill={INK2}
        >
          exact {pct(exact, 3)}
        </text>
        {p && (
          <>
            <line
              x1={sx(p.rounds)}
              x2={sx(p.rounds)}
              y1={M.top}
              y2={H - M.bottom}
              stroke={AXIS}
            />
            <circle
              cx={sx(p.rounds)}
              cy={clampY(p.rtp)}
              r={5}
              fill={SERIES[0]}
              stroke="#0f172a"
              strokeWidth={2}
            />
          </>
        )}
        {!p && (
          <circle
            cx={sx(points[points.length - 1].rounds)}
            cy={sy(points[points.length - 1].rtp)}
            r={4}
            fill={SERIES[0]}
          />
        )}
      </svg>
      {p && (
        <Tip x={(sx(p.rounds) / W) * 100} y={(clampY(p.rtp) / H) * 100 - 3}>
          <strong>{pct(p.rtp, 3)}</strong>{' '}
          <span className="text-slate-400">
            after {int(p.rounds)} rounds · 95% band ±{pct(band(p.rounds), 2)}
          </span>
        </Tip>
      )}
    </div>
  )
}

/** Wilkinson dot plot of the replication means, with the normal curve the CLT predicts. */
export function ReplicationPlot({
  means,
  exact,
  se,
}: {
  means: Array<number>
  exact: number
  se: number
}) {
  const [active, setActive] = useState<number | null>(null)
  const RW = 640
  const r = 4.5
  const gap = 2 * r + 2
  // static geometry: recomputed when the data changes, not on every hover
  const g = useMemo(() => {
    if (means.length === 0 || se <= 0) return null
    const binW = se / 2
    const lo = exact - 4 * se
    const hi = exact + 4 * se
    const base = 200
    const bins = new Map<number, number>()
    const dots = means.map((m, i) => {
      const b = Math.round((m - exact) / binW)
      const k = bins.get(b) ?? 0
      bins.set(b, k + 1)
      return { i, m, b, k }
    })
    const RH = Math.max(base + 40, 40 + Math.max(...bins.values()) * gap + 30)
    const y0 = RH - 40
    const sx = (v: number) => r1(20 + ((v - lo) / (hi - lo)) * (RW - 40))
    // expected dots per bin = n * binW * pdf
    const curve = Array.from({ length: 121 }, (_, j) => {
      const v = lo + ((hi - lo) * j) / 120
      const z = (v - exact) / se
      const count =
        (means.length * binW * Math.exp((-z * z) / 2)) /
        (se * Math.sqrt(2 * Math.PI))
      return (j ? 'L' : 'M') + sx(v) + ',' + r1(y0 - r - (count - 0.5) * gap)
    }).join('')
    const ticks = [-3, -2, -1, 0, 1, 2, 3].map((k) => exact + k * se)
    return {
      binW,
      dots,
      RH,
      y0,
      sx,
      curve,
      ticks,
      minMean: Math.min(...means),
      maxMean: Math.max(...means),
    }
  }, [means, exact, se])
  if (!g) return null
  const { binW, dots, RH, y0, sx, curve, ticks, minMean, maxMean } = g
  const a = active === null ? null : dots[active]
  return (
    <div className="relative">
      <svg
        viewBox={'0 0 ' + RW + ' ' + RH}
        className="w-full"
        role="img"
        aria-label={
          means.length +
          ' replication means between ' +
          pct(minMean, 2) +
          ' and ' +
          pct(maxMean, 2) +
          ', centred on the exact RTP ' +
          pct(exact, 3)
        }
        onPointerLeave={() => setActive(null)}
      >
        {ticks.map((t, k) => (
          <g key={k}>
            <line x1={sx(t)} x2={sx(t)} y1={16} y2={y0} stroke={GRID} />
            <text
              x={sx(t)}
              y={y0 + 18}
              textAnchor="middle"
              fontSize="11"
              fill={INK2}
              className="tabular-nums"
            >
              {pct(t, 2)}
            </text>
          </g>
        ))}
        <line x1={20} x2={RW - 20} y1={y0} y2={y0} stroke={AXIS} />
        <path
          d={curve}
          fill="none"
          stroke={INK2}
          strokeWidth={1.5}
          strokeDasharray="6 4"
        />
        {dots.map((d) => (
          <g key={d.i} onPointerEnter={() => setActive(d.i)}>
            <circle
              cx={sx(exact + d.b * binW)}
              cy={y0 - r - 1 - d.k * gap}
              r={10}
              fill="transparent"
            />
            <circle
              cx={sx(exact + d.b * binW)}
              cy={y0 - r - 1 - d.k * gap}
              r={active === d.i ? r + 1.5 : r}
              fill={SERIES[0]}
              stroke="#0f172a"
              strokeWidth={2}
            />
          </g>
        ))}
        <text x={RW - 20} y={RH - 4} textAnchor="end" fontSize="11" fill={INK2}>
          RTP of each replication (ticks at exact ± 1, 2, 3 standard errors)
        </text>
      </svg>
      {a && (
        <Tip
          x={(sx(exact + a.b * binW) / RW) * 100}
          y={((y0 - r - 1 - a.k * gap - 8) / RH) * 100}
        >
          <strong>{pct(a.m, 3)}</strong>{' '}
          <span className="text-slate-400">
            replication {a.i + 1} · z = {((a.m - exact) / se).toFixed(2)}
          </span>
        </Tip>
      )}
    </div>
  )
}
