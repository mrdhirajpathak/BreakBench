import { ArrowRight, CheckCircle2, Lock, Minimize2, ShieldCheck, Zap } from 'lucide-react'

const BENEFITS = [
  {
    title: '100% Local & Private',
    description:
      'Your code never leaves your workstation. No cloud uploads, no API keys, and no usage limits.',
    icon: Lock,
  },
  {
    title: 'Instant Edge-Case Discovery',
    description:
      'Uncovers silent mismatches on boundary and stress inputs that manual unit tests routinely miss.',
    icon: Zap,
  },
  {
    title: 'Minimal Failing Inputs',
    description:
      'Automatically narrows down complex failures into compact, easy-to-debug test cases so you spend minutes fixing instead of hours hunting.',
    icon: Minimize2,
  },
  {
    title: 'Actionable Code Quality Checks',
    description:
      'Flags common structural traps and risky patterns statically—with clear line numbers and practical fix suggestions.',
    icon: ShieldCheck,
  },
]

export default function AboutView({ onGoWorkbench }) {
  return (
    <div className="flex-1 overflow-y-auto bg-[var(--bg-canvas)]">
      <div className="max-w-4xl mx-auto px-4 sm:px-6 py-10 sm:py-14 space-y-10">
        {/* Hero */}
        <header className="space-y-3">
          <div className="inline-flex items-center gap-1.5 text-xs font-medium text-orange-700 dark:text-orange-300">
            <CheckCircle2 className="w-3.5 h-3.5" />
            <span>Zero-API Local Verification</span>
          </div>
          <h1 className="text-2xl sm:text-3xl font-semibold tracking-tight text-[var(--text-primary)]">
            About BreakBench
          </h1>
          <p className="text-base sm:text-lg text-[var(--text-muted)] leading-relaxed max-w-2xl">
            Precision code verification for developers who cannot afford hidden edge-case failures.
          </p>
        </header>

        {/* What BreakBench Is & Core Purpose */}
        <section className="grid grid-cols-1 md:grid-cols-2 gap-4">
          <div className="rounded-xl border border-[var(--border-hairline)] bg-[var(--bg-panel)] p-6 space-y-2.5">
            <h2 className="text-sm font-semibold text-[var(--text-primary)]">What BreakBench Is</h2>
            <p className="text-sm text-[var(--text-muted)] leading-relaxed">
              BreakBench is a zero-API, local-first software testing workbench built to catch subtle logic errors,
              runtime failures, and bad coding patterns before code reaches production or fails evaluation.
            </p>
          </div>

          <div className="rounded-xl border border-[var(--border-hairline)] bg-[var(--bg-panel)] p-6 space-y-2.5">
            <h2 className="text-sm font-semibold text-[var(--text-primary)]">Core Purpose</h2>
            <p className="text-sm text-[var(--text-muted)] leading-relaxed">
              Modern code often passes basic sample cases while silently breaking on unexpected inputs, boundary
              conditions, or scale limits. BreakBench bridges that gap by automating systematic validation on your own
              machine—with complete privacy and zero external dependencies.
            </p>
          </div>
        </section>

        {/* Key Benefits */}
        <section className="space-y-4">
          <h2 className="text-sm font-semibold text-[var(--text-primary)]">Key Benefits</h2>
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
            {BENEFITS.map((item) => {
              const Icon = item.icon
              return (
                <div
                  key={item.title}
                  className="rounded-xl border border-[var(--border-hairline)] bg-[var(--bg-panel)] p-5 space-y-2"
                >
                  <div className="w-8 h-8 rounded-lg bg-orange-500/10 dark:bg-orange-500/15 text-orange-700 dark:text-orange-300 flex items-center justify-center">
                    <Icon className="w-4 h-4" />
                  </div>
                  <h3 className="text-sm font-semibold text-[var(--text-primary)]">{item.title}</h3>
                  <p className="text-xs sm:text-sm text-[var(--text-muted)] leading-relaxed">{item.description}</p>
                </div>
              )
            })}
          </div>
        </section>

        {/* How BreakBench Is Different */}
        <section className="rounded-xl border border-[var(--border-hairline)] bg-[var(--bg-panel)] p-6 space-y-3">
          <h2 className="text-sm font-semibold text-[var(--text-primary)]">How BreakBench Is Different</h2>
          <p className="text-sm text-[var(--text-muted)] leading-relaxed">
            Unlike online judges that only report pass/fail on hidden suites, or AI code reviewers that rely on cloud
            models and probabilistic guesses, BreakBench runs deterministically on your own machine. Every result is
            reproducible, fast, and backed by concrete input/output evidence.
          </p>
          <div className="pt-2">
            <button
              type="button"
              onClick={onGoWorkbench}
              className="inline-flex items-center gap-2 h-9 px-4 rounded-md bg-orange-600 hover:bg-orange-700 dark:bg-orange-500 dark:hover:bg-orange-600 text-white text-xs font-medium transition"
            >
              <span>Open Workbench</span>
              <ArrowRight className="w-3.5 h-3.5" />
            </button>
          </div>
        </section>
      </div>
    </div>
  )
}
