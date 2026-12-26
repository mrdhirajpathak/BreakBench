import { useEffect, useMemo, useRef, useState } from 'react'
import CodeMirror from '@uiw/react-codemirror'
import { python } from '@codemirror/lang-python'
import { cpp } from '@codemirror/lang-cpp'
import { oneDark } from '@codemirror/theme-one-dark'
import { EditorView } from '@codemirror/view'
import { Check, Copy, Upload } from 'lucide-react'

export default function CodeEditor({
  title,
  subtitle,
  filename,
  roleLabel,
  roleTone = 'neutral',
  value,
  onChange,
  language,
  onLanguageChange,
  theme,
  focusRequest,
  height = '100%',
}) {
  const [copied, setCopied] = useState(false)
  const viewRef = useRef(null)

  const lineCount = useMemo(() => (value ? value.split('\n').length : 1), [value])

  const extensions = useMemo(() => {
    const langExt = language === 'cpp' ? cpp() : python()
    return [langExt, EditorView.lineWrapping]
  }, [language])

  useEffect(() => {
    if (!focusRequest || !focusRequest.line || !viewRef.current) return
    const view = viewRef.current
    const doc = view.state.doc
    const targetLine = Math.max(1, Math.min(focusRequest.line, doc.lines))
    const lineInfo = doc.line(targetLine)
    view.dispatch({
      selection: { anchor: lineInfo.from },
      effects: EditorView.scrollIntoView(lineInfo.from, { y: 'center' }),
    })
    view.focus()
  }, [focusRequest])

  const handleCopy = async () => {
    try {
      await navigator.clipboard.writeText(value)
      setCopied(true)
      setTimeout(() => setCopied(false), 1400)
    } catch {
      // Clipboard may be unavailable in restricted contexts
    }
  }

  const handleFileUpload = async (e) => {
    const file = e.target.files?.[0]
    if (!file) return
    const text = await file.text()
    onChange(text)
    e.target.value = ''
  }

  const roleBadgeClass =
    roleTone === 'emerald'
      ? 'text-emerald-600 dark:text-emerald-400 bg-emerald-500/10'
      : 'text-orange-700 dark:text-orange-300 bg-orange-500/10 dark:bg-orange-500/15'

  return (
    <div className="flex flex-col h-full min-h-0 bg-[var(--bg-panel)]">
      {/* Clean Pane Header */}
      <div className="h-10 shrink-0 px-4 flex items-center justify-between border-b border-[var(--border-hairline)] bg-[var(--bg-panel)]">
        <div className="flex items-center gap-2 min-w-0">
          <span title={subtitle} className="text-xs font-semibold text-[var(--text-primary)] truncate">
            {title || filename}
          </span>
          <span
            title={subtitle}
            className={`text-[10px] font-medium px-1.5 py-0.5 rounded shrink-0 ${roleBadgeClass}`}
          >
            {roleLabel}
          </span>

          {onLanguageChange ? (
            <select
              aria-label="Language"
              value={language}
              onChange={(e) => onLanguageChange(e.target.value)}
              className="h-5 px-1.5 rounded bg-[var(--bg-subtle)] text-[11px] font-mono text-[var(--text-muted)] hover:text-[var(--text-primary)] focus:outline-none cursor-pointer"
            >
              <option value="python">Python 3</option>
              <option value="cpp">C++17</option>
            </select>
          ) : (
            <span className="h-5 px-1.5 inline-flex items-center rounded bg-[var(--bg-subtle)] text-[11px] font-mono text-[var(--text-muted)]">
              {language === 'cpp' ? 'C++17' : 'Python 3'}
            </span>
          )}
        </div>

        <div className="flex items-center gap-1 shrink-0">
          <span className="text-[11px] font-mono tabular-nums text-[var(--text-muted)] mr-1.5">
            {lineCount} ln
          </span>

          <button
            type="button"
            onClick={handleCopy}
            title="Copy source"
            className="inline-flex items-center gap-1 h-6 px-2 rounded text-[11px] font-medium text-[var(--text-muted)] hover:text-[var(--text-primary)] hover:bg-[var(--bg-subtle)] transition"
          >
            {copied ? <Check className="w-3 h-3 text-emerald-500" /> : <Copy className="w-3 h-3" />}
            <span>{copied ? 'Copied' : 'Copy'}</span>
          </button>

          <label
            title="Load source file"
            className="cursor-pointer inline-flex items-center gap-1 h-6 px-2 rounded text-[11px] font-medium text-[var(--text-muted)] hover:text-[var(--text-primary)] hover:bg-[var(--bg-subtle)] transition"
          >
            <Upload className="w-3 h-3" />
            <span>Load</span>
            <input
              type="file"
              accept=".py,.cpp,.cc,.cxx,.txt"
              onChange={handleFileUpload}
              className="hidden"
            />
          </label>
        </div>
      </div>

      {/* CodeMirror Surface */}
      <div className="flex-1 min-h-0 overflow-hidden">
        <CodeMirror
          value={value}
          height={height}
          theme={theme === 'dark' ? oneDark : 'light'}
          extensions={extensions}
          onChange={(val) => onChange(val)}
          onCreateEditor={(view) => {
            viewRef.current = view
          }}
          basicSetup={{
            lineNumbers: true,
            highlightActiveLineGutter: true,
            highlightActiveLine: true,
            foldGutter: true,
            bracketMatching: true,
            autocompletion: false,
            indentOnInput: true,
          }}
          className="h-full"
        />
      </div>
    </div>
  )
}
