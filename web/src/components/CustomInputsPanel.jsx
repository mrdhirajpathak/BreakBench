import { Plus, Trash2, X } from 'lucide-react'

export default function CustomInputsPanel({
  open,
  onClose,
  cases,
  onAdd,
  onChange,
  onRemove,
}) {
  if (!open) return null

  return (
    <div className="border-b border-[var(--border-hairline)] bg-[var(--bg-canvas)] px-4 sm:px-5 py-3.5 space-y-3">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <div>
          <div className="flex items-center gap-2">
            <h3 className="text-xs font-semibold text-[var(--text-primary)]">
              Custom Test Cases
            </h3>
            <span className="text-[10px] font-mono tabular-nums px-1.5 py-0.5 rounded bg-[var(--bg-subtle)] text-[var(--text-muted)]">
              {cases.filter((c) => c.trim().length > 0).length} active
            </span>
          </div>
          <p className="text-[11px] text-[var(--text-muted)] mt-0.5">
            These run first before automatic tests.
          </p>
        </div>

        <div className="flex items-center gap-2">
          <button
            type="button"
            onClick={onAdd}
            className="inline-flex items-center gap-1 h-7 px-2.5 rounded-lg border border-[var(--border-hairline)] bg-[var(--bg-panel)] hover:bg-[var(--bg-subtle)] text-xs font-medium text-[var(--text-primary)] transition"
          >
            <Plus className="w-3.5 h-3.5 text-orange-600 dark:text-orange-400" />
            <span>Add Case</span>
          </button>

          <button
            type="button"
            onClick={onClose}
            aria-label="Close custom inputs panel"
            className="inline-flex items-center justify-center w-7 h-7 rounded-lg text-[var(--text-muted)] hover:text-[var(--text-primary)] hover:bg-[var(--bg-subtle)] transition"
          >
            <X className="w-3.5 h-3.5" />
          </button>
        </div>
      </div>

      {cases.length === 0 ? (
        <div className="rounded-lg border border-dashed border-[var(--border-hairline)] bg-[var(--bg-panel)] px-4 py-3 text-xs text-[var(--text-muted)] flex flex-wrap items-center justify-between gap-2">
          <span>No custom inputs yet. Add a tricky edge case to verify it first.</span>
          <button
            type="button"
            onClick={onAdd}
            className="text-xs font-medium text-orange-700 dark:text-orange-300 hover:underline"
          >
            + Add Case
          </button>
        </div>
      ) : (
        <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-3 max-h-48 overflow-y-auto pr-0.5">
          {cases.map((value, idx) => (
            <div
              key={idx}
              className="rounded-lg border border-[var(--border-hairline)] bg-[var(--bg-panel)] overflow-hidden flex flex-col"
            >
              <div className="h-7 px-2.5 border-b border-[var(--border-hairline)] bg-[var(--bg-subtle)]/50 flex items-center justify-between">
                <span className="text-[11px] font-mono font-medium text-[var(--text-muted)]">
                  custom#{idx + 1}
                </span>
                <button
                  type="button"
                  onClick={() => onRemove(idx)}
                  aria-label={`Delete custom case ${idx + 1}`}
                  className="inline-flex items-center justify-center w-5 h-5 rounded text-[var(--text-muted)] hover:text-rose-600 dark:hover:text-rose-400 hover:bg-rose-500/10 transition"
                >
                  <Trash2 className="w-3 h-3" />
                </button>
              </div>
              <textarea
                rows={3}
                value={value}
                onChange={(e) => onChange(idx, e.target.value)}
                spellCheck={false}
                placeholder={'5\n1 2 3 4 5'}
                className="w-full p-2.5 text-xs font-mono bg-transparent text-[var(--text-primary)] placeholder:text-[var(--text-muted)]/60 focus:outline-none resize-none"
              />
            </div>
          ))}
        </div>
      )}
    </div>
  )
}
