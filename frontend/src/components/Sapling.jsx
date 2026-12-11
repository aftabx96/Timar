/*
  The sapling on profile setup. stage 0, 1, 2: taller, with one more pair of leaves each time,
  and prop roots at the last stage. The growing itself is in index.css (.sapling).
*/
const LEAF = 'M0 0C10-13 30-13 40 0C30 11 10 11 0 0'
const TIP = 'M0 0C7-9 20-9 27 0C20 8 7 8 0 0'
const PAIRS = [
  [60, 84, -35, LEAF],
  [61, 54, -42, LEAF],
  [60, 24, -62, TIP],
]
const ROOTS = ['M60 108C46 110 40 124 34 142', 'M60 108C74 110 80 124 86 142', 'M60 116C56 124 54 132 53 142']

export default function Sapling({ stage, className = '' }) {
  return (
    <svg viewBox="0 0 120 150" className={`sapling ${className}`} aria-hidden="true">
      <path className="sapling__stem" pathLength="1" d="M60 122C58 96 63 70 60 22" style={{ strokeDashoffset: [0.6, 0.34, 0][stage] }} />
      {ROOTS.map((d) => (
        <path key={d} className={`sapling__root ${stage >= 2 ? 'is-grown' : ''}`} pathLength="1" d={d} />
      ))}
      {PAIRS.map(([x, y, turn, d], i) =>
        [turn, 180 - turn].map((a) => (
          <g key={a} transform={`translate(${x} ${y}) rotate(${a})`}>
            <path className={`sapling__leaf ${stage >= i ? 'is-grown' : ''}`} d={d} />
          </g>
        )),
      )}
      <rect y="122" width="120" height="28" rx="2" fill="var(--color-silt)" opacity=".32" />
    </svg>
  )
}
