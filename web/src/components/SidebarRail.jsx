import { useEffect, useRef, useState } from 'react'
import {
  BookOpen,
  Check,
  Code2,
  Download,
  FileText,
  Info,
  Layers,
  Menu,
  Monitor,
  Moon,
  RotateCcw,
  ShieldCheck,
  Sun,
} from 'lucide-react'
import BrandLogo from './BrandLogo.jsx'

export default function SidebarRail({
  activePage,
  activeTab,
  onSelectPage,
  onSelectAudit,
  examples,
  selectedExample,
  onSelectExample,
  themeMode,
  onThemeModeChange,
  hasResults,
  onExportMarkdown,
  onExportHtml,
  onResetDefaults,
}) {
  const [openMenu, setOpenMenu] = useState(null) // null | 'examples' | 'more'
  const railRef = useRef(null)

  useEffect(() => {
    const onDocClick = (e) => {
      if (railRef.current && !railRef.current.contains(e.target)) {
        setOpenMenu(null)
      }
    }
    const onEsc = (e) => {
      if (e.key === 'Escape') {
        setOpenMenu(null)
      }
    }
    document.addEventListener('mousedown', onDocClick)
    window.addEventListener('keydown', onEsc)
    return () => {
      document.removeEventListener('mousedown', onDocClick)
      window.removeEventListener('keydown', onEsc)
    }
  }, [])

  const isWorkbenchActive = activePage === 'workbench' && activeTab !== 'audit'
  const isAuditActive = activePage === 'workbench' && activeTab === 'audit'

  const itemBase =
    'w-full py-2 px-1 rounded-xl flex flex-col items-center justify-center gap-1 transition select-none focus:outline-none'
  const activeItemClass =
    'bg-zinc-100 dark:bg-zinc-800 text-zinc-950 dark:text-white shadow-xs'
  const inactiveItemClass =
    'text-zinc-500 dark:text-zinc-400 hover:text-zinc-900 dark:hover:text-zinc-100 hover:bg-zinc-100/70 dark:hover:bg-zinc-800/50'

  return (
    <aside
      ref={railRef}
      aria-label="Primary sidebar navigation"
      className="hidden md:flex sticky top-3 h-[calc(100vh-1.5rem)] w-[72px] shrink-0 my-3 ml-3 rounded-2xl bg-white/95 dark:bg-[#111113]/95 backdrop-blur border border-zinc-200 dark:border-zinc-800 shadow-sm dark:shadow-[0_0_0_1px_rgba(255,255,255,0.03)] flex-col items-center justify-between py-3 px-1.5 z-40"
    >
      {/* Top + Nav Items */}
      <div className="w-full flex flex-col items-center gap-1.5">
        {/* Top Slot: BrandLogo */}
        <button
          type="button"
          onClick={() => {
            setOpenMenu(null)
            onSelectPage('workbench')
          }}
          title="BreakBench — Return to Workbench"
          className="mb-2 p-1.5 rounded-xl hover:bg-zinc-100 dark:hover:bg-zinc-800/60 transition focus:outline-none"
        >
          <BrandLogo className="w-8 h-8" />
        </button>

        {/* 1. Workbench */}
        <button
          type="button"
          onClick={() => {
            setOpenMenu(null)
            onSelectPage('workbench')
          }}
          className={`${itemBase} ${isWorkbenchActive ? activeItemClass : inactiveItemClass}`}
        >
          <Code2 className="w-[18px] h-[18px]" />
          <span className="text-[10px] font-medium leading-none tracking-tight">Workbench</span>
        </button>

        {/* 2. Examples (Floating Popover) */}
        <div className="relative w-full">
          <button
            type="button"
            aria-expanded={openMenu === 'examples'}
            onClick={() => setOpenMenu((m) => (m === 'examples' ? null : 'examples'))}
            className={`${itemBase} ${openMenu === 'examples' ? activeItemClass : inactiveItemClass}`}
          >
            <Layers className="w-[18px] h-[18px]" />
            <span className="text-[10px] font-medium leading-none tracking-tight">Examples</span>
          </button>

          {openMenu === 'examples' && (
            <div className="absolute left-[calc(100%+12px)] top-0 w-64 rounded-2xl border border-zinc-200 dark:border-zinc-800 bg-white dark:bg-[#111113] shadow-lg p-1.5 z-50">
              <div className="px-2.5 py-1.5 text-[10px] font-semibold uppercase tracking-wider text-zinc-500 dark:text-zinc-400">
                Sample Problems
              </div>
              {examples.length === 0 ? (
                <div className="px-2.5 py-2 text-xs text-zinc-500 dark:text-zinc-400">
                  No examples available.
                </div>
              ) : (
                <div className="space-y-0.5">
                  {examples.map((ex) => {
                    const selected = selectedExample === ex.id
                    return (
                      <button
                        key={ex.id}
                        type="button"
                        onClick={() => {
                          onSelectExample(ex.id)
                          setOpenMenu(null)
                        }}
                        className={`w-full px-2.5 py-2 rounded-xl text-left text-xs flex items-center justify-between gap-2 transition ${
                          selected
                            ? 'bg-zinc-100 dark:bg-zinc-800 text-zinc-950 dark:text-white font-medium'
                            : 'text-zinc-700 dark:text-zinc-300 hover:bg-zinc-100/70 dark:hover:bg-zinc-800/60'
                        }`}
                      >
                        <div className="min-w-0">
                          <div className="truncate">{ex.name.replace(/^\d+\s*/, '')}</div>
                          <div className="text-[10px] font-mono text-zinc-500 dark:text-zinc-400">
                            {ex.language === 'cpp' ? 'C++17' : 'Python 3'}
                          </div>
                        </div>
                        {selected && <Check className="w-3.5 h-3.5 text-orange-600 dark:text-orange-400 shrink-0" />}
                      </button>
                    )
                  })}
                </div>
              )}
            </div>
          )}
        </div>

        {/* 3. Audit */}
        <button
          type="button"
          onClick={() => {
            setOpenMenu(null)
            onSelectAudit()
          }}
          className={`${itemBase} ${isAuditActive ? activeItemClass : inactiveItemClass}`}
        >
          <ShieldCheck className="w-[18px] h-[18px]" />
          <span className="text-[10px] font-medium leading-none tracking-tight">Audit</span>
        </button>

        {/* Subtle Horizontal Divider */}
        <div className="w-8 h-px bg-zinc-200 dark:bg-zinc-800 my-1.5" />

        {/* 4. Guide */}
        <button
          type="button"
          onClick={() => {
            setOpenMenu(null)
            onSelectPage('how-it-works')
          }}
          className={`${itemBase} ${activePage === 'how-it-works' ? activeItemClass : inactiveItemClass}`}
        >
          <BookOpen className="w-[18px] h-[18px]" />
          <span className="text-[10px] font-medium leading-none tracking-tight">Guide</span>
        </button>

        {/* 5. About */}
        <button
          type="button"
          onClick={() => {
            setOpenMenu(null)
            onSelectPage('about')
          }}
          className={`${itemBase} ${activePage === 'about' ? activeItemClass : inactiveItemClass}`}
        >
          <Info className="w-[18px] h-[18px]" />
          <span className="text-[10px] font-medium leading-none tracking-tight">About</span>
        </button>
      </div>

      {/* Bottom Pinned Slot: More (≡) */}
      <div className="relative w-full">
        <button
          type="button"
          aria-expanded={openMenu === 'more'}
          onClick={() => setOpenMenu((m) => (m === 'more' ? null : 'more'))}
          className={`${itemBase} ${openMenu === 'more' ? activeItemClass : inactiveItemClass}`}
        >
          <Menu className="w-[18px] h-[18px]" />
          <span className="text-[10px] font-medium leading-none tracking-tight">More</span>
        </button>

        {openMenu === 'more' && (
          <div className="absolute left-[calc(100%+12px)] bottom-0 w-64 rounded-2xl border border-zinc-200 dark:border-zinc-800 bg-white dark:bg-[#111113] shadow-lg p-3 z-50 space-y-3">
            {/* Appearance Segmented Toggle */}
            <div className="space-y-1.5">
              <div className="text-[10px] font-semibold uppercase tracking-wider text-zinc-500 dark:text-zinc-400">
                Appearance
              </div>
              <div className="grid grid-cols-3 gap-1 p-1 rounded-xl border border-zinc-200 dark:border-zinc-800 bg-zinc-50 dark:bg-[#09090b]">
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
                      onClick={() => onThemeModeChange(opt.id)}
                      className={`h-7 rounded-lg inline-flex items-center justify-center gap-1 text-[11px] font-medium transition ${
                        active
                          ? 'bg-white dark:bg-zinc-800 text-zinc-950 dark:text-white shadow-sm border border-zinc-200 dark:border-zinc-700'
                          : 'text-zinc-500 dark:text-zinc-400 hover:text-zinc-900 dark:hover:text-zinc-100'
                      }`}
                    >
                      <Icon className="w-3 h-3" />
                      <span>{opt.label}</span>
                    </button>
                  )
                })}
              </div>
            </div>

            {/* Export Report Actions */}
            <div className="space-y-1 pt-2 border-t border-zinc-200 dark:border-zinc-800">
              <div className="flex items-center gap-1.5 px-1 text-[10px] font-semibold uppercase tracking-wider text-zinc-500 dark:text-zinc-400 mb-1">
                <Download className="w-3 h-3" />
                <span>Export Report</span>
              </div>
              <button
                type="button"
                disabled={!hasResults}
                onClick={() => {
                  onExportMarkdown()
                  setOpenMenu(null)
                }}
                className="w-full px-2.5 py-1.5 rounded-xl text-left text-xs text-zinc-700 dark:text-zinc-300 hover:bg-zinc-100 dark:hover:bg-zinc-800 disabled:opacity-40 disabled:cursor-not-allowed flex items-center gap-2 transition"
              >
                <FileText className="w-3.5 h-3.5 text-zinc-400" />
                <span>Download Markdown (.md)</span>
              </button>
              <button
                type="button"
                disabled={!hasResults}
                onClick={() => {
                  onExportHtml()
                  setOpenMenu(null)
                }}
                className="w-full px-2.5 py-1.5 rounded-xl text-left text-xs text-zinc-700 dark:text-zinc-300 hover:bg-zinc-100 dark:hover:bg-zinc-800 disabled:opacity-40 disabled:cursor-not-allowed flex items-center gap-2 transition"
              >
                <FileText className="w-3.5 h-3.5 text-zinc-400" />
                <span>Download HTML (.html)</span>
              </button>
            </div>

            {/* Reset to Defaults */}
            <div className="pt-2 border-t border-zinc-200 dark:border-zinc-800">
              <button
                type="button"
                onClick={() => {
                  onResetDefaults()
                  setOpenMenu(null)
                }}
                className="w-full px-2.5 py-1.5 rounded-xl text-left text-xs text-zinc-600 dark:text-zinc-400 hover:text-zinc-950 dark:hover:text-white hover:bg-zinc-100 dark:hover:bg-zinc-800 flex items-center gap-2 transition"
              >
                <RotateCcw className="w-3.5 h-3.5" />
                <span>Reset to Defaults</span>
              </button>
            </div>
          </div>
        )}
      </div>
    </aside>
  )
}
