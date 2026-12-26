const STORAGE_KEY = 'breakbench_run_history_v1'
const MAX_HISTORY_ITEMS = 10

export function loadRunHistory() {
  try {
    const raw = localStorage.getItem(STORAGE_KEY)
    if (!raw) return []
    const parsed = JSON.parse(raw)
    return Array.isArray(parsed) ? parsed.slice(0, MAX_HISTORY_ITEMS) : []
  } catch {
    return []
  }
}

export function saveRunHistory(entries) {
  try {
    localStorage.setItem(STORAGE_KEY, JSON.stringify(entries.slice(0, MAX_HISTORY_ITEMS)))
  } catch {
    // Ignore storage quota or private-mode errors
  }
}

export function appendRunHistory(entry) {
  const current = loadRunHistory()
  const next = [entry, ...current].slice(0, MAX_HISTORY_ITEMS)
  saveRunHistory(next)
  return next
}

export function clearRunHistory() {
  try {
    localStorage.removeItem(STORAGE_KEY)
  } catch {
    // Ignore storage errors
  }
  return []
}

export function shortStatusLabel(status) {
  if (status === 'PASSED') return 'PASS'
  if (status === 'FAILED') return 'FAIL'
  return 'ERROR'
}

export function formatRelativeTime(timestamp) {
  const diffSec = Math.max(0, Math.floor((Date.now() - timestamp) / 1000))
  if (diffSec < 10) return 'just now'
  if (diffSec < 60) return `${diffSec}s ago`
  const diffMin = Math.floor(diffSec / 60)
  if (diffMin < 60) return `${diffMin}m ago`
  const diffHr = Math.floor(diffMin / 60)
  if (diffHr < 24) return `${diffHr}h ago`
  const diffDays = Math.floor(diffHr / 24)
  return `${diffDays}d ago`
}

export function compareRuns(currentRun, previousRun) {
  if (!currentRun || !previousRun) return null

  const prevLabel = shortStatusLabel(previousRun.status)
  const currLabel = shortStatusLabel(currentRun.status)
  const prevCount = `${previousRun.passed}/${previousRun.total}`
  const currCount = `${currentRun.passed}/${currentRun.total}`

  if (previousRun.status !== 'PASSED' && currentRun.status === 'PASSED') {
    return {
      tone: 'improved',
      text: `Previous: ${prevCount} ${prevLabel} → Now: ${currCount} ${currLabel}`,
    }
  }

  if (previousRun.status === 'PASSED' && currentRun.status !== 'PASSED') {
    return {
      tone: 'regressed',
      text: `Previous: ${prevCount} ${prevLabel} → Now: ${currCount} ${currLabel}`,
    }
  }

  if (currentRun.passRate > previousRun.passRate) {
    return {
      tone: 'improved',
      text: `Previous: ${prevCount} ${prevLabel} → Now: ${currCount} ${currLabel}`,
    }
  }

  if (currentRun.passRate < previousRun.passRate) {
    return {
      tone: 'regressed',
      text: `Previous: ${prevCount} ${prevLabel} → Now: ${currCount} ${currLabel}`,
    }
  }

  return {
    tone: 'same',
    text: `vs Previous: ${prevCount} → ${currCount}`,
  }
}
