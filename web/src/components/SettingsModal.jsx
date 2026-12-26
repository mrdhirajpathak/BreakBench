import { RotateCcw, X } from 'lucide-react'

const STRATEGIES = ['auto', 'array', 'two_arrays', 'integers', 'string', 'pairs', 'matrix', 'graph', 'tree']

export default function SettingsModal({
  open,
  onClose,
  strategy,
  onStrategyChange,
  numTests,
  onNumTestsChange,
  timeoutMs,
  onTimeoutMsChange,
  memoryLimitMb,
  onMemoryLimitMbChange,
  seed,
  onSeedChange,
  shrink,
  onShrinkChange,
  onResetTests,
}) {
  if (!open) return null

  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-black/50 backdrop-blur-[2px]"
      onMouseDown={(e) => {
        if (e.target === e.currentTarget) onClose()
      }}
    >
      <div
        role="dialog"
        aria-modal="true"
        aria-labelledby="test-settings-title"
        className="w-full max-w-md rounded-2xl border border-zinc-200 dark:border-zinc-800 bg-[var(--bg-panel)] shadow-xl overflow-hidden max-h-[90vh] flex flex-col"
      >
        {/* Header */}
        <div className="px-5 py-3.5 border-b border-[var(--border-hairline)] flex items-center justify-between">
          <div>
            <h2 id="test-settings-title" className="text-sm font-semibold text-[var(--text-primary)]">
              Test Settings
            </h2>
            <p className="text-xs text-[var(--text-muted)]">
              Configure input generation and execution limits.
            </p>
          </div>
          <button
            type="button"
            onClick={onClose}
            aria-label="Close test settings"
            className="w-8 h-8 rounded-lg inline-flex items-center justify-center text-[var(--text-muted)] hover:text-[var(--text-primary)] hover:bg-[var(--bg-subtle)] transition"
          >
            <X className="w-4 h-4" />
          </button>
        </div>

        {/* Body */}
        <div className="p-5 space-y-4 overflow-y-auto text-xs">
          {/* Input Type */}
          <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2">
            <div>
              <label htmlFor="cfg-strategy" className="font-medium text-[var(--text-primary)]">
                Input Type
              </label>
              <p className="text-[11px] text-[var(--text-muted)]">
                Shape of generated test cases (auto-detected by default).
              </p>
            </div>
            <select
              id="cfg-strategy"
              value={strategy}
              onChange={(e) => onStrategyChange(e.target.value)}
              className="w-full sm:w-36 h-8 px-2.5 rounded-lg border border-[var(--border-hairline)] bg-[var(--bg-canvas)] text-xs font-mono text-[var(--text-primary)] focus:outline-none focus:border-orange-500"
            >
              {STRATEGIES.map((s) => (
                <option key={s} value={s}>
                  {s}
                </option>
              ))}
            </select>
          </div>

          {/* Tests */}
          <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2">
            <div>
              <label htmlFor="cfg-tests" className="font-medium text-[var(--text-primary)]">
                Tests
              </label>
              <p className="text-[11px] text-[var(--text-muted)]">
                Number of edge-case and randomized inputs to run.
              </p>
            </div>
            <input
              id="cfg-tests"
              type="number"
              min={1}
              max={2000}
              value={numTests}
              onChange={(e) => onNumTestsChange(e.target.value)}
              className="w-full sm:w-36 h-8 px-2.5 rounded-lg border border-[var(--border-hairline)] bg-[var(--bg-canvas)] text-xs font-mono tabular-nums text-[var(--text-primary)] focus:outline-none focus:border-orange-500"
            />
          </div>

          {/* Timeout */}
          <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2">
            <div>
              <label htmlFor="cfg-timeout" className="font-medium text-[var(--text-primary)]">
                Timeout (ms)
              </label>
              <p className="text-[11px] text-[var(--text-muted)]">
                Maximum execution time allowed per test case.
              </p>
            </div>
            <input
              id="cfg-timeout"
              type="number"
              min={50}
              max={30000}
              step={50}
              value={timeoutMs}
              onChange={(e) => onTimeoutMsChange(e.target.value)}
              className="w-full sm:w-36 h-8 px-2.5 rounded-lg border border-[var(--border-hairline)] bg-[var(--bg-canvas)] text-xs font-mono tabular-nums text-[var(--text-primary)] focus:outline-none focus:border-orange-500"
            />
          </div>

          {/* Memory Limit */}
          <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2">
            <div>
              <label htmlFor="cfg-memory" className="font-medium text-[var(--text-primary)]">
                Memory Limit (MB)
              </label>
              <p className="text-[11px] text-[var(--text-muted)]">
                Maximum RAM allowed per execution before stopping.
              </p>
            </div>
            <input
              id="cfg-memory"
              type="number"
              min={16}
              max={4096}
              step={16}
              value={memoryLimitMb}
              onChange={(e) => onMemoryLimitMbChange(e.target.value)}
              className="w-full sm:w-36 h-8 px-2.5 rounded-lg border border-[var(--border-hairline)] bg-[var(--bg-canvas)] text-xs font-mono tabular-nums text-[var(--text-primary)] focus:outline-none focus:border-orange-500"
            />
          </div>

          {/* Seed */}
          <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2">
            <div>
              <label htmlFor="cfg-seed" className="font-medium text-[var(--text-primary)]">
                Seed
              </label>
              <p className="text-[11px] text-[var(--text-muted)]">
                Reuses the exact same test sequence for reproducible runs.
              </p>
            </div>
            <input
              id="cfg-seed"
              type="number"
              value={seed}
              onChange={(e) => onSeedChange(e.target.value)}
              className="w-full sm:w-36 h-8 px-2.5 rounded-lg border border-[var(--border-hairline)] bg-[var(--bg-canvas)] text-xs font-mono tabular-nums text-[var(--text-primary)] focus:outline-none focus:border-orange-500"
            />
          </div>

          {/* Auto-shrink */}
          <div className="flex items-center justify-between gap-3 pt-2 border-t border-[var(--border-hairline)]">
            <div>
              <label htmlFor="cfg-shrink" className="font-medium text-[var(--text-primary)] cursor-pointer">
                Auto-shrink
              </label>
              <p className="text-[11px] text-[var(--text-muted)]">
                Automatically narrows failing inputs down to a minimal case.
              </p>
            </div>
            <input
              id="cfg-shrink"
              type="checkbox"
              checked={shrink}
              onChange={(e) => onShrinkChange(e.target.checked)}
              className="w-4 h-4 rounded border-[var(--border-hairline)] accent-orange-600 dark:accent-orange-500 cursor-pointer shrink-0"
            />
          </div>
        </div>

        {/* Footer */}
        <div className="px-5 py-3 border-t border-[var(--border-hairline)] bg-[var(--bg-canvas)] flex items-center justify-between">
          <button
            type="button"
            onClick={onResetTests}
            className="inline-flex items-center gap-1.5 h-8 px-2.5 rounded-lg text-xs font-medium text-[var(--text-muted)] hover:text-[var(--text-primary)] hover:bg-[var(--bg-subtle)] transition"
          >
            <RotateCcw className="w-3.5 h-3.5" />
            <span>Reset Tests</span>
          </button>

          <button
            type="button"
            onClick={onClose}
            className="h-8 px-4 rounded-lg bg-orange-600 hover:bg-orange-700 dark:bg-orange-500 dark:hover:bg-orange-600 text-white text-xs font-medium transition"
          >
            Done
          </button>
        </div>
      </div>
    </div>
  )
}
