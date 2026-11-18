import { useId } from 'react'

export interface ChartPoint {
  label: string
  value: number
}

export interface DonutSlice {
  label: string
  value: number
  color: string
}

function catmullRomPath(pts: { x: number; y: number }[]): string {
  if (pts.length === 0) return ''
  if (pts.length === 1) return `M ${pts[0].x} ${pts[0].y}`
  let d = `M ${pts[0].x} ${pts[0].y}`
  for (let i = 0; i < pts.length - 1; i++) {
    const p0 = pts[i - 1] ?? pts[i]
    const p1 = pts[i]
    const p2 = pts[i + 1]
    const p3 = pts[i + 2] ?? p2
    const c1x = p1.x + (p2.x - p0.x) / 6
    const c1y = p1.y + (p2.y - p0.y) / 6
    const c2x = p2.x - (p3.x - p1.x) / 6
    const c2y = p2.y - (p3.y - p1.y) / 6
    d += ` C ${c1x} ${c1y}, ${c2x} ${c2y}, ${p2.x} ${p2.y}`
  }
  return d
}

const compactINR = (v: number): string => {
  if (v >= 100000) return `₹${(v / 100000).toFixed(1)}L`
  if (v >= 1000) return `₹${(v / 1000).toFixed(v >= 10000 ? 0 : 1)}k`
  return `₹${v}`
}

/** Smooth area line chart (SVG, no deps) with grid + accessible data table. */
export function AreaChart({
  data,
  ariaLabel,
  height = 220,
}: {
  data: ChartPoint[]
  ariaLabel: string
  height?: number
}) {
  const tableId = useId()
  const W = 640
  const H = height
  const padL = 52
  const padR = 16
  const padT = 14
  const padB = 30
  const innerW = W - padL - padR
  const innerH = H - padT - padB

  const max = Math.max(...data.map((d) => d.value), 1)
  const niceMax = Math.ceil(max / 1000) * 1000 || max
  const x = (i: number) => padL + (data.length === 1 ? innerW / 2 : (i / (data.length - 1)) * innerW)
  const y = (v: number) => padT + innerH - (v / niceMax) * innerH

  const pts = data.map((d, i) => ({ x: x(i), y: y(d.value) }))
  const line = catmullRomPath(pts)
  const area =
    pts.length > 0
      ? `${line} L ${pts[pts.length - 1].x} ${padT + innerH} L ${pts[0].x} ${padT + innerH} Z`
      : ''

  const gridVals = [0, 0.25, 0.5, 0.75, 1].map((f) => Math.round(niceMax * f))
  const total = data.reduce((s, d) => s + d.value, 0)

  if (data.length === 0) {
    return (
      <p className="flex h-40 items-center justify-center text-sm text-muted-ink">
        No data in this period.
      </p>
    )
  }

  return (
    <div>
      <svg
        viewBox={`0 0 ${W} ${H}`}
        className="h-auto w-full"
        role="img"
        aria-label={ariaLabel}
        aria-describedby={tableId}
      >
        <defs>
          <linearGradient id={`${tableId}-fill`} x1="0" y1="0" x2="0" y2="1">
            <stop offset="0%" stopColor="#16352B" stopOpacity="0.18" />
            <stop offset="100%" stopColor="#16352B" stopOpacity="0.02" />
          </linearGradient>
        </defs>

        {gridVals.map((v) => (
          <g key={v}>
            <line
              x1={padL}
              x2={W - padR}
              y1={y(v)}
              y2={y(v)}
              stroke="#E7E2D8"
              strokeWidth="1"
            />
            <text x={padL - 8} y={y(v) + 4} textAnchor="end" fontSize="11" fill="#475569">
              {compactINR(v)}
            </text>
          </g>
        ))}

        <path d={area} fill={`url(#${tableId}-fill)`} />
        <path d={line} fill="none" stroke="#16352B" strokeWidth="2.5" strokeLinecap="round" />

        {pts.map((p, i) => (
          <g key={i}>
            <circle cx={p.x} cy={p.y} r="4" fill="#A16207" stroke="#fff" strokeWidth="1.5">
              <title>{`${data[i].label}: ₹${data[i].value.toLocaleString('en-IN')}`}</title>
            </circle>
            <text
              x={p.x}
              y={H - 8}
              textAnchor="middle"
              fontSize="11"
              fill="#475569"
            >
              {data[i].label}
            </text>
          </g>
        ))}
      </svg>

      <table id={tableId} className="sr-only">
        <caption>{ariaLabel}</caption>
        <thead>
          <tr>
            <th scope="col">Period</th>
            <th scope="col">Value</th>
          </tr>
        </thead>
        <tbody>
          {data.map((d) => (
            <tr key={d.label}>
              <td>{d.label}</td>
              <td>₹{d.value.toLocaleString('en-IN')}</td>
            </tr>
          ))}
          <tr>
            <td>Total</td>
            <td>₹{total.toLocaleString('en-IN')}</td>
          </tr>
        </tbody>
      </table>
    </div>
  )
}

/** Donut chart with direct legend labels (values + share always visible). */
export function DonutChart({
  data,
  ariaLabel,
  centerLabel,
  centerValue,
}: {
  data: DonutSlice[]
  ariaLabel: string
  centerLabel?: string
  centerValue?: string
}) {
  const tableId = useId()
  const total = data.reduce((s, d) => s + d.value, 0)
  const R = 70
  const C = 2 * Math.PI * R

  if (total === 0 || data.length === 0) {
    return (
      <p className="flex h-40 items-center justify-center text-sm text-muted-ink">
        No data in this period.
      </p>
    )
  }

  const lens = data.map((d) => (d.value / total) * C)
  const offsets = lens.reduce<number[]>((acc, _, i) => {
    acc.push(i === 0 ? 0 : (acc[i - 1] ?? 0) + (lens[i - 1] ?? 0))
    return acc
  }, [])
  const segments = data.map((d, i) => ({
    ...d,
    len: lens[i] ?? 0,
    offset: offsets[i] ?? 0,
  }))

  return (
    <div className="flex flex-col items-center gap-4 sm:flex-row sm:items-center">
      <svg
        viewBox="0 0 180 180"
        className="h-40 w-40 shrink-0"
        role="img"
        aria-label={ariaLabel}
        aria-describedby={tableId}
      >
        <circle cx="90" cy="90" r={R} fill="none" stroke="#EDE9E0" strokeWidth="26" />
        {segments.map((s) => (
          <circle
            key={s.label}
            cx="90"
            cy="90"
            r={R}
            fill="none"
            stroke={s.color}
            strokeWidth="26"
            strokeDasharray={`${s.len} ${C - s.len}`}
            strokeDashoffset={-s.offset}
            transform="rotate(-90 90 90)"
          >
            <title>{`${s.label}: ${s.value} (${Math.round((s.value / total) * 100)}%)`}</title>
          </circle>
        ))}
        {centerValue && (
          <text
            x="90"
            y="86"
            textAnchor="middle"
            fontSize="22"
            fontWeight="600"
            fill="#0C0A09"
          >
            {centerValue}
          </text>
        )}
        {centerLabel && (
          <text x="90" y="106" textAnchor="middle" fontSize="11" fill="#475569">
            {centerLabel}
          </text>
        )}
      </svg>

      <ul className="w-full space-y-2" >
        {data.map((d) => (
          <li key={d.label} className="flex items-center justify-between gap-3 text-sm">
            <span className="flex min-w-0 items-center gap-2">
              <span
                className="h-2.5 w-2.5 shrink-0 rounded-full"
                style={{ backgroundColor: d.color }}
                aria-hidden="true"
              />
              <span className="truncate text-ink">{d.label}</span>
            </span>
            <span className="whitespace-nowrap text-muted-ink">
              {d.value} · {Math.round((d.value / total) * 100)}%
            </span>
          </li>
        ))}
      </ul>

      <table id={tableId} className="sr-only">
        <caption>{ariaLabel}</caption>
        <thead>
          <tr>
            <th scope="col">Item</th>
            <th scope="col">Units</th>
            <th scope="col">Share</th>
          </tr>
        </thead>
        <tbody>
          {data.map((d) => (
            <tr key={d.label}>
              <td>{d.label}</td>
              <td>{d.value}</td>
              <td>{Math.round((d.value / total) * 100)}%</td>
            </tr>
          ))}
        </tbody>
      </table>
    </div>
  )
}

export const CHART_COLORS = ['#5C4033', '#16352B', '#A16207', '#86A897', '#C4B7A6', '#7C5E48']
