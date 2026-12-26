import { Activity } from 'lucide-react'
import {
  CartesianGrid,
  Legend,
  Line,
  LineChart,
  ResponsiveContainer,
  Tooltip,
  XAxis,
  YAxis,
} from 'recharts'

function CustomTooltip({ active, payload, label, xAxisUnit, targetColor = '#F97316' }) {
  if (!active || !payload || payload.length === 0) return null
  const point = payload[0]?.payload
  const hasRef = point?.ref_ms != null

  return (
    <div className="rounded-lg border border-[var(--border-hairline)] bg-[var(--bg-panel)] px-3 py-2 shadow-md text-xs space-y-1">
      <div className="font-mono font-semibold text-[var(--text-primary)]">
        {xAxisUnit === 'test' ? `Test #${label}` : `Input size: ${label} chars`}
      </div>
      {point?.label && (
        <div className="text-[11px] font-mono text-[var(--text-muted)]">{point.label}</div>
      )}
      <div className="pt-1 border-t border-[var(--border-hairline)] space-y-0.5 font-mono tabular-nums">
        <div className="flex items-center justify-between gap-4">
          <span className="inline-flex items-center gap-1.5 text-[var(--text-muted)]">
            <span className="w-2 h-2 rounded-full" style={{ backgroundColor: targetColor }} />
            Your Code
          </span>
          <span className="font-medium text-[var(--text-primary)]">
            {Number(point?.target_ms ?? 0).toFixed(2)} ms
          </span>
        </div>
        {hasRef && (
          <div className="flex items-center justify-between gap-4">
            <span className="inline-flex items-center gap-1.5 text-[var(--text-muted)]">
              <span className="w-2 h-2 rounded-full bg-[#10b981]" />
              Correct Code
            </span>
            <span className="font-medium text-[var(--text-primary)]">
              {Number(point?.ref_ms ?? 0).toFixed(2)} ms
            </span>
          </div>
        )}
      </div>
    </div>
  )
}

export default function RuntimeChart({ points = [], theme = 'dark', fallbackMode = false }) {
  const isDark = theme === 'dark'
  const gridColor = isDark ? '#27272a' : '#e4e4e7'
  const axisColor = isDark ? '#a1a1aa' : '#52525b'
  const targetColor = isDark ? '#F97316' : '#EA580C'
  const hasRefSeries = Array.isArray(points) && points.some((p) => p?.ref_ms != null)

  if (!Array.isArray(points) || points.length < 2) {
    return (
      <div className="h-[240px] flex flex-col items-center justify-center text-center px-4 text-xs text-[var(--text-muted)]">
        <Activity className="w-5 h-5 mb-2 opacity-60" />
        <p className="font-medium text-[var(--text-primary)]">Not enough timing samples yet</p>
        <p className="mt-1 max-w-sm">
          At least 2 executed test cases are required to plot runtime growth (e.g., if a bug fails on Test #1, fix it or add custom inputs to compare scaling).
        </p>
      </div>
    )
  }

  return (
    <div className="space-y-2.5">
      <div className="flex flex-wrap items-center justify-between gap-2 text-xs">
        <span className="font-medium text-[var(--text-primary)]">
          {fallbackMode ? 'Runtime per Test Case' : 'Runtime Growth vs Input Size'}
        </span>
        <span className="text-[11px] font-mono tabular-nums text-[var(--text-muted)]">
          {points.length} sampled test point{points.length === 1 ? '' : 's'}
          {fallbackMode ? ' · restart server for input-size scaling' : ''}
        </span>
      </div>

      <div className="rounded-xl bg-[var(--bg-canvas)] p-3">
        <div className="h-[280px] w-full min-w-0">
          <ResponsiveContainer width="100%" height={280}>
            <LineChart data={points} margin={{ top: 10, right: 20, left: 0, bottom: 18 }}>
              <CartesianGrid strokeDasharray="3 3" stroke={gridColor} vertical={false} />
              <XAxis
                dataKey="input_size"
                tick={{ fill: axisColor, fontSize: 11 }}
                axisLine={{ stroke: gridColor }}
                tickLine={false}
                interval="preserveStartEnd"
                label={{
                  value: fallbackMode ? 'Test #' : 'Input size (chars)',
                  position: 'insideBottomRight',
                  offset: -10,
                  fill: axisColor,
                  fontSize: 10,
                }}
              />
              <YAxis
                tick={{ fill: axisColor, fontSize: 11 }}
                axisLine={false}
                tickLine={false}
                width={48}
                unit="ms"
              />
              <Tooltip content={<CustomTooltip xAxisUnit={fallbackMode ? 'test' : 'chars'} targetColor={targetColor} />} />
              <Legend
                wrapperStyle={{ fontSize: '11px', color: axisColor, paddingTop: '6px' }}
                formatter={(value) => <span style={{ color: axisColor }}>{value}</span>}
              />
              <Line
                type="monotone"
                dataKey="target_ms"
                name="Your Code"
                stroke={targetColor}
                strokeWidth={2}
                dot={{ r: 3, fill: targetColor }}
                activeDot={{ r: 5 }}
                isAnimationActive={false}
              />
              {hasRefSeries && (
                <Line
                  type="monotone"
                  dataKey="ref_ms"
                  name="Correct Code"
                  stroke="#10b981"
                  strokeWidth={2}
                  dot={{ r: 3, fill: '#10b981' }}
                  activeDot={{ r: 5 }}
                  isAnimationActive={false}
                />
              )}
            </LineChart>
          </ResponsiveContainer>
        </div>
      </div>
    </div>
  )
}
