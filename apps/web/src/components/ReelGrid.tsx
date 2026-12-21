import type { LineWin } from '@gaming/slot-engine'

const CARD: Record<string, string> = {
  '10': '#2563eb',
  'J': '#16a34a',
  'Q': '#db2777',
  'K': '#ea580c',
}

function SymbolIcon({ id }: { id: string }) {
  let art
  if (id in CARD) {
    art = (
      <>
        <rect x="10" y="10" width="80" height="80" rx="14" fill={CARD[id]} />
        <text
          x="50"
          y="66"
          textAnchor="middle"
          fontSize="44"
          fontWeight="700"
          fill="white"
        >
          {id}
        </text>
      </>
    )
  } else if (id === 'GEM') {
    art = (
      <polygon
        points="50,8 88,38 50,92 12,38"
        fill="#22d3ee"
        stroke="#0e7490"
        strokeWidth="4"
      />
    )
  } else if (id === 'BELL') {
    art = (
      <>
        <path
          d="M50 12 C30 12 26 34 26 52 L16 74 H84 L74 52 C74 34 70 12 50 12 Z"
          fill="#facc15"
        />
        <circle cx="50" cy="82" r="8" fill="#a16207" />
      </>
    )
  } else if (id === 'SEVEN') {
    art = (
      <text
        x="50"
        y="80"
        textAnchor="middle"
        fontSize="80"
        fontWeight="900"
        fill="#dc2626"
        stroke="#7f1d1d"
      >
        7
      </text>
    )
  } else if (id === 'WILD') {
    art = (
      <>
        <polygon
          points="50,6 62,36 94,38 69,58 78,90 50,72 22,90 31,58 6,38 38,36"
          fill="#a855f7"
          stroke="#581c87"
          strokeWidth="3"
        />
        <text
          x="50"
          y="58"
          textAnchor="middle"
          fontSize="18"
          fontWeight="800"
          fill="white"
        >
          WILD
        </text>
      </>
    )
  } else {
    art = (
      <>
        <circle
          cx="50"
          cy="50"
          r="40"
          fill="#f59e0b"
          stroke="#92400e"
          strokeWidth="5"
        />
        <polygon
          points="50,22 57,42 78,42 61,55 67,76 50,63 33,76 39,55 22,42 43,42"
          fill="white"
        />
      </>
    )
  }
  return (
    <svg
      viewBox="0 0 100 100"
      role="img"
      aria-label={id}
      className="h-full w-full"
    >
      {art}
    </svg>
  )
}

interface ReelGridProps {
  /** grid[reel][row] */
  grid: Array<Array<string>>
  /** reels at index >= stoppedReels are still spinning */
  stoppedReels: number
  lineWins: Array<LineWin>
  paylines: Array<Array<number>>
}

export function ReelGrid({
  grid,
  stoppedReels,
  lineWins,
  paylines,
}: ReelGridProps) {
  const showLines = stoppedReels >= grid.length && lineWins.length > 0
  return (
    <div className="relative grid aspect-[5/3] w-full grid-cols-5 overflow-hidden rounded-xl border-4 border-amber-500 bg-slate-900">
      {grid.map((column, reel) => (
        <div key={reel} className="overflow-hidden border-x border-slate-700">
          <div className={reel >= stoppedReels ? 'reel-spinning' : ''}>
            {column.map((symbol, row) => (
              <div key={row} className="aspect-square p-[8%]">
                <SymbolIcon id={symbol} />
              </div>
            ))}
          </div>
        </div>
      ))}
      {showLines && (
        <svg
          className="pointer-events-none absolute inset-0 h-full w-full"
          viewBox="0 0 500 300"
          preserveAspectRatio="none"
          aria-hidden="true"
        >
          {lineWins.map((w) => (
            <polyline
              key={w.lineIndex}
              points={paylines[w.lineIndex]
                .map((row, r) => r * 100 + 50 + ',' + (row * 100 + 50))
                .join(' ')}
              fill="none"
              stroke={'hsl(' + w.lineIndex * 18 + ' 90% 60%)'}
              strokeWidth="6"
              strokeLinecap="round"
              strokeLinejoin="round"
              opacity="0.85"
            />
          ))}
        </svg>
      )}
    </div>
  )
}
