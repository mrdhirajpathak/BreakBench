import { useCallback, useEffect, useMemo, useRef, useState } from 'react'
import {
  Activity,
  AlertTriangle,
  ArrowRight,
  BookOpen,
  Check,
  CheckCircle2,
  ChevronDown,
  ChevronUp,
  Clock,
  Code2,
  Columns2,
  Copy,
  Download,
  FileText,
  FlaskConical,
  History,
  Info,
  ListChecks,
  Menu,
  Monitor,
  Moon,
  Play,
  RotateCcw,
  Rows2,
  ShieldAlert,
  ShieldCheck,
  SlidersHorizontal,
  SplitSquareHorizontal,
  Sun,
  Trash2,
  TrendingUp,
  X,
  XCircle,
} from 'lucide-react'
import AboutView from './components/AboutView.jsx'
import BrandLogo from './components/BrandLogo.jsx'
import CodeEditor from './components/CodeEditor.jsx'
import CustomInputsPanel from './components/CustomInputsPanel.jsx'
import HowItWorksView from './components/HowItWorksView.jsx'
import RuntimeChart from './components/RuntimeChart.jsx'
import SettingsModal from './components/SettingsModal.jsx'
import SidebarRail from './components/SidebarRail.jsx'
import { buildHtmlReport, buildMarkdownReport, triggerDownload } from './utils/reportExport.js'
import {
  appendRunHistory,
  clearRunHistory,
  compareRuns,
  formatRelativeTime,
  loadRunHistory,
  shortStatusLabel,
} from './utils/runHistory.js'
import { diffOutputs } from './utils/textDiff.js'

const DEFAULT_TARGET = `"""Buggy Kadane's algorithm: fails on all-negative arrays and contains AST traps."""
import sys


def solve(nums, memo=[]):
    snapshot = nums[:]
    unused_debug = len(snapshot)

    if not nums:
        return 0

    best = 0  # BUG: fails when all numbers are negative!
    cur = 0
    for x in nums:
        cur = max(0, cur + x)
        best = max(best, cur)
    return best


def main():
    data = sys.stdin.read().strip().split()
    if not data:
        return
    n = int(data[0])
    nums = list(map(int, data[1 : 1 + n]))
    print(solve(nums))


if __name__ == "__main__":
    main()
`

const DEFAULT_REF = `"""Reference O(n) Kadane's algorithm handling all-negative arrays."""
import sys


def solve(nums):
    if not nums:
        return 0
    best = nums[0]
    cur = nums[0]
    for x in nums[1:]:
        cur = max(x, cur + x)
        best = max(best, cur)
    return best


def main():
    data = sys.stdin.read().strip().split()
    if not data:
        return
    n = int(data[0])
    nums = list(map(int, data[1 : 1 + n]))
    print(solve(nums))


if __name__ == "__main__":
    main()
`

const CUSTOM_INPUTS_KEY = 'breakbench_custom_inputs_v1'
const DRAFT_STORAGE_KEY = 'breakbench_draft_v1'
const LAYOUT_STORAGE_KEY = 'breakbench_layout_v1'
const DEFAULT_EDITOR_SPLIT_PCT = 50
const MIN_EDITOR_SPLIT_PCT = 25
const MAX_EDITOR_SPLIT_PCT = 75
const DEFAULT_RESULTS_HEIGHT_PX = 320
const MIN_RESULTS_HEIGHT_PX = 140
const VALID_DRAFT_LANGUAGES = new Set(['python', 'cpp', 'java'])

function clamp(value, min, max) {
  return Math.min(max, Math.max(min, value))
}

function getMaxResultsHeightPx() {
  if (typeof window === 'undefined') return 560
  return Math.max(MIN_RESULTS_HEIGHT_PX, Math.floor(window.innerHeight * 0.7))
}

function loadSavedLayout() {
  try {
    const raw = localStorage.getItem(LAYOUT_STORAGE_KEY)
    if (!raw) {
      return {
        editorSplitPct: DEFAULT_EDITOR_SPLIT_PCT,
        resultsHeightPx: DEFAULT_RESULTS_HEIGHT_PX,
      }
    }
    const parsed = JSON.parse(raw)
    if (!parsed || typeof parsed !== 'object') {
      return {
        editorSplitPct: DEFAULT_EDITOR_SPLIT_PCT,
        resultsHeightPx: DEFAULT_RESULTS_HEIGHT_PX,
      }
    }
    const split =
      typeof parsed.editorSplitPct === 'number' && Number.isFinite(parsed.editorSplitPct)
        ? clamp(parsed.editorSplitPct, MIN_EDITOR_SPLIT_PCT, MAX_EDITOR_SPLIT_PCT)
        : DEFAULT_EDITOR_SPLIT_PCT
    const height =
      typeof parsed.resultsHeightPx === 'number' && Number.isFinite(parsed.resultsHeightPx)
        ? clamp(parsed.resultsHeightPx, MIN_RESULTS_HEIGHT_PX, getMaxResultsHeightPx())
        : DEFAULT_RESULTS_HEIGHT_PX
    return { editorSplitPct: split, resultsHeightPx: height }
  } catch {
    return {
      editorSplitPct: DEFAULT_EDITOR_SPLIT_PCT,
      resultsHeightPx: DEFAULT_RESULTS_HEIGHT_PX,
    }
  }
}

function loadSavedDraft() {
  try {
    const raw = localStorage.getItem(DRAFT_STORAGE_KEY)
    if (!raw) return null
    const parsed = JSON.parse(raw)
    if (!parsed || typeof parsed !== 'object') return null
    const targetCode = typeof parsed.targetCode === 'string' ? parsed.targetCode : ''
    const refCode = typeof parsed.refCode === 'string' ? parsed.refCode : ''
    if (!targetCode.trim() && !refCode.trim()) return null
    const language = VALID_DRAFT_LANGUAGES.has(parsed.language) ? parsed.language : 'python'
    const activeExample =
      typeof parsed.activeExample === 'string' && parsed.activeExample.trim()
        ? parsed.activeExample
        : null
    return { targetCode, refCode, language, activeExample }
  } catch {
    return null
  }
}

function clearSavedDraft() {
  try {
    localStorage.removeItem(DRAFT_STORAGE_KEY)
  } catch {
    // ignore storage errors
  }
}

function loadSessionCustomInputs() {
  try {
    const raw = sessionStorage.getItem(CUSTOM_INPUTS_KEY)
    if (!raw) return []
    const parsed = JSON.parse(raw)
    return Array.isArray(parsed) ? parsed.map(String) : []
  } catch {
    return []
  }
}

function getInitialThemeMode() {
  try {
    const saved = localStorage.getItem('breakbench-theme')
    if (saved === 'light' || saved === 'dark' || saved === 'system') return saved
  } catch {
    // ignore storage errors
  }
  return 'system'
}

function getSystemPrefersDark() {
  try {
    return Boolean(window.matchMedia && window.matchMedia('(prefers-color-scheme: dark)').matches)
  } catch {
    return true
  }
}

function inferStrategyForExample(ex) {
  if (!ex) return 'auto'
  const id = (ex.id || '').toLowerCase()
  if (id.includes('string')) return 'string'
  if (id.includes('matrix')) return 'matrix'
  if (id.includes('graph')) return 'graph'
  if (id.includes('tree')) return 'tree'
  if (id.includes('pair')) return 'array'
  if (id.includes('two_array')) return 'two_arrays'
  return 'auto'
}

function severityPillClass(sev) {
  switch (sev) {
    case 'HIGH':
      return 'bg-rose-500/10 text-rose-600 dark:text-rose-400'
    case 'MEDIUM':
      return 'bg-amber-500/10 text-amber-600 dark:text-amber-400'
    default:
      return 'bg-[var(--bg-subtle)] text-[var(--text-muted)]'
  }
}

function statusPillClass(status) {
  if (status === 'OK' || status === 'PASSED') {
    return 'bg-emerald-500/10 text-emerald-600 dark:text-emerald-400'
  }
  if (
    status === 'FAILED' ||
    status === 'WRONG_ANSWER' ||
    status === 'TLE' ||
    status === 'MLE' ||
    status === 'ERROR' ||
    status === 'RUNTIME_ERROR'
  ) {
    return 'bg-rose-500/10 text-rose-600 dark:text-rose-400'
  }
  return 'bg-amber-500/10 text-amber-600 dark:text-amber-400'
}

function previewOutput(text) {
  const cleaned = (text ?? '').trim().replace(/\s+/g, ' ')
  if (!cleaned) return '<nothing>'
  const short = cleaned.length > 42 ? `${cleaned.slice(0, 39)}...` : cleaned
  return `"${short}"`
}

function formatFailureSummary(failure, timeoutMs, memoryLimitMb) {
  if (!failure) return ''
  const testNum = failure.test_index
  if (failure.failure_type === 'WRONG_ANSWER') {
    const exp = failure.shrink_result?.shrunk ? failure.minimized_expected_output : failure.expected_output
    const act = failure.shrink_result?.shrunk ? failure.minimized_actual_output : failure.actual_output
    return `Bug found on Test #${testNum}: for this input, your code printed ${previewOutput(
      act
    )}, but the correct code printed ${previewOutput(exp)}.`
  }
  if (failure.failure_type === 'TLE') {
    return `Time limit reached on Test #${testNum}: your code took longer than ${timeoutMs} ms to finish.`
  }
  if (failure.failure_type === 'MLE') {
    return `Memory limit exceeded on Test #${testNum}: your code used more than ${memoryLimitMb} MB of RAM.`
  }
  if (failure.failure_type === 'RUNTIME_ERROR') {
    return `Crash on Test #${testNum}: your code exited with a runtime error while the correct code succeeded.`
  }
  return `Reference error on Test #${testNum}: the correct code failed to run cleanly on this input.`
}

function renderSegmentedLine(segments, tone) {
  if (!segments || segments.length === 0) {
    return <span className="italic text-[var(--text-muted)]">&lt;empty&gt;</span>
  }
  const highlightClass =
    tone === 'expected'
      ? 'bg-emerald-500/20 text-emerald-800 dark:text-emerald-200 rounded px-0.5'
      : 'bg-rose-500/20 text-rose-800 dark:text-rose-200 rounded px-0.5'

  return segments.map((seg, i) =>
    seg.changed ? (
      <mark key={i} className={`${highlightClass} font-semibold`}>
        {seg.text}
      </mark>
    ) : (
      <span key={i}>{seg.text}</span>
    )
  )
}

function renderDiffPanel(rows, isEmpty, tone) {
  if (isEmpty) {
    return (
      <div className="px-2 py-2">
        <span className="inline-flex items-center px-2 py-0.5 rounded bg-[var(--bg-subtle)] text-[11px] font-mono italic text-[var(--text-muted)]">
          &lt;empty output&gt;
        </span>
      </div>
    )
  }

  return rows.map((row) => {
    const isMissing = tone === 'expected' ? row.expMissing : row.actMissing
    const segments = tone === 'expected' ? row.expected : row.actual
    const rowBg = row.same
      ? 'text-[var(--text-primary)]'
      : tone === 'expected'
      ? 'bg-emerald-500/[0.06] text-[var(--text-primary)]'
      : 'bg-rose-500/[0.06] text-[var(--text-primary)]'

    return (
      <div key={row.lineNumber} className={`px-2.5 py-1 flex gap-3 rounded ${rowBg}`}>
        <span className="select-none w-5 text-right text-[11px] text-[var(--text-muted)] tabular-nums shrink-0">
          {row.lineNumber}
        </span>
        <span className="whitespace-pre-wrap break-all">
          {isMissing ? (
            <span className="italic text-[11px] text-[var(--text-muted)]">&lt;no line&gt;</span>
          ) : (
            renderSegmentedLine(segments, tone)
          )}
        </span>
      </div>
    )
  })
}

export default function App() {
  const [initialDraft] = useState(loadSavedDraft)
  const [initialLayout] = useState(loadSavedLayout)
  const [activePage, setActivePage] = useState('workbench') // 'workbench' | 'how-it-works' | 'about'
  const [themeMode, setThemeMode] = useState(getInitialThemeMode)
  const [systemPrefersDark, setSystemPrefersDark] = useState(getSystemPrefersDark)

  const [targetCode, setTargetCode] = useState(() =>
    initialDraft ? initialDraft.targetCode : DEFAULT_TARGET
  )
  const [referenceCode, setReferenceCode] = useState(() =>
    initialDraft ? initialDraft.refCode : DEFAULT_REF
  )
  const [language, setLanguage] = useState(() =>
    initialDraft ? initialDraft.language : 'python'
  )
  const [strategy, setStrategy] = useState('auto')
  const [numTests, setNumTests] = useState(100)
  const [timeoutMs, setTimeoutMs] = useState(2000)
  const [memoryLimitMb, setMemoryLimitMb] = useState(256)
  const [seed, setSeed] = useState(42)
  const [shrink, setShrink] = useState(true)

  const [examples, setExamples] = useState([])
  const [selectedExample, setSelectedExample] = useState(() =>
    initialDraft?.activeExample ?? ''
  )
  const [stressReport, setStressReport] = useState(null)
  const [auditReport, setAuditReport] = useState(null)
  const [runHistory, setRunHistory] = useState(loadRunHistory)
  const [lastRunComparison, setLastRunComparison] = useState(null)
  const [customInputs, setCustomInputs] = useState(loadSessionCustomInputs)
  const [customInputsOpen, setCustomInputsOpen] = useState(false)
  const [running, setRunning] = useState(false)
  const [auditing, setAuditing] = useState(false)
  const [apiError, setApiError] = useState('')

  const [activeTab, setActiveTab] = useState('overview')
  const [severityFilter, setSeverityFilter] = useState('ALL')
  const [settingsOpen, setSettingsOpen] = useState(false)
  const [mobileDrawerOpen, setMobileDrawerOpen] = useState(false)
  const [mobileEditorTab, setMobileEditorTab] = useState('target')
  const [tabletStacked, setTabletStacked] = useState(false)
  const [exportOpen, setExportOpen] = useState(false)
  const [focusRequest, setFocusRequest] = useState(null)

  const [editorSplitPct, setEditorSplitPct] = useState(initialLayout.editorSplitPct)
  const [resultsHeightPx, setResultsHeightPx] = useState(initialLayout.resultsHeightPx)
  const [resultsCollapsed, setResultsCollapsed] = useState(false)
  const [activeDrag, setActiveDrag] = useState(null) // null | 'horizontal' | 'vertical'

  const exportMenuRef = useRef(null)
  const editorsContainerRef = useRef(null)
  const dragCleanupRef = useRef(null)
  const hasSavedDraftRef = useRef(Boolean(initialDraft))
  const draftTimerRef = useRef(null)
  const skipNextDraftSaveRef = useRef(!initialDraft)

  const resolvedTheme =
    themeMode === 'system' ? (systemPrefersDark ? 'dark' : 'light') : themeMode

  // Listen to OS prefers-color-scheme changes live
  useEffect(() => {
    if (!window.matchMedia) return
    const mq = window.matchMedia('(prefers-color-scheme: dark)')
    const onChange = (e) => setSystemPrefersDark(e.matches)
    if (mq.addEventListener) {
      mq.addEventListener('change', onChange)
      return () => mq.removeEventListener('change', onChange)
    }
    mq.addListener(onChange)
    return () => mq.removeListener(onChange)
  }, [])

  // Sync html.dark and persist themeMode
  useEffect(() => {
    document.documentElement.classList.toggle('dark', resolvedTheme === 'dark')
    try {
      localStorage.setItem('breakbench-theme', themeMode)
    } catch {
      // ignore storage errors
    }
  }, [themeMode, resolvedTheme])

  useEffect(() => {
    try {
      sessionStorage.setItem(CUSTOM_INPUTS_KEY, JSON.stringify(customInputs))
    } catch {
      // ignore storage errors
    }
  }, [customInputs])

  // Persist split-pane layout safely in localStorage
  useEffect(() => {
    try {
      localStorage.setItem(
        LAYOUT_STORAGE_KEY,
        JSON.stringify({ editorSplitPct, resultsHeightPx })
      )
    } catch {
      // ignore storage quota / private-mode errors
    }
  }, [editorSplitPct, resultsHeightPx])

  // Keep resultsHeightPx clamped if viewport shrinks
  useEffect(() => {
    const onResize = () => {
      setResultsHeightPx((prev) => clamp(prev, MIN_RESULTS_HEIGHT_PX, getMaxResultsHeightPx()))
    }
    window.addEventListener('resize', onResize)
    return () => window.removeEventListener('resize', onResize)
  }, [])

  // Cleanup active pointer drag listeners on unmount
  useEffect(() => {
    return () => {
      if (dragCleanupRef.current) {
        dragCleanupRef.current()
        dragCleanupRef.current = null
      }
    }
  }, [])

  const startHorizontalDrag = useCallback((e) => {
    if (!editorsContainerRef.current) return
    e.preventDefault()
    if (dragCleanupRef.current) dragCleanupRef.current()

    const rect = editorsContainerRef.current.getBoundingClientRect()
    if (rect.width <= 0) return

    const prevCursor = document.body.style.cursor
    const prevUserSelect = document.body.style.userSelect
    document.body.style.cursor = 'col-resize'
    document.body.style.userSelect = 'none'
    setActiveDrag('horizontal')

    const onMove = (ev) => {
      const pct = ((ev.clientX - rect.left) / rect.width) * 100
      setEditorSplitPct(Math.round(clamp(pct, MIN_EDITOR_SPLIT_PCT, MAX_EDITOR_SPLIT_PCT) * 10) / 10)
    }

    const cleanup = () => {
      window.removeEventListener('pointermove', onMove)
      window.removeEventListener('pointerup', onUp)
      window.removeEventListener('pointercancel', onUp)
      document.body.style.cursor = prevCursor
      document.body.style.userSelect = prevUserSelect
      setActiveDrag(null)
      dragCleanupRef.current = null
    }

    const onUp = () => cleanup()
    dragCleanupRef.current = cleanup
    window.addEventListener('pointermove', onMove)
    window.addEventListener('pointerup', onUp)
    window.addEventListener('pointercancel', onUp)
  }, [])

  const startVerticalDrag = useCallback(
    (e) => {
      e.preventDefault()
      if (dragCleanupRef.current) dragCleanupRef.current()

      const startY = e.clientY
      const startHeight = resultsCollapsed ? DEFAULT_RESULTS_HEIGHT_PX : resultsHeightPx
      const maxHeight = getMaxResultsHeightPx()

      const prevCursor = document.body.style.cursor
      const prevUserSelect = document.body.style.userSelect
      document.body.style.cursor = 'row-resize'
      document.body.style.userSelect = 'none'
      setActiveDrag('vertical')
      if (resultsCollapsed) {
        setResultsCollapsed(false)
      }

      const onMove = (ev) => {
        const deltaY = startY - ev.clientY
        const nextHeight = clamp(startHeight + deltaY, MIN_RESULTS_HEIGHT_PX, maxHeight)
        setResultsHeightPx(Math.round(nextHeight))
      }

      const cleanup = () => {
        window.removeEventListener('pointermove', onMove)
        window.removeEventListener('pointerup', onUp)
        window.removeEventListener('pointercancel', onUp)
        document.body.style.cursor = prevCursor
        document.body.style.userSelect = prevUserSelect
        setActiveDrag(null)
        dragCleanupRef.current = null
      }

      const onUp = () => cleanup()
      dragCleanupRef.current = cleanup
      window.addEventListener('pointermove', onMove)
      window.addEventListener('pointerup', onUp)
      window.addEventListener('pointercancel', onUp)
    },
    [resultsCollapsed, resultsHeightPx]
  )

  // Debounced draft persistence (300ms) while editing
  useEffect(() => {
    if (skipNextDraftSaveRef.current) {
      skipNextDraftSaveRef.current = false
      return undefined
    }
    if (draftTimerRef.current) {
      clearTimeout(draftTimerRef.current)
    }
    draftTimerRef.current = setTimeout(() => {
      try {
        const payload = {
          targetCode,
          refCode: referenceCode,
          language,
          activeExample: selectedExample || null,
        }
        localStorage.setItem(DRAFT_STORAGE_KEY, JSON.stringify(payload))
      } catch {
        // ignore storage quota / private-mode errors
      }
    }, 300)

    return () => {
      if (draftTimerRef.current) {
        clearTimeout(draftTimerRef.current)
      }
    }
  }, [targetCode, referenceCode, language, selectedExample])

  useEffect(() => {
    let cancelled = false
    fetch('/api/examples')
      .then((r) => r.json())
      .then((d) => {
        if (cancelled) return
        const list = d.examples ?? []
        setExamples(list)
        // Only auto-load the first sample example when no saved draft exists
        if (!hasSavedDraftRef.current && list.length > 0) {
          const first = list[0]
          skipNextDraftSaveRef.current = true
          setSelectedExample(first.id)
          setLanguage(first.language)
          setStrategy(inferStrategyForExample(first))
          setTargetCode(first.target_code)
          setReferenceCode(first.reference_code)
        }
      })
      .catch(() => {})
    return () => {
      cancelled = true
    }
  }, [])

  useEffect(() => {
    const onDocClick = (e) => {
      if (exportMenuRef.current && !exportMenuRef.current.contains(e.target)) {
        setExportOpen(false)
      }
    }
    const onEsc = (e) => {
      if (e.key === 'Escape') {
        setSettingsOpen(false)
        setExportOpen(false)
        setMobileDrawerOpen(false)
      }
    }
    document.addEventListener('mousedown', onDocClick)
    window.addEventListener('keydown', onEsc)
    return () => {
      document.removeEventListener('mousedown', onDocClick)
      window.removeEventListener('keydown', onEsc)
    }
  }, [])

  const executeRun = useCallback(
    async ({
      tCode = targetCode,
      rCode = referenceCode,
      lang = language,
      strat = strategy,
      exampleLabel = null,
    } = {}) => {
      if (running) return
      setRunning(true)
      setApiError('')
      setSettingsOpen(false)
      setActivePage('workbench')
      try {
        const activeCustomInputs = customInputs.filter((c) => c.trim().length > 0)
        const res = await fetch('/api/run', {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({
            target_code: tCode,
            reference_code: rCode,
            language: lang,
            num_tests: Number(numTests) || 100,
            timeout_ms: Number(timeoutMs) || 2000,
            memory_limit_mb: Number(memoryLimitMb) || 256,
            strategy: strat,
            seed: Number(seed) || 42,
            shrink,
            custom_inputs: activeCustomInputs.length > 0 ? activeCustomInputs : null,
          }),
        })
        if (!res.ok) {
          const txt = await res.text()
          throw new Error(txt || `HTTP ${res.status}`)
        }
        const data = await res.json()
        setStressReport(data)
        if (data.audit_report) {
          setAuditReport(data.audit_report)
        }

        const currentExampleObj = examples.find((ex) => ex.id === selectedExample)
        const resolvedLabel = exampleLabel ?? currentExampleObj?.name ?? 'Custom Code'
        const newEntry = {
          id: `${Date.now()}-${Math.random().toString(36).slice(2, 7)}`,
          timestamp: Date.now(),
          language: lang,
          exampleName: resolvedLabel,
          status: data.status,
          passed: data.passed_tests ?? 0,
          total: data.executed_tests ?? data.total_tests ?? 0,
          passRate: data.pass_rate ?? 0,
          avgRuntimeMs: data.avg_runtime_ms ?? 0,
          strategy: data.strategy ?? strat,
          codeCheckWarningsCount: data.audit_report?.warnings?.length ?? 0,
        }
        const previousEntry = runHistory[0] ?? null
        const updatedHistory = appendRunHistory(newEntry)
        setRunHistory(updatedHistory)
        setLastRunComparison(compareRuns(newEntry, previousEntry))

        setActiveTab(data.first_failure ? 'diff' : 'overview')
        setResultsCollapsed(false)
      } catch (err) {
        setApiError(err.message || 'Failed to run tests')
      } finally {
        setRunning(false)
      }
    },
    [
      running,
      targetCode,
      referenceCode,
      language,
      numTests,
      timeoutMs,
      memoryLimitMb,
      strategy,
      seed,
      shrink,
      examples,
      selectedExample,
      runHistory,
      customInputs,
    ]
  )

  const handleLoadExample = (id) => {
    setSelectedExample(id)
    const found = examples.find((ex) => ex.id === id)
    if (!found) return
    hasSavedDraftRef.current = true
    const nextStrategy = inferStrategyForExample(found)
    setLanguage(found.language)
    setStrategy(nextStrategy)
    setTargetCode(found.target_code)
    setReferenceCode(found.reference_code)
    setStressReport(null)
    setAuditReport(null)
    setApiError('')
    setActiveTab('overview')
    setActivePage('workbench')
    setMobileDrawerOpen(false)
  }

  const handleTryDemo = (ex) => {
    const nextStrategy = inferStrategyForExample(ex)
    setSelectedExample(ex.id)
    setLanguage(ex.language)
    setStrategy(nextStrategy)
    setTargetCode(ex.target_code)
    setReferenceCode(ex.reference_code)
    setApiError('')
    executeRun({
      tCode: ex.target_code,
      rCode: ex.reference_code,
      lang: ex.language,
      strat: nextStrategy,
      exampleLabel: ex.name,
    })
  }

  const handleClearHistory = () => {
    setRunHistory(clearRunHistory())
    setLastRunComparison(null)
  }

  const handleAddCustomInput = () => {
    setCustomInputs((prev) => [...prev, ''])
  }

  const handleChangeCustomInput = (idx, value) => {
    setCustomInputs((prev) => prev.map((item, i) => (i === idx ? value : item)))
  }

  const handleRemoveCustomInput = (idx) => {
    setCustomInputs((prev) => prev.filter((_, i) => i !== idx))
  }

  const activeCustomCount = customInputs.filter((c) => c.trim().length > 0).length

  const handleRunStress = useCallback(() => {
    executeRun()
  }, [executeRun])

  const handleAuditOnly = useCallback(async () => {
    if (auditing || running) return
    setAuditing(true)
    setApiError('')
    setActivePage('workbench')
    try {
      const res = await fetch('/api/audit', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ code: targetCode, language }),
      })
      if (!res.ok) {
        throw new Error(`HTTP ${res.status}`)
      }
      const data = await res.json()
      setAuditReport(data)
      setActiveTab('audit')
      setResultsCollapsed(false)
    } catch (err) {
      setApiError(err.message || 'Failed to run code check')
    } finally {
      setAuditing(false)
    }
  }, [auditing, running, targetCode, language])

  const handleSidebarAudit = () => {
    setActivePage('workbench')
    setActiveTab('audit')
    if (!auditReport && !stressReport?.audit_report) {
      handleAuditOnly()
    }
  }

  const handleResetTests = () => {
    setStrategy('auto')
    setNumTests(100)
    setTimeoutMs(2000)
    setMemoryLimitMb(256)
    setSeed(42)
    setShrink(true)
  }

  const handleTargetCodeChange = useCallback(
    (value) => {
      if (value === targetCode) return
      hasSavedDraftRef.current = true
      setTargetCode(value)
      if (selectedExample) {
        setSelectedExample('')
      }
    },
    [targetCode, selectedExample]
  )

  const handleReferenceCodeChange = useCallback(
    (value) => {
      if (value === referenceCode) return
      hasSavedDraftRef.current = true
      setReferenceCode(value)
      if (selectedExample) {
        setSelectedExample('')
      }
    },
    [referenceCode, selectedExample]
  )

  const handleLanguageChange = useCallback(
    (nextLang) => {
      if (nextLang === language) return
      hasSavedDraftRef.current = true
      setLanguage(nextLang)
      if (selectedExample) {
        setSelectedExample('')
      }
    },
    [language, selectedExample]
  )

  const handleResetDefaults = () => {
    if (draftTimerRef.current) {
      clearTimeout(draftTimerRef.current)
      draftTimerRef.current = null
    }
    clearSavedDraft()
    hasSavedDraftRef.current = false
    skipNextDraftSaveRef.current = true

    setThemeMode('system')
    handleResetTests()
    setStressReport(null)
    setAuditReport(null)
    setApiError('')
    setActiveTab('overview')

    if (examples.length > 0) {
      const first = examples[0]
      setSelectedExample(first.id)
      setLanguage(first.language)
      setStrategy(inferStrategyForExample(first))
      setTargetCode(first.target_code)
      setReferenceCode(first.reference_code)
    } else {
      setSelectedExample('')
      setLanguage('python')
      setTargetCode(DEFAULT_TARGET)
      setReferenceCode(DEFAULT_REF)
    }
  }

  // Ctrl+Enter / Cmd+Enter shortcut to Find Bugs on Workbench
  useEffect(() => {
    const onKeyDown = (e) => {
      if ((e.ctrlKey || e.metaKey) && e.key === 'Enter' && activePage === 'workbench') {
        e.preventDefault()
        handleRunStress()
      }
    }
    window.addEventListener('keydown', onKeyDown, true)
    return () => window.removeEventListener('keydown', onKeyDown, true)
  }, [handleRunStress, activePage])

  const effectiveAudit = auditReport ?? stressReport?.audit_report
  const warnings = effectiveAudit?.warnings ?? []
  const warningCount = warnings.length
  const failure = stressReport?.first_failure
  const casesLog = stressReport?.cases_summary ?? []

  const demoExamples = useMemo(() => {
    const pyExamples = examples.filter((ex) => ex.language === 'python')
    return (pyExamples.length > 0 ? pyExamples : examples).slice(0, 3)
  }, [examples])

  const filteredWarnings = useMemo(() => {
    if (severityFilter === 'ALL') return warnings
    return warnings.filter((w) => w.severity === severityFilter)
  }, [warnings, severityFilter])

  const hasResults = Boolean(stressReport || effectiveAudit)
  const runtimeChartData = useMemo(() => {
    if (Array.isArray(stressReport?.benchmark_points) && stressReport.benchmark_points.length > 0) {
      return { points: stressReport.benchmark_points, fallbackMode: false }
    }
    // Fallback if an older server instance didn't include benchmark_points yet
    if (Array.isArray(stressReport?.cases_summary) && stressReport.cases_summary.length >= 2) {
      const derived = stressReport.cases_summary.map((c) => ({
        input_size: c.index,
        target_ms: Number(c.runtime_ms ?? 0),
        ref_ms: c.ref_runtime_ms != null ? Number(c.ref_runtime_ms) : null,
        label: c.label,
      }))
      return { points: derived, fallbackMode: true }
    }
    return { points: [], fallbackMode: false }
  }, [stressReport])
  const configSnapshot = { language, strategy, numTests, timeoutMs, memoryLimitMb }

  const exportMarkdown = () => {
    const md = buildMarkdownReport({ stressReport, auditReport: effectiveAudit, config: configSnapshot })
    triggerDownload('breakbench-report.md', md, 'text/markdown;charset=utf-8')
    setExportOpen(false)
  }

  const exportHtml = () => {
    const html = buildHtmlReport({ stressReport, auditReport: effectiveAudit, config: configSnapshot })
    triggerDownload('breakbench-report.html', html, 'text/html;charset=utf-8')
    setExportOpen(false)
  }

  const jumpToLine = (line) => {
    setMobileEditorTab('target')
    setFocusRequest({ line, nonce: Date.now() })
  }

  const targetFilename = language === 'cpp' ? 'target.cpp' : 'target.py'
  const refFilename = language === 'cpp' ? 'reference.cpp' : 'reference.py'

  const passPct = stressReport ? Math.max(0, Math.min(100, stressReport.pass_rate)) : 0
  const failPct = stressReport ? Math.max(0, 100 - passPct) : 0
  const failureSummarySentence = formatFailureSummary(failure, timeoutMs, memoryLimitMb)

  const wasShrunk = Boolean(
    failure?.shrink_result?.shrunk &&
      failure.shrink_result.minimized_input !== failure.input_data &&
      failure.shrink_result.reduction_pct > 0
  )

  const activeExampleName = useMemo(() => {
    const found = examples.find((ex) => ex.id === selectedExample)
    return found ? found.name : null
  }, [examples, selectedExample])

  const activeViewLabel =
    activePage === 'about'
      ? 'About'
      : activePage === 'how-it-works'
      ? 'How It Works'
      : 'Workbench'

  return (
    <div className="min-h-screen lg:h-screen flex bg-[var(--bg-canvas)] text-[var(--text-primary)] overflow-x-hidden lg:overflow-hidden">
      {/* Floating Left Sidebar Rail (desktop >= 768px) */}
      <SidebarRail
        activePage={activePage}
        activeTab={activeTab}
        onSelectPage={setActivePage}
        onSelectAudit={handleSidebarAudit}
        examples={examples}
        selectedExample={selectedExample}
        onSelectExample={handleLoadExample}
        themeMode={themeMode}
        onThemeModeChange={setThemeMode}
        hasResults={hasResults}
        onExportMarkdown={exportMarkdown}
        onExportHtml={exportHtml}
        onResetDefaults={handleResetDefaults}
      />

      {/* Main Content Area */}
      <div className="flex-1 min-w-0 flex flex-col min-h-screen lg:min-h-0">
        {/* Minimal Top Action Bar */}
        <header className="sticky top-0 z-30 h-14 shrink-0 px-4 sm:px-5 border-b border-[var(--border-hairline)] bg-[var(--bg-canvas)]/95 backdrop-blur flex items-center justify-between gap-3">
          {/* Left: Mobile Menu + Brand (on <768px) OR View Title + Pill (on >=768px) */}
          <div className="flex items-center gap-2.5 min-w-0">
            <button
              type="button"
              onClick={() => setMobileDrawerOpen(true)}
              aria-label="Open navigation menu"
              className="md:hidden inline-flex items-center justify-center w-9 h-9 rounded-lg border border-[var(--border-hairline)] bg-[var(--bg-panel)] text-[var(--text-primary)]"
            >
              <Menu className="w-4 h-4" />
            </button>

            <button
              type="button"
              onClick={() => setActivePage('workbench')}
              className="md:hidden flex items-center gap-2 shrink-0 focus:outline-none"
            >
              <BrandLogo className="w-7 h-7" />
              <span className="text-sm font-semibold tracking-tight text-[var(--text-primary)]">
                BreakBench
              </span>
            </button>

            <div className="hidden md:flex items-center gap-2 min-w-0">
              <span className="text-sm font-semibold tracking-tight text-[var(--text-primary)]">
                BreakBench
              </span>
              <span className="text-[11px] font-medium px-2 py-0.5 rounded-md border border-[var(--border-hairline)] bg-[var(--bg-panel)] text-[var(--text-muted)] shrink-0">
                {activeViewLabel}
              </span>
              {activePage === 'workbench' && activeExampleName && (
                <span className="hidden lg:inline-flex items-center text-[11px] font-mono px-2 py-0.5 rounded-md bg-[var(--bg-subtle)] text-[var(--text-muted)] truncate max-w-[220px]">
                  {activeExampleName}
                </span>
              )}
            </div>
          </div>

          {/* Right: Mobile Test Settings icon OR Desktop Workbench Actions */}
          <div className="flex items-center gap-2 shrink-0">
            {/* Mobile Test Settings button (< 768px) */}
            <button
              type="button"
              onClick={() => setSettingsOpen(true)}
              aria-label="Test Settings"
              title="Test Settings"
              className="md:hidden inline-flex items-center justify-center w-9 h-9 rounded-lg border border-[var(--border-hairline)] bg-[var(--bg-panel)] text-[var(--text-muted)] hover:text-[var(--text-primary)]"
            >
              <SlidersHorizontal className="w-4 h-4" />
            </button>

            {/* Desktop/Tablet Workbench Actions (>= 768px) */}
            {activePage === 'workbench' && (
              <div className="hidden md:flex items-center gap-2">
                <button
                  type="button"
                  onClick={() => setSettingsOpen(true)}
                  title="Test Settings (Input Type, Tests, Timeout, Memory, Seed, Auto-shrink)"
                  className="inline-flex items-center gap-1.5 h-8 px-2.5 rounded-lg border border-[var(--border-hairline)] bg-[var(--bg-panel)] hover:bg-[var(--bg-subtle)] text-xs font-medium text-[var(--text-muted)] hover:text-[var(--text-primary)] transition whitespace-nowrap"
                >
                  <SlidersHorizontal className="w-3.5 h-3.5" />
                  <span>Test Settings</span>
                </button>

                <button
                  type="button"
                  onClick={handleAuditOnly}
                  disabled={auditing || running}
                  title="Code Check — Scan Python code for common mistakes"
                  className="inline-flex items-center gap-1.5 h-8 px-3 rounded-lg border border-[var(--border-hairline)] bg-[var(--bg-panel)] hover:bg-[var(--bg-subtle)] text-xs font-medium text-[var(--text-primary)] disabled:opacity-50 transition whitespace-nowrap"
                >
                  <ShieldAlert className="w-3.5 h-3.5 text-amber-500" />
                  <span>{auditing ? 'Checking...' : 'Code Check'}</span>
                </button>

                <button
                  type="button"
                  onClick={handleRunStress}
                  disabled={running}
                  title="Find Bugs — Run verification & auto-shrinker (Ctrl+Enter)"
                  className="inline-flex items-center gap-1.5 h-8 px-4 rounded-lg bg-orange-600 hover:bg-orange-700 dark:bg-orange-500 dark:hover:bg-orange-600 text-white text-xs font-medium disabled:opacity-50 transition whitespace-nowrap"
                >
                  <Play className="w-3.5 h-3.5 fill-current" />
                  <span>{running ? 'Testing...' : 'Find Bugs'}</span>
                </button>
              </div>
            )}
          </div>
        </header>

        {/* Mobile Slide-Out Drawer (< 768px) */}
        {mobileDrawerOpen && (
          <div
            className="md:hidden fixed inset-0 z-50 flex bg-black/50 backdrop-blur-[2px]"
            onMouseDown={(e) => {
              if (e.target === e.currentTarget) setMobileDrawerOpen(false)
            }}
          >
            <div className="w-72 max-w-[85vw] h-full bg-[var(--bg-panel)] border-r border-[var(--border-hairline)] flex flex-col justify-between p-4 overflow-y-auto shadow-xl">
              <div className="space-y-5">
                <div className="flex items-center justify-between">
                  <div className="flex items-center gap-2.5">
                    <BrandLogo className="w-7 h-7" />
                    <span className="text-sm font-semibold text-[var(--text-primary)]">BreakBench</span>
                  </div>
                  <button
                    type="button"
                    onClick={() => setMobileDrawerOpen(false)}
                    aria-label="Close navigation menu"
                    className="w-8 h-8 rounded-lg inline-flex items-center justify-center text-[var(--text-muted)] hover:bg-[var(--bg-subtle)]"
                  >
                    <X className="w-4 h-4" />
                  </button>
                </div>

                {/* Primary Nav */}
                <div className="space-y-1">
                  <button
                    type="button"
                    onClick={() => {
                      setActivePage('workbench')
                      setMobileDrawerOpen(false)
                    }}
                    className={`w-full h-10 px-3 rounded-xl flex items-center gap-2.5 text-xs font-medium transition ${
                      activePage === 'workbench' && activeTab !== 'audit'
                        ? 'bg-zinc-100 dark:bg-zinc-800 text-zinc-950 dark:text-white'
                        : 'text-[var(--text-muted)] hover:bg-[var(--bg-subtle)] hover:text-[var(--text-primary)]'
                    }`}
                  >
                    <Code2 className="w-4 h-4" />
                    <span>Workbench</span>
                  </button>

                  <button
                    type="button"
                    onClick={() => {
                      setMobileDrawerOpen(false)
                      handleSidebarAudit()
                    }}
                    className={`w-full h-10 px-3 rounded-xl flex items-center gap-2.5 text-xs font-medium transition ${
                      activePage === 'workbench' && activeTab === 'audit'
                        ? 'bg-zinc-100 dark:bg-zinc-800 text-zinc-950 dark:text-white'
                        : 'text-[var(--text-muted)] hover:bg-[var(--bg-subtle)] hover:text-[var(--text-primary)]'
                    }`}
                  >
                    <ShieldCheck className="w-4 h-4" />
                    <span>Audit</span>
                  </button>

                  <button
                    type="button"
                    onClick={() => {
                      setActivePage('how-it-works')
                      setMobileDrawerOpen(false)
                    }}
                    className={`w-full h-10 px-3 rounded-xl flex items-center gap-2.5 text-xs font-medium transition ${
                      activePage === 'how-it-works'
                        ? 'bg-zinc-100 dark:bg-zinc-800 text-zinc-950 dark:text-white'
                        : 'text-[var(--text-muted)] hover:bg-[var(--bg-subtle)] hover:text-[var(--text-primary)]'
                    }`}
                  >
                    <BookOpen className="w-4 h-4" />
                    <span>Guide (How It Works)</span>
                  </button>

                  <button
                    type="button"
                    onClick={() => {
                      setActivePage('about')
                      setMobileDrawerOpen(false)
                    }}
                    className={`w-full h-10 px-3 rounded-xl flex items-center gap-2.5 text-xs font-medium transition ${
                      activePage === 'about'
                        ? 'bg-zinc-100 dark:bg-zinc-800 text-zinc-950 dark:text-white'
                        : 'text-[var(--text-muted)] hover:bg-[var(--bg-subtle)] hover:text-[var(--text-primary)]'
                    }`}
                  >
                    <Info className="w-4 h-4" />
                    <span>About</span>
                  </button>
                </div>

                {/* Examples List */}
                {examples.length > 0 && (
                  <div className="pt-3 border-t border-[var(--border-hairline)] space-y-1.5">
                    <div className="px-2 text-[10px] font-semibold uppercase tracking-wider text-[var(--text-muted)]">
                      Examples
                    </div>
                    {examples.map((ex) => (
                      <button
                        key={ex.id}
                        type="button"
                        onClick={() => handleLoadExample(ex.id)}
                        className={`w-full px-3 py-2 rounded-xl text-left text-xs flex items-center justify-between gap-2 transition ${
                          selectedExample === ex.id
                            ? 'bg-zinc-100 dark:bg-zinc-800 text-zinc-950 dark:text-white font-medium'
                            : 'text-[var(--text-muted)] hover:bg-[var(--bg-subtle)] hover:text-[var(--text-primary)]'
                        }`}
                      >
                        <span className="truncate">{ex.name.replace(/^\d+\s*/, '')}</span>
                        {selectedExample === ex.id && <Check className="w-3.5 h-3.5 text-orange-600 dark:text-orange-400 shrink-0" />}
                      </button>
                    ))}
                  </div>
                )}
              </div>

              {/* Bottom: Appearance + Export */}
              <div className="pt-4 border-t border-[var(--border-hairline)] space-y-3">
                <div className="space-y-1.5">
                  <div className="text-[10px] font-semibold uppercase tracking-wider text-[var(--text-muted)]">
                    Appearance
                  </div>
                  <div className="grid grid-cols-3 gap-1 p-1 rounded-xl border border-[var(--border-hairline)] bg-[var(--bg-canvas)]">
                    {[
                      { id: 'light', label: 'Light', icon: Sun },
                      { id: 'dark', label: 'Dark', icon: Moon },
                      { id: 'system', label: 'System', icon: Monitor },
                    ].map((opt) => {
                      const Icon = opt.icon
                      const active = themeMode === opt.id
                      return (
                        <button
                          key={opt.id}
                          type="button"
                          onClick={() => setThemeMode(opt.id)}
                          className={`h-8 rounded-lg inline-flex items-center justify-center gap-1 text-[11px] font-medium transition ${
                            active
                              ? 'bg-[var(--bg-panel)] text-[var(--text-primary)] shadow-sm border border-[var(--border-hairline)]'
                              : 'text-[var(--text-muted)]'
                          }`}
                        >
                          <Icon className="w-3 h-3" />
                          <span>{opt.label}</span>
                        </button>
                      )
                    })}
                  </div>
                </div>

                <div className="grid grid-cols-2 gap-2">
                  <button
                    type="button"
                    disabled={!hasResults}
                    onClick={() => {
                      exportMarkdown()
                      setMobileDrawerOpen(false)
                    }}
                    className="h-9 px-2.5 rounded-lg border border-[var(--border-hairline)] bg-[var(--bg-canvas)] text-xs font-medium text-[var(--text-primary)] disabled:opacity-40"
                  >
                    Export .md
                  </button>
                  <button
                    type="button"
                    disabled={!hasResults}
                    onClick={() => {
                      exportHtml()
                      setMobileDrawerOpen(false)
                    }}
                    className="h-9 px-2.5 rounded-lg border border-[var(--border-hairline)] bg-[var(--bg-canvas)] text-xs font-medium text-[var(--text-primary)] disabled:opacity-40"
                  >
                    Export .html
                  </button>
                </div>

                <button
                  type="button"
                  onClick={() => {
                    handleResetDefaults()
                    setMobileDrawerOpen(false)
                  }}
                  className="w-full h-9 px-3 rounded-lg text-xs text-[var(--text-muted)] hover:text-[var(--text-primary)] hover:bg-[var(--bg-subtle)] flex items-center justify-center gap-1.5"
                >
                  <RotateCcw className="w-3.5 h-3.5" />
                  <span>Reset to Defaults</span>
                </button>
              </div>
            </div>
          </div>
        )}

        {/* PAGE: ABOUT */}
        {activePage === 'about' && <AboutView onGoWorkbench={() => setActivePage('workbench')} />}

        {/* PAGE: HOW IT WORKS */}
        {activePage === 'how-it-works' && (
          <HowItWorksView
            onGoWorkbench={() => setActivePage('workbench')}
            onOpenSettings={() => setSettingsOpen(true)}
          />
        )}

        {/* PAGE: WORKBENCH */}
        {activePage === 'workbench' && (
          <div className="flex-1 min-h-0 flex flex-col">
            {/* Mobile Editor Switcher (< 768px) & Tablet Split/Stacked Toggle (768px - 1023px) */}
            <div className="lg:hidden shrink-0 px-4 py-2 border-b border-[var(--border-hairline)] bg-[var(--bg-canvas)] flex items-center justify-between gap-2">
              <div className="md:hidden grid grid-cols-2 gap-1 p-1 rounded-xl border border-[var(--border-hairline)] bg-[var(--bg-panel)] w-full">
                <button
                  type="button"
                  onClick={() => setMobileEditorTab('target')}
                  className={`h-8 rounded-lg text-xs font-medium transition ${
                    mobileEditorTab === 'target'
                      ? 'bg-orange-600 dark:bg-orange-500 text-white'
                      : 'text-[var(--text-muted)] hover:text-[var(--text-primary)]'
                  }`}
                >
                  Your Code
                </button>
                <button
                  type="button"
                  onClick={() => setMobileEditorTab('reference')}
                  className={`h-8 rounded-lg text-xs font-medium transition ${
                    mobileEditorTab === 'reference'
                      ? 'bg-emerald-600 text-white'
                      : 'text-[var(--text-muted)] hover:text-[var(--text-primary)]'
                  }`}
                >
                  Correct Code
                </button>
              </div>

              <div className="hidden md:flex lg:hidden items-center justify-end w-full">
                <div className="inline-flex items-center p-0.5 rounded-lg border border-[var(--border-hairline)] bg-[var(--bg-panel)]">
                  <button
                    type="button"
                    onClick={() => setTabletStacked(false)}
                    className={`h-7 px-2.5 rounded-md text-[11px] font-medium inline-flex items-center gap-1 ${
                      !tabletStacked ? 'bg-[var(--bg-subtle)] text-[var(--text-primary)]' : 'text-[var(--text-muted)]'
                    }`}
                  >
                    <Columns2 className="w-3.5 h-3.5" />
                    <span>Split</span>
                  </button>
                  <button
                    type="button"
                    onClick={() => setTabletStacked(true)}
                    className={`h-7 px-2.5 rounded-md text-[11px] font-medium inline-flex items-center gap-1 ${
                      tabletStacked ? 'bg-[var(--bg-subtle)] text-[var(--text-primary)]' : 'text-[var(--text-muted)]'
                    }`}
                  >
                    <Rows2 className="w-3.5 h-3.5" />
                    <span>Stacked</span>
                  </button>
                </div>
              </div>
            </div>

            {/* Resizable Split Code Editors */}
            <section
              ref={editorsContainerRef}
              style={{ '--editor-left-pct': `${editorSplitPct}%` }}
              className={`w-full flex-1 min-h-[290px] lg:min-h-0 flex border-b border-[var(--border-hairline)] overflow-hidden ${
                tabletStacked ? 'flex-col lg:flex-row' : 'flex-col md:flex-row'
              }`}
            >
              <div
                className={`${
                  mobileEditorTab === 'target' ? 'flex' : 'hidden md:flex'
                } flex-col min-w-0 min-h-[290px] lg:min-h-0 ${
                  tabletStacked
                    ? 'w-full lg:w-[var(--editor-left-pct)] lg:shrink-0 border-b lg:border-b-0 border-[var(--border-hairline)]'
                    : 'w-full md:w-[var(--editor-left-pct)] md:shrink-0'
                }`}
              >
                <CodeEditor
                  title="Your Code (To Test)"
                  subtitle="Target Solution — the code you want to test for bugs"
                  filename={targetFilename}
                  roleLabel="Target"
                  roleTone="indigo"
                  value={targetCode}
                  onChange={handleTargetCodeChange}
                  language={language}
                  onLanguageChange={handleLanguageChange}
                  theme={resolvedTheme}
                  focusRequest={focusRequest}
                />
              </div>

              {/* Horizontal Resizer Handle (hidden on mobile < 768px and stacked tablet) */}
              <div
                role="separator"
                aria-orientation="vertical"
                aria-label="Resize code editors"
                title="Drag to resize · Double-click to reset (50/50)"
                onPointerDown={startHorizontalDrag}
                onDoubleClick={() => setEditorSplitPct(DEFAULT_EDITOR_SPLIT_PCT)}
                className={`${
                  tabletStacked ? 'hidden lg:flex' : 'hidden md:flex'
                } w-1.5 shrink-0 cursor-col-resize select-none touch-none items-center justify-center transition-colors group ${
                  activeDrag === 'horizontal'
                    ? 'bg-orange-500'
                    : 'bg-[var(--border-hairline)] hover:bg-orange-500/40 active:bg-orange-500'
                }`}
              >
                <span
                  className={`w-0.5 h-8 rounded-full transition-colors ${
                    activeDrag === 'horizontal'
                      ? 'bg-white'
                      : 'bg-zinc-400/70 dark:bg-zinc-500/70 group-hover:bg-white'
                  }`}
                />
              </div>

              <div
                className={`${
                  mobileEditorTab === 'reference' ? 'flex' : 'hidden md:flex'
                } flex-col min-w-0 min-h-[290px] lg:min-h-0 flex-1`}
              >
                <CodeEditor
                  title="Correct Code (Expected)"
                  subtitle="Reference Solution (Oracle) — trusted or brute-force solution to compare against"
                  filename={refFilename}
                  roleLabel="Expected"
                  roleTone="emerald"
                  value={referenceCode}
                  onChange={handleReferenceCodeChange}
                  language={language}
                  theme={resolvedTheme}
                />
              </div>
            </section>

            {/* Sticky Mobile Action Bar (< 768px) */}
            <div className="md:hidden shrink-0 px-4 py-2.5 border-b border-[var(--border-hairline)] bg-[var(--bg-panel)] flex items-center gap-2.5 sticky bottom-0 z-20">
              <button
                type="button"
                onClick={handleAuditOnly}
                disabled={auditing || running}
                className="flex-1 min-h-[40px] px-3 rounded-lg border border-[var(--border-hairline)] bg-[var(--bg-canvas)] text-xs font-medium text-[var(--text-primary)] inline-flex items-center justify-center gap-1.5 disabled:opacity-50"
              >
                <ShieldAlert className="w-4 h-4 text-amber-500" />
                <span>{auditing ? 'Checking...' : 'Code Check'}</span>
              </button>
              <button
                type="button"
                onClick={handleRunStress}
                disabled={running}
                className="flex-1 min-h-[40px] px-4 rounded-lg bg-orange-600 hover:bg-orange-700 dark:bg-orange-500 dark:hover:bg-orange-600 text-white text-xs font-medium inline-flex items-center justify-center gap-1.5 disabled:opacity-50"
              >
                <Play className="w-4 h-4 fill-current" />
                <span>{running ? 'Testing...' : 'Find Bugs'}</span>
              </button>
            </div>

            {/* Collapsible Custom Test Cases Panel */}
            <CustomInputsPanel
              open={customInputsOpen}
              onClose={() => setCustomInputsOpen(false)}
              cases={customInputs}
              onAdd={handleAddCustomInput}
              onChange={handleChangeCustomInput}
              onRemove={handleRemoveCustomInput}
            />

            {/* Vertical Resizer Handle (Editors ↔ Results Panel, hidden on mobile < 768px) */}
            <div
              role="separator"
              aria-orientation="horizontal"
              aria-label="Resize results panel"
              title="Drag to resize · Double-click to reset (320px)"
              onPointerDown={startVerticalDrag}
              onDoubleClick={() => {
                setResultsCollapsed(false)
                setResultsHeightPx(DEFAULT_RESULTS_HEIGHT_PX)
              }}
              className={`hidden md:flex h-1.5 w-full shrink-0 cursor-row-resize select-none touch-none items-center justify-center transition-colors group ${
                activeDrag === 'vertical'
                  ? 'bg-orange-500'
                  : 'bg-[var(--border-hairline)] hover:bg-orange-500/40 active:bg-orange-500'
              }`}
            >
              <span
                className={`h-0.5 w-10 rounded-full transition-colors ${
                  activeDrag === 'vertical'
                    ? 'bg-white'
                    : 'bg-zinc-400/70 dark:bg-zinc-500/70 group-hover:bg-white'
                }`}
              />
            </div>

            {/* Docked Resizable Results Panel */}
            <section
              style={{
                '--results-height': resultsCollapsed ? '40px' : `${resultsHeightPx}px`,
              }}
              className={`shrink-0 flex flex-col bg-[var(--bg-panel)] min-w-0 ${
                resultsCollapsed ? 'h-10' : 'min-h-[220px] md:min-h-0 md:h-[var(--results-height)]'
              }`}
            >

              {/* Results Tab Bar + Custom Inputs Toggle + Export */}
              <div className="h-10 shrink-0 px-4 sm:px-5 border-b border-[var(--border-hairline)] bg-[var(--bg-canvas)] flex items-center justify-between gap-3">
                <div className="flex items-center gap-1 h-full overflow-x-auto whitespace-nowrap">
                  {[
                    { id: 'overview', label: 'Overview', icon: Activity },
                    {
                      id: 'diff',
                      label: 'Smallest Failing Input',
                      icon: SplitSquareHorizontal,
                      badge: failure ? failure.failure_type : null,
                      badgeTone: 'rose',
                    },
                    {
                      id: 'audit',
                      label: 'Code Check',
                      icon: ShieldAlert,
                      badge: effectiveAudit?.supported ? String(warningCount) : null,
                      badgeTone: warningCount > 0 ? 'amber' : 'neutral',
                    },
                    {
                      id: 'log',
                      label: 'Execution Log',
                      icon: ListChecks,
                      badge: casesLog.length > 0 ? String(casesLog.length) : null,
                      badgeTone: 'neutral',
                    },
                    {
                      id: 'history',
                      label: 'History',
                      icon: History,
                      badge: runHistory.length > 0 ? String(runHistory.length) : null,
                      badgeTone: 'neutral',
                    },
                    {
                      id: 'runtime',
                      label: 'Runtime',
                      icon: TrendingUp,
                      badge:
                        runtimeChartData.points.length >= 2
                          ? String(runtimeChartData.points.length)
                          : null,
                      badgeTone: 'neutral',
                    },
                  ].map((tab) => {
                    const Icon = tab.icon
                    const active = activeTab === tab.id
                    return (
                      <button
                        key={tab.id}
                        type="button"
                        onClick={() => {
                          setActiveTab(tab.id)
                          if (resultsCollapsed) setResultsCollapsed(false)
                        }}
                        className={`relative h-full px-2.5 sm:px-3 inline-flex items-center gap-1.5 text-xs font-medium whitespace-nowrap transition ${
                          active
                            ? 'text-[var(--text-primary)]'
                            : 'text-[var(--text-muted)] hover:text-[var(--text-primary)]'
                        }`}
                      >
                        <Icon className="w-3.5 h-3.5 shrink-0" />
                        <span>{tab.label}</span>
                        {tab.badge && (
                          <span
                            className={`text-[10px] font-mono tabular-nums px-1.5 py-0.5 rounded ${
                              tab.badgeTone === 'rose'
                                ? 'bg-rose-500/10 text-rose-600 dark:text-rose-400'
                                : tab.badgeTone === 'amber'
                                ? 'bg-amber-500/10 text-amber-600 dark:text-amber-400'
                                : 'bg-[var(--bg-subtle)] text-[var(--text-muted)]'
                            }`}
                          >
                            {tab.badge}
                          </span>
                        )}
                        {active && (
                          <span className="absolute bottom-0 left-1.5 right-1.5 h-[2px] bg-orange-600 dark:bg-orange-500 rounded-t" />
                        )}
                      </button>
                    )
                  })}
                </div>

                <div className="flex items-center gap-2 shrink-0">
                  <button
                    type="button"
                    onClick={() => setCustomInputsOpen((o) => !o)}
                    aria-expanded={customInputsOpen}
                    title="Add manual test cases to run before automatic tests"
                    className={`inline-flex items-center gap-1.5 h-7 px-2.5 rounded-lg border text-xs font-medium transition whitespace-nowrap ${
                      customInputsOpen || activeCustomCount > 0
                        ? 'border-orange-500/25 bg-orange-500/10 dark:bg-orange-500/15 text-orange-700 dark:text-orange-300'
                        : 'border-[var(--border-hairline)] bg-[var(--bg-panel)] hover:bg-[var(--bg-subtle)] text-[var(--text-primary)]'
                    }`}
                  >
                    <FlaskConical className="w-3.5 h-3.5" />
                    <span className="hidden sm:inline">
                      {activeCustomCount > 0 ? `Custom (${activeCustomCount})` : 'Custom Inputs'}
                    </span>
                    <span className="sm:hidden">
                      {activeCustomCount > 0 ? `(${activeCustomCount})` : 'Custom'}
                    </span>
                  </button>

                  <div className="relative" ref={exportMenuRef}>
                    <button
                      type="button"
                      disabled={!hasResults}
                      onClick={() => setExportOpen((o) => !o)}
                      title="Download report as Markdown or HTML"
                      className="inline-flex items-center gap-1.5 h-7 px-2.5 rounded-lg border border-[var(--border-hairline)] bg-[var(--bg-panel)] hover:bg-[var(--bg-subtle)] text-xs font-medium text-[var(--text-primary)] disabled:opacity-40 disabled:cursor-not-allowed transition"
                    >
                      <Download className="w-3.5 h-3.5 text-[var(--text-muted)]" />
                      <span className="hidden sm:inline">Export</span>
                      <ChevronDown className="w-3 h-3 text-[var(--text-muted)]" />
                    </button>

                    {exportOpen && (
                      <div className="absolute right-0 bottom-full mb-1.5 w-44 rounded-xl border border-[var(--border-hairline)] bg-[var(--bg-panel)] py-1 z-50 shadow-md">
                        <button
                          type="button"
                          onClick={exportMarkdown}
                          className="w-full px-3 py-1.5 text-left text-xs text-[var(--text-primary)] hover:bg-[var(--bg-subtle)] flex items-center gap-2"
                        >
                          <FileText className="w-3.5 h-3.5 text-[var(--text-muted)]" />
                          Download Markdown (.md)
                        </button>
                        <button
                          type="button"
                          onClick={exportHtml}
                          className="w-full px-3 py-1.5 text-left text-xs text-[var(--text-primary)] hover:bg-[var(--bg-subtle)] flex items-center gap-2"
                        >
                          <FileText className="w-3.5 h-3.5 text-[var(--text-muted)]" />
                          Download HTML (.html)
                        </button>
                      </div>
                    )}
                  </div>

                  <button
                    type="button"
                    onClick={() => setResultsCollapsed((c) => !c)}
                    aria-label={resultsCollapsed ? 'Expand results panel' : 'Collapse results panel'}
                    title={resultsCollapsed ? 'Expand results panel' : 'Collapse results panel'}
                    className="hidden md:inline-flex items-center justify-center w-7 h-7 rounded-lg border border-[var(--border-hairline)] bg-[var(--bg-panel)] hover:bg-[var(--bg-subtle)] text-[var(--text-muted)] hover:text-[var(--text-primary)] transition"
                  >
                    {resultsCollapsed ? (
                      <ChevronUp className="w-3.5 h-3.5" />
                    ) : (
                      <ChevronDown className="w-3.5 h-3.5" />
                    )}
                  </button>
                </div>
              </div>

              {/* Results Body */}
              {!resultsCollapsed && (
                <div className="flex-1 min-h-0 min-w-0 overflow-auto p-4 sm:p-5">
                {apiError && (
                  <div className="mb-4 rounded-xl bg-rose-500/10 px-4 py-2.5 text-xs text-rose-600 dark:text-rose-400">
                    {apiError}
                  </div>
                )}

                {activeTab === 'runtime' ? (
                  <RuntimeChart
                    points={runtimeChartData.points}
                    theme={resolvedTheme}
                    fallbackMode={runtimeChartData.fallbackMode}
                  />
                ) : activeTab === 'history' ? (
                  <div className="space-y-3">
                    <div className="flex items-center justify-between gap-2">
                      <span className="text-xs font-medium text-[var(--text-muted)]">
                        Recent Runs ({runHistory.length}/10)
                      </span>
                      {runHistory.length > 0 && (
                        <button
                          type="button"
                          onClick={handleClearHistory}
                          className="inline-flex items-center gap-1 h-7 px-2.5 rounded-md text-[11px] font-medium text-[var(--text-muted)] hover:text-rose-600 dark:hover:text-rose-400 hover:bg-rose-500/10 transition"
                        >
                          <Trash2 className="w-3 h-3" />
                          <span>Clear History</span>
                        </button>
                      )}
                    </div>

                    {runHistory.length === 0 ? (
                      <div className="h-36 flex flex-col items-center justify-center text-center text-xs text-[var(--text-muted)]">
                        <Clock className="w-5 h-5 mb-2 opacity-60" />
                        <span>No runs saved yet. Click Find Bugs to start tracking results.</span>
                      </div>
                    ) : (
                      <div className="rounded-xl bg-[var(--bg-canvas)] overflow-x-auto">
                        <table className="w-full text-left border-collapse text-xs min-w-[520px]">
                          <thead className="border-b border-[var(--border-hairline)] text-[11px] text-[var(--text-muted)]">
                            <tr>
                              <th className="py-2.5 px-4 font-medium w-24">When</th>
                              <th className="py-2.5 px-4 font-medium w-20">Lang</th>
                              <th className="py-2.5 px-4 font-medium">Code / Example</th>
                              <th className="py-2.5 px-4 font-medium w-24">Verdict</th>
                              <th className="py-2.5 px-4 font-medium text-right w-24">Passed</th>
                              <th className="py-2.5 px-4 font-medium text-right w-28">Avg Time</th>
                            </tr>
                          </thead>
                          <tbody className="divide-y divide-[var(--border-hairline)]">
                            {runHistory.map((item) => (
                              <tr key={item.id} className="hover:bg-[var(--bg-subtle)] transition">
                                <td className="py-2.5 px-4 text-[11px] font-mono text-[var(--text-muted)] whitespace-nowrap">
                                  {formatRelativeTime(item.timestamp)}
                                </td>
                                <td className="py-2.5 px-4">
                                  <span className="inline-block text-[10px] font-mono px-1.5 py-0.5 rounded bg-[var(--bg-subtle)] text-[var(--text-muted)]">
                                    {item.language === 'cpp' ? 'C++17' : 'Python'}
                                  </span>
                                </td>
                                <td className="py-2.5 px-4 font-medium text-[var(--text-primary)] truncate max-w-[220px]">
                                  {item.exampleName || 'Custom Code'}
                                </td>
                                <td className="py-2.5 px-4">
                                  <span
                                    className={`inline-block text-[10px] font-mono font-semibold px-1.5 py-0.5 rounded ${statusPillClass(
                                      item.status
                                    )}`}
                                  >
                                    {shortStatusLabel(item.status)}
                                  </span>
                                </td>
                                <td className="py-2.5 px-4 text-right font-mono tabular-nums text-[var(--text-primary)]">
                                  {item.passed}/{item.total}
                                </td>
                                <td className="py-2.5 px-4 text-right font-mono tabular-nums text-[var(--text-muted)]">
                                  {Number(item.avgRuntimeMs).toFixed(1)} ms
                                </td>
                              </tr>
                            ))}
                          </tbody>
                        </table>
                      </div>
                    )}
                  </div>
                ) : !hasResults ? (
                  <div className="h-full flex flex-col items-center justify-center text-center px-3 py-4">
                    <div className="w-9 h-9 rounded-lg bg-[var(--bg-subtle)] flex items-center justify-center mb-3 text-[var(--text-muted)]">
                      <FlaskConical className="w-4 h-4" />
                    </div>
                    <p className="text-sm font-medium text-[var(--text-primary)]">
                      1. Paste your code · 2. Paste the correct code · 3. Click Find Bugs
                    </p>
                    <p className="text-xs text-[var(--text-muted)] mt-1 max-w-md">
                      Press{' '}
                      <kbd className="px-1.5 py-0.5 text-[11px] font-mono rounded bg-[var(--bg-subtle)]">
                        Ctrl+Enter
                      </kbd>{' '}
                      anytime to run, or try a ready-made demo:
                    </p>

                    {demoExamples.length > 0 && (
                      <div className="mt-4 flex flex-wrap items-center justify-center gap-2.5">
                        {demoExamples.map((ex) => (
                          <button
                            key={ex.id}
                            type="button"
                            disabled={running}
                            onClick={() => handleTryDemo(ex)}
                            className="inline-flex items-center gap-1.5 min-h-[36px] px-3.5 rounded-lg border border-[var(--border-hairline)] bg-[var(--bg-canvas)] hover:bg-[var(--bg-subtle)] hover:border-orange-500/40 text-xs font-medium text-[var(--text-primary)] disabled:opacity-50 transition"
                          >
                            <Play className="w-3 h-3 text-orange-600 dark:text-orange-400 fill-current" />
                            <span>Try a Demo: {ex.name.replace(/^\d+\s*/, '').replace(/\s*Py$/i, '')}</span>
                          </button>
                        ))}
                      </div>
                    )}
                  </div>
                ) : (
                  <>
                    {/* TAB 1: OVERVIEW */}
                    {activeTab === 'overview' && (
                      <div className="space-y-4">
                        {stressReport && (
                          <div className="rounded-xl bg-[var(--bg-canvas)] px-4 py-3.5 flex flex-wrap items-center justify-between gap-3">
                            <div className="flex items-center gap-3 min-w-0">
                              {stressReport.status === 'PASSED' ? (
                                <CheckCircle2 className="w-5 h-5 text-emerald-500 shrink-0" />
                              ) : (
                                <XCircle className="w-5 h-5 text-rose-500 shrink-0" />
                              )}
                              <div className="min-w-0">
                                <div className="text-sm font-semibold text-[var(--text-primary)]">
                                  {stressReport.status === 'PASSED'
                                    ? `All ${stressReport.executed_tests} tests passed`
                                    : failure
                                    ? failureSummarySentence
                                    : 'Execution error'}
                                </div>
                                <div className="text-xs text-[var(--text-muted)] mt-0.5 font-mono tabular-nums flex flex-wrap items-center gap-2">
                                  <span>
                                    {stressReport.passed_tests}/{stressReport.executed_tests} passed · input_type=
                                    {stressReport.strategy}
                                  </span>
                                  {lastRunComparison && (
                                    <span
                                      className={`inline-flex items-center px-2 py-0.5 rounded text-[11px] font-medium ${
                                        lastRunComparison.tone === 'improved'
                                          ? 'bg-emerald-500/15 text-emerald-700 dark:text-emerald-300'
                                          : lastRunComparison.tone === 'regressed'
                                          ? 'bg-rose-500/15 text-rose-700 dark:text-rose-300'
                                          : 'bg-[var(--bg-subtle)] text-[var(--text-muted)]'
                                      }`}
                                    >
                                      {lastRunComparison.text}
                                    </span>
                                  )}
                                </div>
                              </div>
                            </div>

                            {failure && (
                              <button
                                type="button"
                                onClick={() => setActiveTab('diff')}
                                className="inline-flex items-center gap-1.5 text-xs font-medium text-orange-700 dark:text-orange-300 hover:underline shrink-0"
                              >
                                <span>Inspect Failing Input</span>
                                <ArrowRight className="w-3.5 h-3.5" />
                              </button>
                            )}
                          </div>
                        )}

                        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4">
                          <div className="rounded-xl bg-[var(--bg-canvas)] p-4">
                            <div className="text-[11px] font-medium text-[var(--text-muted)]">Verdict</div>
                            <div className="mt-2">
                              {stressReport ? (
                                <span
                                  className={`inline-block text-xs font-mono font-semibold px-2 py-0.5 rounded ${statusPillClass(
                                    stressReport.status
                                  )}`}
                                >
                                  {stressReport.status === 'PASSED' ? 'ALL PASSED' : stressReport.status}
                                </span>
                              ) : (
                                <span className="text-xs font-mono text-[var(--text-muted)]">CODE CHECK ONLY</span>
                              )}
                            </div>
                          </div>

                          <div className="rounded-xl bg-[var(--bg-canvas)] p-4">
                            <div className="text-[11px] font-medium text-[var(--text-muted)]">Pass Rate</div>
                            <div className="mt-1.5 flex items-baseline justify-between">
                              <span className="text-lg font-semibold font-mono tabular-nums text-[var(--text-primary)]">
                                {stressReport ? `${stressReport.pass_rate.toFixed(1)}%` : '—'}
                              </span>
                              {stressReport && (
                                <span className="text-[11px] font-mono tabular-nums text-[var(--text-muted)]">
                                  {stressReport.passed_tests}/{stressReport.executed_tests}
                                </span>
                              )}
                            </div>
                            {stressReport && (
                              <div className="mt-2.5 h-1.5 w-full rounded-full bg-[var(--bg-subtle)] overflow-hidden flex">
                                <div className="h-full bg-emerald-500" style={{ width: `${passPct}%` }} />
                                <div className="h-full bg-rose-500" style={{ width: `${failPct}%` }} />
                              </div>
                            )}
                          </div>

                          <div className="rounded-xl bg-[var(--bg-canvas)] p-4">
                            <div className="text-[11px] font-medium text-[var(--text-muted)]">Speed &amp; Memory</div>
                            <div className="mt-1.5 flex items-baseline justify-between gap-2">
                              <span className="text-lg font-semibold font-mono tabular-nums text-[var(--text-primary)]">
                                {stressReport ? `${stressReport.avg_runtime_ms.toFixed(1)} ms` : '—'}
                              </span>
                              {stressReport && (
                                <span className="text-[11px] font-mono tabular-nums text-[var(--text-muted)]">
                                  max {stressReport.max_runtime_ms.toFixed(1)} ms
                                </span>
                              )}
                            </div>
                            <div className="mt-1 text-[11px] font-mono tabular-nums text-[var(--text-muted)]">
                              {stressReport
                                ? `Peak RAM: ${stressReport.max_memory_mb.toFixed(2)} MB`
                                : `Limit: ${memoryLimitMb} MB`}
                            </div>
                          </div>

                          <div className="rounded-xl bg-[var(--bg-canvas)] p-4">
                            <div className="flex items-center justify-between text-[11px] font-medium text-[var(--text-muted)]">
                              <span>Code Check</span>
                              <AlertTriangle
                                className={`w-3.5 h-3.5 ${
                                  warningCount > 0 ? 'text-amber-500' : 'text-emerald-500'
                                }`}
                              />
                            </div>
                            <div className="mt-1.5 flex items-baseline justify-between">
                              <span className="text-lg font-semibold font-mono tabular-nums text-[var(--text-primary)]">
                                {effectiveAudit ? (effectiveAudit.supported ? warningCount : 'N/A') : '—'}
                              </span>
                              {effectiveAudit?.supported && (
                                <span className="text-[11px] font-mono tabular-nums text-[var(--text-muted)]">
                                  H:{effectiveAudit.summary?.HIGH ?? 0} M:{effectiveAudit.summary?.MEDIUM ?? 0} L:
                                  {effectiveAudit.summary?.LOW ?? 0}
                                </span>
                              )}
                            </div>
                            {warningCount > 0 && (
                              <button
                                type="button"
                                onClick={() => setActiveTab('audit')}
                                className="mt-1 text-[11px] font-medium text-orange-700 dark:text-orange-300 hover:underline"
                              >
                                View {warningCount} issue{warningCount === 1 ? '' : 's'} →
                              </button>
                            )}
                          </div>
                        </div>

                        {stressReport?.error_message && (
                          <div className="rounded-xl bg-rose-500/8 p-4">
                            <div className="text-xs font-semibold text-rose-600 dark:text-rose-400 mb-1.5">
                              Could not run your code
                            </div>
                            <pre className="text-xs font-mono text-rose-700 dark:text-rose-300 whitespace-pre-wrap">
                              {stressReport.error_message}
                            </pre>
                          </div>
                        )}
                      </div>
                    )}

                    {/* TAB 2: SMALLEST FAILING INPUT */}
                    {activeTab === 'diff' && (
                      <>
                        {!failure ? (
                          <div className="h-full flex flex-col items-center justify-center text-center py-6">
                            <CheckCircle2 className="w-5 h-5 text-emerald-500 mb-2" />
                            <p className="text-xs font-medium text-[var(--text-primary)]">
                              {stressReport?.status === 'PASSED'
                                ? 'All executed tests passed — no failing input was found.'
                                : 'No failing input recorded yet.'}
                            </p>
                          </div>
                        ) : (
                          <div className="space-y-4">
                            <div className="rounded-xl bg-rose-500/8 px-4 py-3 flex flex-wrap items-center justify-between gap-3">
                              <div className="flex items-start gap-2.5">
                                <XCircle className="w-4 h-4 text-rose-500 shrink-0 mt-0.5" />
                                <div>
                                  <p className="text-xs font-semibold text-[var(--text-primary)]">
                                    {failureSummarySentence}
                                  </p>
                                  <p className="text-[11px] text-[var(--text-muted)] font-mono mt-0.5">
                                    {failure.failure_type} · Test #{failure.test_index} ({failure.test_label})
                                  </p>
                                </div>
                              </div>

                              {wasShrunk && (
                                <span className="font-mono tabular-nums text-[11px] px-2 py-0.5 rounded bg-emerald-500/12 text-emerald-600 dark:text-emerald-400">
                                  Shrunk {failure.shrink_result.original_chars} →{' '}
                                  {failure.shrink_result.minimized_chars} chars ({failure.shrink_result.reduction_pct}%
                                  smaller)
                                </span>
                              )}
                            </div>

                            {failure.target_result?.error_message && (
                              <pre className="rounded-xl bg-rose-500/8 p-3.5 text-xs font-mono text-rose-700 dark:text-rose-300 whitespace-pre-wrap">
                                {failure.target_result.error_message}
                              </pre>
                            )}

                            {!wasShrunk ? (
                              <div className="rounded-xl bg-[var(--bg-canvas)] overflow-hidden">
                                <div className="px-4 py-2 border-b border-[var(--border-hairline)] flex items-center justify-between text-[11px] font-medium text-[var(--text-muted)]">
                                  <span>Failing Input</span>
                                  <button
                                    type="button"
                                    onClick={() => navigator.clipboard?.writeText(failure.input_data || '')}
                                    className="inline-flex items-center gap-1 hover:text-[var(--text-primary)]"
                                  >
                                    <Copy className="w-3 h-3" /> Copy
                                  </button>
                                </div>
                                <pre className="p-4 text-xs font-mono text-[var(--text-primary)] max-h-36 overflow-auto">
                                  {failure.input_data || '<empty>'}
                                </pre>
                              </div>
                            ) : (
                              <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
                                <div className="rounded-xl bg-[var(--bg-canvas)] overflow-hidden">
                                  <div className="px-4 py-2 border-b border-[var(--border-hairline)] flex items-center justify-between text-[11px] font-medium text-[var(--text-muted)]">
                                    <span>Original Input</span>
                                    <button
                                      type="button"
                                      onClick={() => navigator.clipboard?.writeText(failure.input_data || '')}
                                      className="inline-flex items-center gap-1 hover:text-[var(--text-primary)]"
                                    >
                                      <Copy className="w-3 h-3" /> Copy
                                    </button>
                                  </div>
                                  <pre className="p-4 text-xs font-mono text-[var(--text-muted)] max-h-36 overflow-auto">
                                    {failure.input_data || '<empty>'}
                                  </pre>
                                </div>

                                <div className="rounded-xl bg-[var(--bg-canvas)] overflow-hidden ring-1 ring-emerald-500/25">
                                  <div className="px-4 py-2 border-b border-[var(--border-hairline)] flex items-center justify-between text-[11px] font-medium text-emerald-600 dark:text-emerald-400">
                                    <span>Smallest Failing Input (Shrunk)</span>
                                    <button
                                      type="button"
                                      onClick={() =>
                                        navigator.clipboard?.writeText(failure.shrink_result.minimized_input || '')
                                      }
                                      className="inline-flex items-center gap-1 hover:underline"
                                    >
                                      <Copy className="w-3 h-3" /> Copy
                                    </button>
                                  </div>
                                  <pre className="p-4 text-xs font-mono text-emerald-700 dark:text-emerald-300 max-h-36 overflow-auto">
                                    {failure.shrink_result.minimized_input || '<empty>'}
                                  </pre>
                                </div>
                              </div>
                            )}

                            {failure.failure_type === 'WRONG_ANSWER' &&
                              (() => {
                                const exp = wasShrunk ? failure.minimized_expected_output : failure.expected_output
                                const act = wasShrunk ? failure.minimized_actual_output : failure.actual_output
                                const diff = diffOutputs(exp, act)
                                return (
                                  <div className="rounded-xl bg-[var(--bg-canvas)] grid grid-cols-1 md:grid-cols-2 divide-y md:divide-y-0 md:divide-x divide-[var(--border-hairline)] overflow-hidden">
                                    <div>
                                      <div className="px-4 py-2 border-b border-[var(--border-hairline)] text-[11px] font-medium text-emerald-600 dark:text-emerald-400">
                                        Expected (Correct Code)
                                      </div>
                                      <div className="p-2.5 font-mono text-xs max-h-36 overflow-auto space-y-0.5">
                                        {renderDiffPanel(diff.rows, diff.expEmpty, 'expected')}
                                      </div>
                                    </div>

                                    <div>
                                      <div className="px-4 py-2 border-b border-[var(--border-hairline)] text-[11px] font-medium text-rose-600 dark:text-rose-400">
                                        Actual (Your Code)
                                      </div>
                                      <div className="p-2.5 font-mono text-xs max-h-36 overflow-auto space-y-0.5">
                                        {renderDiffPanel(diff.rows, diff.actEmpty, 'actual')}
                                      </div>
                                    </div>
                                  </div>
                                )
                              })()}
                          </div>
                        )}
                      </>
                    )}

                    {/* TAB 3: CODE CHECK */}
                    {activeTab === 'audit' && (
                      <div className="space-y-4">
                        {!effectiveAudit ? (
                          <p className="text-xs text-[var(--text-muted)]">
                            Click Code Check or Find Bugs to scan your Python code for common mistakes.
                          </p>
                        ) : !effectiveAudit.supported ? (
                          <p className="text-xs text-[var(--text-muted)]">
                            Static Code Check is Python-only and skipped for {effectiveAudit.language} code.
                          </p>
                        ) : effectiveAudit.syntax_error ? (
                          <pre className="rounded-xl bg-rose-500/8 p-4 text-xs font-mono text-rose-600 dark:text-rose-300">
                            {effectiveAudit.syntax_error}
                          </pre>
                        ) : (
                          <>
                            <div className="flex flex-wrap items-center justify-between gap-2">
                              <div className="flex items-center gap-1.5">
                                {['ALL', 'HIGH', 'MEDIUM', 'LOW'].map((sev) => (
                                  <button
                                    key={sev}
                                    type="button"
                                    onClick={() => setSeverityFilter(sev)}
                                    className={`h-6 px-2.5 rounded-md text-[11px] font-medium transition ${
                                      severityFilter === sev
                                        ? 'bg-orange-600 dark:bg-orange-500 text-white'
                                        : 'bg-[var(--bg-canvas)] text-[var(--text-muted)] hover:text-[var(--text-primary)]'
                                    }`}
                                  >
                                    {sev}
                                  </button>
                                ))}
                              </div>
                              <span className="text-[11px] text-[var(--text-muted)]">
                                Click a line number to jump in Your Code
                              </span>
                            </div>

                            {filteredWarnings.length === 0 ? (
                              <div className="flex items-center gap-2 text-xs text-emerald-600 dark:text-emerald-400 py-4">
                                <CheckCircle2 className="w-4 h-4" />
                                <span>No matching static code warnings found.</span>
                              </div>
                            ) : (
                              <div className="rounded-xl bg-[var(--bg-canvas)] overflow-x-auto">
                                <table className="w-full text-left border-collapse text-xs min-w-[540px]">
                                  <thead className="border-b border-[var(--border-hairline)] text-[11px] text-[var(--text-muted)]">
                                    <tr>
                                      <th className="py-2.5 px-4 font-medium w-20">Rule</th>
                                      <th className="py-2.5 px-4 font-medium w-24">Severity</th>
                                      <th className="py-2.5 px-4 font-medium w-24">Line</th>
                                      <th className="py-2.5 px-4 font-medium">Issue &amp; How to Fix</th>
                                    </tr>
                                  </thead>
                                  <tbody className="divide-y divide-[var(--border-hairline)]">
                                    {filteredWarnings.map((w, idx) => (
                                      <tr
                                        key={`${w.rule_id}-${w.line}-${idx}`}
                                        className="hover:bg-[var(--bg-subtle)] transition"
                                      >
                                        <td className="py-3 px-4 font-mono font-semibold text-[var(--text-primary)] align-top">
                                          {w.rule_id}
                                        </td>
                                        <td className="py-3 px-4 align-top">
                                          <span
                                            className={`inline-block text-[10px] font-semibold px-1.5 py-0.5 rounded ${severityPillClass(
                                              w.severity
                                            )}`}
                                          >
                                            {w.severity}
                                          </span>
                                        </td>
                                        <td className="py-3 px-4 align-top">
                                          <button
                                            type="button"
                                            onClick={() => jumpToLine(w.line)}
                                            className="font-mono tabular-nums text-orange-700 dark:text-orange-300 hover:underline"
                                          >
                                            L{w.line}:{w.col}
                                          </button>
                                        </td>
                                        <td className="py-3 px-4 space-y-1.5">
                                          <div className="text-[var(--text-primary)] font-medium">{w.message}</div>
                                          {w.snippet && (
                                            <code className="block font-mono text-[11px] text-[var(--text-muted)] bg-[var(--bg-panel)] px-2.5 py-1 rounded truncate max-w-2xl">
                                              {w.snippet}
                                            </code>
                                          )}
                                          <div className="text-[11px] text-[var(--text-muted)]">{w.suggestion}</div>
                                        </td>
                                      </tr>
                                    ))}
                                  </tbody>
                                </table>
                              </div>
                            )}
                          </>
                        )}
                      </div>
                    )}

                    {/* TAB 4: EXECUTION LOG */}
                    {activeTab === 'log' && (
                      <>
                        {casesLog.length === 0 ? (
                          <p className="text-xs text-[var(--text-muted)]">
                            No test runs recorded yet. Click Find Bugs to inspect individual test timings.
                          </p>
                        ) : (
                          <div className="rounded-xl bg-[var(--bg-canvas)] overflow-x-auto">
                            <table className="w-full text-left border-collapse text-xs min-w-[480px]">
                              <thead className="border-b border-[var(--border-hairline)] text-[11px] text-[var(--text-muted)]">
                                <tr>
                                  <th className="py-2.5 px-4 font-medium w-16">#</th>
                                  <th className="py-2.5 px-4 font-medium">Test Input Type</th>
                                  <th className="py-2.5 px-4 font-medium w-36">Status</th>
                                  <th className="py-2.5 px-4 font-medium text-right w-28">Runtime</th>
                                  <th className="py-2.5 px-4 font-medium text-right w-28">Memory</th>
                                </tr>
                              </thead>
                              <tbody className="divide-y divide-[var(--border-hairline)] font-mono tabular-nums">
                                {casesLog.map((c) => (
                                  <tr key={c.index} className="hover:bg-[var(--bg-subtle)]">
                                    <td className="py-2 px-4 text-[var(--text-muted)]">{c.index}</td>
                                    <td className="py-2 px-4 text-[var(--text-primary)]">
                                      <span className="inline-flex items-center gap-1.5">
                                        <span>{c.label}</span>
                                        {(c.is_custom || String(c.label).startsWith('custom#')) && (
                                          <span className="text-[9px] font-semibold px-1.5 py-0.5 rounded bg-orange-500/10 dark:bg-orange-500/15 text-orange-700 dark:text-orange-300">
                                            CUSTOM
                                          </span>
                                        )}
                                      </span>
                                    </td>
                                    <td className="py-2 px-4">
                                      <span
                                        className={`inline-block text-[10px] font-semibold px-1.5 py-0.5 rounded ${statusPillClass(
                                          c.status
                                        )}`}
                                      >
                                        {c.status}
                                      </span>
                                    </td>
                                    <td className="py-2 px-4 text-right text-[var(--text-primary)]">
                                      {Number(c.runtime_ms).toFixed(2)} ms
                                    </td>
                                    <td className="py-2 px-4 text-right text-[var(--text-muted)]">
                                      {Number(c.memory_mb).toFixed(2)} MB
                                    </td>
                                  </tr>
                                ))}
                              </tbody>
                            </table>
                          </div>
                        )}
                      </>
                    )}
                  </>
                )}
              </div>
              )}
            </section>
          </div>
        )}
      </div>

      {/* Test Settings Modal (Test Configuration Only) */}
      <SettingsModal
        open={settingsOpen}
        onClose={() => setSettingsOpen(false)}
        strategy={strategy}
        onStrategyChange={setStrategy}
        numTests={numTests}
        onNumTestsChange={setNumTests}
        timeoutMs={timeoutMs}
        onTimeoutMsChange={setTimeoutMs}
        memoryLimitMb={memoryLimitMb}
        onMemoryLimitMbChange={setMemoryLimitMb}
        seed={seed}
        onSeedChange={setSeed}
        shrink={shrink}
        onShrinkChange={setShrink}
        onResetTests={handleResetTests}
      />
    </div>
  )
}
