/**
 * Lightweight zero-dependency line + prefix/suffix segment diff helper.
 * Compares expected vs actual outputs deterministically.
 */

export function normalizeLines(text) {
  if (text == null || text === '') return []
  return String(text).replace(/\r\n/g, '\n').replace(/\n$/, '').split('\n')
}

function splitDiffSegments(expLine, actLine) {
  const a = expLine ?? ''
  const b = actLine ?? ''

  if (a === b) {
    return {
      same: true,
      expected: [{ text: a, changed: false }],
      actual: [{ text: b, changed: false }],
    }
  }

  // Find longest common prefix
  let prefixLen = 0
  const minLen = Math.min(a.length, b.length)
  while (prefixLen < minLen && a[prefixLen] === b[prefixLen]) {
    prefixLen += 1
  }

  // Find longest common suffix without overlapping the prefix
  let suffixLen = 0
  const maxSuffix = minLen - prefixLen
  while (
    suffixLen < maxSuffix &&
    a[a.length - 1 - suffixLen] === b[b.length - 1 - suffixLen]
  ) {
    suffixLen += 1
  }

  const aMidEnd = a.length - suffixLen
  const bMidEnd = b.length - suffixLen

  const buildParts = (str, midEnd) => {
    const parts = []
    if (prefixLen > 0) parts.push({ text: str.slice(0, prefixLen), changed: false })
    if (midEnd > prefixLen) parts.push({ text: str.slice(prefixLen, midEnd), changed: true })
    if (suffixLen > 0) parts.push({ text: str.slice(midEnd), changed: false })
    return parts
  }

  return {
    same: false,
    expected: buildParts(a, aMidEnd),
    actual: buildParts(b, bMidEnd),
  }
}

export function diffOutputs(expectedText, actualText) {
  const expRaw = expectedText ?? ''
  const actRaw = actualText ?? ''
  const expEmpty = expRaw.replace(/\r\n/g, '\n').trim().length === 0
  const actEmpty = actRaw.replace(/\r\n/g, '\n').trim().length === 0

  const expLines = expEmpty ? [] : normalizeLines(expRaw)
  const actLines = actEmpty ? [] : normalizeLines(actRaw)
  const count = Math.max(expLines.length, actLines.length)

  const rows = []
  for (let i = 0; i < count; i += 1) {
    const expExists = i < expLines.length
    const actExists = i < actLines.length
    const expLine = expExists ? expLines[i] : ''
    const actLine = actExists ? actLines[i] : ''

    if (!expExists) {
      rows.push({
        lineNumber: i + 1,
        same: false,
        expMissing: true,
        actMissing: false,
        expected: [],
        actual: [{ text: actLine, changed: true }],
      })
    } else if (!actExists) {
      rows.push({
        lineNumber: i + 1,
        same: false,
        expMissing: false,
        actMissing: true,
        expected: [{ text: expLine, changed: true }],
        actual: [],
      })
    } else {
      const seg = splitDiffSegments(expLine, actLine)
      rows.push({
        lineNumber: i + 1,
        same: seg.same,
        expMissing: false,
        actMissing: false,
        expected: seg.expected,
        actual: seg.actual,
      })
    }
  }

  return {
    expEmpty,
    actEmpty,
    rows,
  }
}
