import { ArrowRight, Code2, Eye, Play, SlidersHorizontal, SunMoon, TerminalSquare } from 'lucide-react'

const STEPS = [
  {
    step: 'Step 1',
    title: 'Provide Your Code',
    icon: Code2,
    body: (
      <>
        Paste or upload the solution you want to verify in{' '}
        <strong className="font-semibold text-[var(--text-primary)]">Your Code (To Test)</strong>, and provide a
        trusted baseline or simpler version in{' '}
        <strong className="font-semibold text-[var(--text-primary)]">Correct Code (Expected)</strong>. Or pick a
        built-in example from the top bar to test immediately.
      </>
    ),
  },
  {
    step: 'Step 2',
    title: 'Run Verification',
    icon: Play,
    body: (
      <>
        Click <strong className="font-semibold text-[var(--text-primary)]">Code Check</strong> for an instant static
        scan of common pitfalls, or click{' '}
        <strong className="font-semibold text-[var(--text-primary)]">Find Bugs</strong> (
        <kbd className="px-1.5 py-0.5 text-[11px] font-mono rounded bg-[var(--bg-subtle)] border border-[var(--border-hairline)]">
          Ctrl+Enter
        </kbd>
        ) to execute your code against diverse boundary and stress scenarios automatically.
      </>
    ),
  },
  {
    step: 'Step 3',
    title: 'Inspect & Export',
    icon: Eye,
    body: (
      <>
        If a mismatch is found, BreakBench highlights the smallest failing input side by side with Expected vs. Actual
        output. Review the findings in one click and export a clean Markdown or HTML report.
      </>
    ),
  },
]

const TIPS = [
  {
    icon: SlidersHorizontal,
    title: 'Customize test limits',
    text: 'Open Test Settings in the top bar to adjust Input Type, test count, timeout (ms), memory limit (MB), seed, and auto-shrinking.',
  },
  {
    icon: SunMoon,
    title: 'Light, Dark, and System themes',
    text: 'Switch between Light, Dark, and System appearance from the More (≡) menu in the sidebar—your code editors automatically stay in sync.',
  },
  {
    icon: TerminalSquare,
    title: 'Python & C++ support',
    text: 'Both Python and C++ are supported out of the box via the language selector inside the editor header (C++ requires a local g++ compiler).',
  },
]

export default function HowItWorksView({ onGoWorkbench, onOpenSettings }) {
  return (
    <div className="flex-1 overflow-y-auto bg-[var(--bg-canvas)]">
      <div className="max-w-4xl mx-auto px-4 sm:px-6 py-10 sm:py-14 space-y-10">
        {/* Heading */}
        <header className="space-y-3">
          <h1 className="text-2xl sm:text-3xl font-semibold tracking-tight text-[var(--text-primary)]">
            How BreakBench Works
          </h1>
          <p className="text-base sm:text-lg text-[var(--text-muted)] leading-relaxed max-w-2xl">
            Go from untested code to verified edge cases in three simple steps.
          </p>
        </header>

        {/* 3-Step Workflow Cards */}
        <section className="grid grid-cols-1 md:grid-cols-3 gap-4">
          {STEPS.map((item) => {
            const Icon = item.icon
            return (
              <div
                key={item.step}
                className="rounded-xl border border-[var(--border-hairline)] bg-[var(--bg-panel)] p-6 flex flex-col gap-3"
              >
                <div className="flex items-center justify-between">
                  <span className="text-[11px] font-mono font-semibold uppercase tracking-wider text-orange-700 dark:text-orange-300">
                    {item.step}
                  </span>
                  <div className="w-8 h-8 rounded-lg bg-orange-500/10 dark:bg-orange-500/15 text-orange-700 dark:text-orange-300 flex items-center justify-center">
                    <Icon className="w-4 h-4" />
                  </div>
                </div>
                <h2 className="text-sm font-semibold text-[var(--text-primary)]">{item.title}</h2>
                <p className="text-xs sm:text-sm text-[var(--text-muted)] leading-relaxed">{item.body}</p>
              </div>
            )
          })}
        </section>

        {/* Quick Tips Section */}
        <section className="rounded-xl border border-[var(--border-hairline)] bg-[var(--bg-panel)] p-6 space-y-4">
          <h2 className="text-sm font-semibold text-[var(--text-primary)]">Quick Tips</h2>
          <ul className="space-y-3.5">
            {TIPS.map((tip) => {
              const Icon = tip.icon
              return (
                <li key={tip.title} className="flex items-start gap-3">
                  <div className="w-7 h-7 rounded-md bg-[var(--bg-subtle)] text-[var(--text-muted)] flex items-center justify-center shrink-0 mt-0.5">
                    <Icon className="w-3.5 h-3.5" />
                  </div>
                  <div className="space-y-0.5">
                    <div className="text-xs font-semibold text-[var(--text-primary)]">{tip.title}</div>
                    <p className="text-xs sm:text-sm text-[var(--text-muted)] leading-relaxed">{tip.text}</p>
                  </div>
                </li>
              )
            })}
          </ul>

          <div className="pt-3 flex flex-wrap items-center gap-3">
            <button
              type="button"
              onClick={onGoWorkbench}
              className="inline-flex items-center gap-2 h-9 px-4 rounded-md bg-orange-600 hover:bg-orange-700 dark:bg-orange-500 dark:hover:bg-orange-600 text-white text-xs font-medium transition"
            >
              <span>Try in Workbench</span>
              <ArrowRight className="w-3.5 h-3.5" />
            </button>
            <button
              type="button"
              onClick={onOpenSettings}
              className="inline-flex items-center gap-2 h-9 px-4 rounded-md border border-[var(--border-hairline)] bg-[var(--bg-canvas)] hover:bg-[var(--bg-subtle)] text-xs font-medium text-[var(--text-primary)] transition"
            >
              <span>Test Settings</span>
            </button>
          </div>
        </section>
      </div>
    </div>
  )
}
