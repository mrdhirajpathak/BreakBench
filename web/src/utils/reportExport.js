function escapeHtml(value) {
  return String(value ?? '')
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;')
}

export function buildMarkdownReport({ stressReport, auditReport, config }) {
  const lines = []
  lines.push('# BreakBench Report')
  lines.push('')
  lines.push(`- **Generated:** ${new Date().toISOString()}`)
  lines.push(`- **Language:** ${config.language}`)
  lines.push(`- **Strategy:** ${stressReport?.strategy ?? config.strategy}`)
  lines.push(`- **Tests / Timeout / Memory:** ${config.numTests} tests | ${config.timeoutMs} ms | ${config.memoryLimitMb} MB`)
  lines.push('')

  if (stressReport) {
    lines.push('## Stress Test Summary')
    lines.push('')
    lines.push(`| Metric | Value |`)
    lines.push(`| --- | --- |`)
    lines.push(`| Status | **${stressReport.status}** |`)
    lines.push(`| Pass Rate | ${stressReport.pass_rate}% (${stressReport.passed_tests}/${stressReport.executed_tests} executed) |`)
    lines.push(`| Avg Runtime | ${stressReport.avg_runtime_ms} ms |`)
    lines.push(`| Max Runtime | ${stressReport.max_runtime_ms} ms |`)
    lines.push(`| Peak Memory | ${stressReport.max_memory_mb} MB |`)
    lines.push('')

    if (stressReport.error_message) {
      lines.push('### Execution Error')
      lines.push('```')
      lines.push(stressReport.error_message)
      lines.push('```')
      lines.push('')
    }

    if (stressReport.first_failure) {
      const f = stressReport.first_failure
      lines.push('### First Counterexample')
      lines.push(`- **Type:** ${f.failure_type} (test #${f.test_index}: \`${f.test_label}\`)`)
      if (f.shrink_result) {
        lines.push(
          `- **Shrinker:** ${f.shrink_result.original_chars} -> ${f.shrink_result.minimized_chars} chars (${f.shrink_result.reduction_pct}% reduction, ${f.shrink_result.steps_taken} steps)`
        )
      }
      lines.push('')
      lines.push('#### Original Input')
      lines.push('```text')
      lines.push(f.input_data.trimEnd())
      lines.push('```')
      lines.push('')
      lines.push('#### Shrunk Minimal Input')
      lines.push('```text')
      lines.push((f.shrink_result?.minimized_input ?? f.input_data).trimEnd())
      lines.push('```')
      lines.push('')
      if (f.failure_type === 'WRONG_ANSWER') {
        const exp = f.shrink_result?.shrunk ? f.minimized_expected_output : f.expected_output
        const act = f.shrink_result?.shrunk ? f.minimized_actual_output : f.actual_output
        lines.push('#### Expected (Reference)')
        lines.push('```text')
        lines.push((exp ?? '').trimEnd())
        lines.push('```')
        lines.push('#### Actual (Target)')
        lines.push('```text')
        lines.push((act ?? '').trimEnd())
        lines.push('```')
        lines.push('')
      }
    }
  }

  const effectiveAudit = auditReport ?? stressReport?.audit_report
  if (effectiveAudit) {
    lines.push('## Python AST Static Audit')
    lines.push('')
    if (!effectiveAudit.supported) {
      lines.push(`_Skipped for ${effectiveAudit.language}._`)
    } else if (effectiveAudit.syntax_error) {
      lines.push(`**SyntaxError:** \`${effectiveAudit.syntax_error}\``)
    } else if (effectiveAudit.warnings.length === 0) {
      lines.push('0 AST warnings detected.')
    } else {
      lines.push(`| Rule | Severity | Location | Message | Suggestion |`)
      lines.push(`| --- | --- | --- | --- | --- |`)
      for (const w of effectiveAudit.warnings) {
        lines.push(
          `| ${w.rule_id} | ${w.severity} | L${w.line}:${w.col} | ${w.message.replace(/\|/g, '\\|')} | ${w.suggestion.replace(/\|/g, '\\|')} |`
        )
      }
    }
  }

  return lines.join('\n')
}

export function buildHtmlReport({ stressReport, auditReport, config }) {
  const effectiveAudit = auditReport ?? stressReport?.audit_report
  const f = stressReport?.first_failure
  const warnings = effectiveAudit?.warnings ?? []

  return `<!doctype html>
<html lang="en">
<head>
  <meta charset="utf-8" />
  <title>BreakBench Report</title>
  <style>
    body { font-family: ui-sans-serif, system-ui, sans-serif; background: #020617; color: #e2e8f0; margin: 2rem auto; max-width: 980px; padding: 0 1rem; }
    h1, h2, h3 { color: #f8fafc; }
    .cards { display: grid; grid-template-columns: repeat(auto-fit, minmax(180px, 1fr)); gap: 1rem; margin: 1rem 0 1.5rem; }
    .card { background: #0f172a; border: 1px solid #1e293b; border-radius: 8px; padding: 1rem; }
    .label { font-size: 0.75rem; color: #94a3b8; text-transform: uppercase; }
    .val { font-size: 1.4rem; font-weight: 700; margin-top: 0.25rem; }
    .grid2 { display: grid; grid-template-columns: 1fr 1fr; gap: 1rem; }
    pre { background: #0f172a; border: 1px solid #1e293b; border-radius: 8px; padding: 0.85rem; overflow-x: auto; font-family: Consolas, monospace; font-size: 0.85rem; }
    table { width: 100%; border-collapse: collapse; margin-top: 0.75rem; background: #0f172a; }
    th, td { border: 1px solid #1e293b; padding: 0.6rem; text-align: left; font-size: 0.85rem; }
    th { background: #1e293b; color: #cbd5e1; }
    .pass { color: #4ade80; }
    .fail { color: #f87171; }
  </style>
</head>
<body>
  <h1>BreakBench Report</h1>
  <p>Language: <strong>${escapeHtml(config.language)}</strong> | Strategy: <strong>${escapeHtml(stressReport?.strategy ?? config.strategy)}</strong> | Generated: ${escapeHtml(new Date().toISOString())}</p>

  ${stressReport ? `
  <div class="cards">
    <div class="card"><div class="label">Status</div><div class="val ${stressReport.status === 'PASSED' ? 'pass' : 'fail'}">${escapeHtml(stressReport.status)}</div></div>
    <div class="card"><div class="label">Pass Rate</div><div class="val">${escapeHtml(stressReport.pass_rate)}% (${stressReport.passed_tests}/${stressReport.executed_tests})</div></div>
    <div class="card"><div class="label">Avg / Max Runtime</div><div class="val">${stressReport.avg_runtime_ms} / ${stressReport.max_runtime_ms} ms</div></div>
    <div class="card"><div class="label">Peak Memory</div><div class="val">${stressReport.max_memory_mb} MB</div></div>
  </div>` : ''}

  ${stressReport?.error_message ? `<h2>Execution Error</h2><pre>${escapeHtml(stressReport.error_message)}</pre>` : ''}

  ${f ? `
  <h2>Counterexample (${escapeHtml(f.failure_type)} on #${f.test_index})</h2>
  <div class="grid2">
    <div><h3>Original Input</h3><pre>${escapeHtml(f.input_data)}</pre></div>
    <div><h3>Shrunk Minimal Input</h3><pre>${escapeHtml(f.shrink_result?.minimized_input ?? f.input_data)}</pre></div>
  </div>
  ${f.failure_type === 'WRONG_ANSWER' ? `
  <div class="grid2">
    <div><h3>Expected (Reference)</h3><pre>${escapeHtml(f.shrink_result?.shrunk ? f.minimized_expected_output : f.expected_output)}</pre></div>
    <div><h3>Actual (Target)</h3><pre>${escapeHtml(f.shrink_result?.shrunk ? f.minimized_actual_output : f.actual_output)}</pre></div>
  </div>` : ''}
  ` : ''}

  <h2>Static AST Audit (${warnings.length} warnings)</h2>
  ${warnings.length === 0 ? '<p>No AST warnings reported.</p>' : `
  <table>
    <thead><tr><th>Rule</th><th>Severity</th><th>Loc</th><th>Message</th><th>Suggestion</th></tr></thead>
    <tbody>
      ${warnings.map((w) => `<tr><td>${escapeHtml(w.rule_id)}</td><td>${escapeHtml(w.severity)}</td><td>L${w.line}:${w.col}</td><td>${escapeHtml(w.message)}</td><td>${escapeHtml(w.suggestion)}</td></tr>`).join('')}
    </tbody>
  </table>`}
</body>
</html>`
}

export function triggerDownload(filename, content, mimeType) {
  const blob = new Blob([content], { type: mimeType })
  const url = URL.createObjectURL(blob)
  const a = document.createElement('a')
  a.href = url
  a.download = filename
  document.body.appendChild(a)
  a.click()
  document.body.removeChild(a)
  URL.revokeObjectURL(url)
}
