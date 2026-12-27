import './Chart.css'
import { useEffect, useId, useRef, useState } from 'react'
import { chartRows, ticks } from '../lib/writing.ts'
import type { Chart as ChartData } from '../types.ts'

type SeriesChart = Extract<ChartData, { series: unknown }>
type Of<K> = Extract<ChartData, { kind: K }>

const number = new Intl.NumberFormat('en', { maximumFractionDigits: 2 })
const color = (i: number) => `var(--s${(i % 7) + 1})`
const DASHES = ['', '7 4', '2 4', '10 4 2 4', '14 4', '5 2 2 2 2 2', '3 7']

/** One of the charts an IELTS Task 1 can show, in English like the exam. */
export function Chart({ chart }: { chart: ChartData }) {
  return (
    <figure className="le-chart" lang="en">
      <figcaption>{chart.title}{'unit' in chart && chart.unit && <small>{chart.unit}</small>}</figcaption>
      <Body chart={chart} />
      {chart.notes && <p className="le-note">{chart.notes}</p>}
      {'series' in chart && <details lang="vi"><summary>Xem số liệu dạng bảng</summary><Rows rows={chartRows(chart)} label={chart.title} /></details>}
    </figure>
  )
}

function Body({ chart }: { chart: ChartData }) {
  switch (chart.kind) {
    case 'line': return <Lines chart={chart} />
    case 'bar':
    case 'grouped_bar': return <Bars chart={chart} />
    case 'stacked_bar': return <Stacks chart={chart} />
    case 'pie': return <Pies chart={chart} />
    case 'table': return <Rows rows={chart.rows} label={chart.title} />
    case 'process': return <Process chart={chart} />
    case 'map': return <Maps chart={chart} />
    case 'mixed': return <div className="le-panels">{chart.panels.map((p, i) => <Chart key={i} chart={p} />)}</div>
  }
}

function Rows({ rows, label }: { rows: (string | number)[][]; label: string }) {
  const [head = [], ...body] = rows
  const show = (v: string | number) => (typeof v === 'number' ? number.format(v) : v)
  return (
    <div className="tablewrap" tabIndex={0} role="region" aria-label={label} lang="en">
      <table>
        <thead><tr>{head.map((h, i) => <th key={i} scope="col">{h}</th>)}</tr></thead>
        <tbody>{body.map((r, i) => <tr key={i}>{r.map((v, j) => (j === 0 ? <th key={j} scope="row">{show(v)}</th> : <td key={j}>{show(v)}</td>))}</tr>)}</tbody>
      </table>
    </div>
  )
}

/** Fills that differ in pattern as well as colour. */
function usePatterns() {
  const id = useId().replace(/\W/g, '')
  const marks = [null, 'M-2 2l4-4M0 8l8-8M6 10l4-4', 'M4 4h.01', 'M0 4h8', 'M-2 6l4 4M0 0l8 8M6-2l4 4', 'M4 0v8', 'M0 4h8M4 0v8']
  const defs = (
    <svg width="0" height="0" style={{ position: 'absolute' }} aria-hidden="true">
      <defs>
        {marks.map((d, i) => (
          <pattern key={i} id={`${id}${i}`} width="8" height="8" patternUnits="userSpaceOnUse">
            <rect width="8" height="8" fill={color(i)} />
            {d && <path d={d} fill="none" stroke="var(--sheet)" strokeWidth={i === 2 ? 3.5 : 1.75} strokeLinecap={i === 2 ? 'round' : 'butt'} />}
          </pattern>
        ))}
      </defs>
    </svg>
  )
  return [defs, (i: number) => `url(#${id}${i % marks.length})`] as const
}

const Swatch = ({ fill }: { fill: string }) => <svg width="18" height="14" aria-hidden="true"><rect width="18" height="14" rx="2" fill={fill} /></svg>

function Bars({ chart }: { chart: SeriesChart }) {
  const [defs, fill] = usePatterns()
  const max = Math.max(...chart.series.flatMap((s) => s.values))
  const many = chart.series.length > 1
  return (
    <>
      {defs}
      {many && <ul className="le-legend">{chart.series.map((s, i) => <li key={s.name}><Swatch fill={fill(i)} />{s.name}</li>)}</ul>}
      <ul className="le-bars" aria-label={chart.x_axis.label}>
        {chart.x_axis.categories.map((c, i) => (
          <li key={c}>
            <span>{c}</span>
            {chart.series.map((s, j) => (
              <div className="le-barrow" key={s.name}>
                <svg height={many ? 12 : 16} aria-hidden="true"><rect width={`${((s.values[i] ?? 0) / max) * 100}%`} height="100%" rx="2" fill={fill(j)} /></svg>
                <b>{many && <span className="visually-hidden">{s.name}: </span>}{number.format(s.values[i] ?? 0)}</b>
              </div>
            ))}
          </li>
        ))}
      </ul>
    </>
  )
}

function Stacks({ chart }: { chart: SeriesChart }) {
  const [defs, fill] = usePatterns()
  const totals = chart.x_axis.categories.map((_, i) => chart.series.reduce((sum, s) => sum + (s.values[i] ?? 0), 0))
  const max = Math.max(...totals)
  return (
    <>
      {defs}
      <ul className="le-legend">{chart.series.map((s, i) => <li key={s.name}><Swatch fill={fill(i)} />{s.name}</li>)}</ul>
      <ul className="le-bars" aria-label={chart.x_axis.label}>
        {chart.x_axis.categories.map((c, i) => (
          <li key={c}>
            <span>{c}</span>
            <div className="le-stack" style={{ width: `${(totals[i]! / max) * 100}%` }}>
              {chart.series.map((s, j) => {
                const v = s.values[i] ?? 0
                return (
                  <span key={s.name} style={{ flex: `${v} 1 0` }}>
                    <svg width="100%" aria-hidden="true"><rect width="100%" height="100%" rx="2" fill={fill(j)} /></svg>
                    {/* A label wider than its segment would run into the next one; the table has every value. */}
                    <b className={v / max < 0.09 ? 'visually-hidden' : ''}><span className="visually-hidden">{s.name}: </span>{number.format(v)}</b>
                  </span>
                )
              })}
            </div>
          </li>
        ))}
      </ul>
    </>
  )
}

function Pies({ chart }: { chart: SeriesChart }) {
  const [defs, fill] = usePatterns()
  const at = (turn: number, r: number) => [50 + r * Math.sin(turn * 2 * Math.PI), 50 - r * Math.cos(turn * 2 * Math.PI)] as const
  const { categories } = chart.x_axis
  return (
    <>
      {defs}
      <div className="le-pies">
        {chart.series.map((s) => {
          const total = s.values.reduce((a, b) => a + b, 0)
          let start = 0
          return (
            <div key={s.name}>
              {chart.series.length > 1 && <h4>{s.name}</h4>}
              <svg viewBox="0 0 100 100" role="img" aria-label={`${s.name}: ${categories.map((c, i) => `${c} ${s.values[i]}`).join(', ')}`}>
                {s.values.map((v, i) => {
                  const from = start
                  start += v / total
                  const [x1, y1] = at(from, 48)
                  const [x2, y2] = at(start, 48)
                  const [tx, ty] = at((from + start) / 2, 32)
                  return (
                    <g key={i}>
                      {v === total ? <circle cx="50" cy="50" r="48" fill={fill(i)} /> : <path d={`M50 50L${x1} ${y1}A48 48 0 ${v / total > 0.5 ? 1 : 0} 1 ${x2} ${y2}Z`} fill={fill(i)} />}
                      {v / total >= 0.07 && <><rect className="le-chip" x={tx - 7} y={ty - 6} width="14" height="12" rx="2" /><text x={tx} y={ty}>{number.format(v)}</text></>}
                    </g>
                  )
                })}
              </svg>
            </div>
          )
        })}
      </div>
      <ul className="le-pielegend le-legend">{categories.map((c, i) => <li key={c}><Swatch fill={fill(i)} />{c}<b>{chart.series.map((s) => number.format(s.values[i] ?? 0)).join(' / ')}</b></li>)}</ul>
    </>
  )
}

function Marker({ i, x, y }: { i: number; x: number; y: number }) {
  const props = { className: 'le-dot', fill: color(i) }
  if (i % 4 === 1) return <rect {...props} x={x - 5} y={y - 5} width="10" height="10" />
  if (i % 4 === 2) return <path {...props} d={`M${x} ${y - 6.5}l6.5 11.500h-13z`} />
  if (i % 4 === 3) return <path {...props} d={`M${x} ${y - 7}l7 7-7 7-7-7z`} />
  return <circle {...props} cx={x} cy={y} r="5" />
}

function Lines({ chart }: { chart: SeriesChart }) {
  const box = useRef<HTMLDivElement>(null)
  // Drawn at real pixels, because a scaled drawing would shrink its labels on a phone.
  const [width, setWidth] = useState(320)
  useEffect(() => {
    const observer = new ResizeObserver(([e]) => setWidth(e!.contentRect.width))
    observer.observe(box.current!)
    return () => observer.disconnect()
  }, [])
  const { categories } = chart.x_axis
  const values = chart.series.flatMap((s) => s.values)
  const steps = ticks(chart.y_axis?.min ?? Math.min(0, ...values), Math.max(chart.y_axis?.max ?? 0, ...values))
  const [low, high] = [steps[0]!, steps.at(-1)!]
  const left = 8 + Math.max(...steps.map((s) => number.format(s).length)) * 7
  const height = Math.min(320, Math.max(220, width * 0.6))
  const x = (i: number) => left + 12 + (categories.length > 1 ? (i / (categories.length - 1)) * (width - left - 32) : 0)
  const y = (v: number) => 10 + (1 - (v - low) / (high - low || 1)) * (height - 40)
  const every = Math.ceil((Math.max(...categories.map((c) => c.length)) * 7 + 12) / Math.max(1, (width - left - 32) / Math.max(1, categories.length - 1)))
  return (
    <>
      <ul className="le-legend">
        {chart.series.map((s, i) => (
          <li key={s.name}><svg width="36" height="14" aria-hidden="true"><line x1="0" x2="36" y1="7" y2="7" stroke={color(i)} strokeWidth="2" strokeDasharray={DASHES[i]} /><Marker i={i} x={18} y={7} /></svg>{s.name}</li>
        ))}
      </ul>
      <div ref={box}>
        <svg width={width} height={height} role="img" aria-label={`Line graph: ${chart.series.map((s) => `${s.name} from ${s.values[0]} to ${s.values.at(-1)}`).join('; ')}. All values are in the table below.`}>
          {steps.map((s) => <g key={s}><line className={s === low ? 'le-base' : 'le-grid'} x1={left} x2={width} y1={y(s)} y2={y(s)} /><text className="le-axis" x={left - 6} y={y(s) + 4} textAnchor="end">{number.format(s)}</text></g>)}
          {categories.map((c, i) => i % every === 0 && <text key={c} className="le-axis" x={x(i)} y={height - 10} textAnchor="middle">{c}</text>)}
          {chart.series.map((s, i) => <polyline key={s.name} points={s.values.map((v, j) => `${x(j)},${y(v)}`).join(' ')} fill="none" stroke={color(i)} strokeWidth="2" strokeLinejoin="round" strokeDasharray={DASHES[i]} />)}
          {chart.series.map((s, i) => s.values.map((v, j) => <g key={`${s.name}${j}`}><title>{`${s.name}, ${categories[j]}: ${number.format(v)}`}</title><circle cx={x(j)} cy={y(v)} r="12" fill="transparent" /><Marker i={i} x={x(j)} y={y(v)} /></g>))}
        </svg>
      </div>
    </>
  )
}

function Process({ chart }: { chart: Of<'process'> }) {
  const place = new Map(chart.steps.map((s, i) => [s.id, i + 1]))
  return (
    <ol className="le-steps">
      {chart.steps.map((s, i) => {
        const next = s.next.map((id) => place.get(id)).filter((n) => n !== undefined)
        const straight = next.length === 1 && next[0] === i + 2
        return (
          <li key={s.id} className={next.includes(i + 2) ? '' : 'le-end'}>
            <b>{i + 1}</b><span>{s.label}</span>
            {!straight && <small>{next.length ? `Then ${next.length > 1 ? 'steps' : 'step'} ${next.join(' and ')}` : 'End of this line'}</small>}
          </li>
        )
      })}
    </ol>
  )
}

const SHAPES: Record<string, string> = { road: 'road', river: 'river', tree: 'trees or green space' }

function Maps({ chart }: { chart: Of<'map'> }) {
  return (
    <div className="le-maps">
      {chart.snapshots.map((s) => (
        <div key={s.label}>
          <h4>{s.label}</h4>
          <svg viewBox="0 0 100 100" role="img" aria-label={`Map of ${s.label}. The numbers are explained below.`}>
            {s.features.map((f, i) => (
              f.shape === 'circle' ? <ellipse key={i} className="circle" cx={f.x + f.w / 2} cy={f.y + f.h / 2} rx={f.w / 2} ry={f.h / 2} />
                : (
                  <g key={i}>
                    <rect className={f.shape in SHAPES ? f.shape : 'rect'} x={f.x} y={f.y} width={f.w} height={f.h} rx={f.shape === 'tree' ? 3 : 0} />
                    {f.shape === 'road' && (f.w >= f.h
                      ? <line className="le-center" x1={f.x} x2={f.x + f.w} y1={f.y + f.h / 2} y2={f.y + f.h / 2} />
                      : <line className="le-center" y1={f.y} y2={f.y + f.h} x1={f.x + f.w / 2} x2={f.x + f.w / 2} />)}
                  </g>
                )
            ))}
            {/* Numbers last, so that no later shape covers them. */}
            {s.features.map((f, i) => <g key={i}><circle className="le-chip" cx={f.x + f.w / 2} cy={f.y + f.h / 2} r="3.4" /><text x={f.x + f.w / 2} y={f.y + f.h / 2}>{i + 1}</text></g>)}
          </svg>
          <ol>{s.features.map((f, i) => <li key={i}><b>{i + 1}</b>{f.label}{SHAPES[f.shape] && <small> ({SHAPES[f.shape]})</small>}</li>)}</ol>
        </div>
      ))}
    </div>
  )
}
