# BreakBench

A zero-API, local developer tool (installable CLI + local Web UI) for stress-testing, differential fuzzing, binary-search counterexample shrinking, and statically auditing C++ and Python algorithmic code.

---

## Architecture

BreakBench keeps strict separation of concerns with a single shared core engine consumed by both the CLI and FastAPI/React Web UI:

```text
+----------------------------------+     +----------------------------------+
|         cli/main.py              |     |        api/server.py             |
| Typer + Rich + prompt_toolkit    |     | FastAPI (/api/audit, /api/run,   |
| Interactive REPL & Subcommands   |     | /api/health, static web/dist)    |
+----------------+-----------------+     +----------------+-----------------+
                 |                                        |
                 |         +--------------------+         |
                 +-------->|  web/ (React+Vite) |<--------+
                           |  Tailwind Dark UI  |         |
                           +--------------------+         |
                                                          |
                 +----------------------------------------+
                 v
+---------------------------------------------------------------------------+
|                               core/ Engine                                |
|  runner.py        Compile/execute Python & C++ with TLE & psutil MLE      |
|  fuzzer.py        Deterministic edge-case & randomized input generators   |
|  shrinker.py      Binary-search delta-debugging counterexample shrinker   |
|  static_audit.py  Python AST bug & trap scanner (BB001–BB008)             |
+---------------------------------------------------------------------------+
```

---

## Requirements

- **OS:** Windows 10/11 (PowerShell compatible), Linux, or macOS
- **Python:** 3.10+
- **C++ (optional):** `g++` or `clang++` on `PATH` (if absent, BreakBench reports `TOOLCHAIN_MISSING` cleanly without crashing)
- **Node.js:** 18+ (only needed to rebuild `web/dist`)

---

## Installation

1. **Install the Python package and `breakbench` CLI:**

```powershell
python -m pip install -e ".[dev]"
```

> **Windows Note:** If `breakbench.exe` is installed into Python's user Scripts directory and not yet on `PATH`, you can either add that `Scripts` folder to `PATH` or invoke via `python -m cli.main`.

2. **Build the React Web UI (if `web/dist` is not already built):**

```powershell
cd web
npm install
npm run build
cd ..
```

---

## CLI & Interactive REPL Usage

### 1. Interactive REPL (`breakbench` with no arguments)

```powershell
breakbench
```

Available slash commands inside the REPL:
- `/load <path>` — Load target solution (`.py` or `.cpp`)
- `/ref <path>` — Load reference/oracle solution (`.py` or `.cpp`)
- `/fuzz [n] [timeout_ms] [strategy]` — Run differential fuzzing + auto-shrinking
- `/shrink` — Minimize the cached failing counterexample
- `/audit [path]` — Run Python AST static bug & trap scanner
- `/ui [port]` — Launch the FastAPI server and open `http://localhost:8000`
- `/help` — Show command reference
- `/exit` — Exit the REPL

### 2. Differential Stress Testing (`breakbench run`)

```powershell
breakbench run examples/01_max_subarray_py/buggy.py --ref examples/01_max_subarray_py/ref.py --tests 50 --timeout 1500
```

Options:
- `--tests, -n` — Number of edge + random tests (default: `100`)
- `--timeout, -t` — Per-test timeout in milliseconds (default: `2000`)
- `--memory, -m` — Memory limit in MB (default: `256`)
- `--strategy, -s` — `auto`, `array`, `two_arrays`, `integers`, `string`, `pairs`, `matrix`, `graph`, `tree`
- `--seed` — Deterministic PRNG seed (default: `42`)
- `--no-shrink` — Skip counterexample minimization
- `--json` — Emit machine-readable JSON output

### 3. Static Python AST Audit (`breakbench audit`)

```powershell
breakbench audit examples/01_max_subarray_py/buggy.py
```

Detects:
- `BB001`: Mutable default arguments (`[]`, `{}`, `set()`)
- `BB002`: Shallow copy traps (`[:]`, `.copy()`, `copy.copy()`, `[[0] * m] * n`)
- `BB003`: Unused local variables
- `BB004`: Hardcoded constant returns
- `BB005`: Bare `except:` clauses
- `BB006`: Built-in shadowing (`list`, `dict`, `sum`, etc.)
- `BB007`: Late-binding lambda closures in loops/comprehensions
- `BB008`: Identity (`is`) comparison against literals

### 4. Local Web UI (`breakbench ui`)

```powershell
breakbench ui
```

Starts FastAPI on `http://localhost:8000` and opens the dark-mode dashboard featuring:
- Split-screen Target vs Reference code editors with line numbers & file upload
- Execution config bar (language, input strategy, test count, timeout, memory limit, seed)
- Summary cards (pass rate, avg/max runtime, peak memory, AST warning count)
- Side-by-side Original vs Shrunk Counterexample and Expected vs Actual Output diff
- Static AST audit warnings list with fix suggestions
- One-click downloadable **HTML** and **Markdown** reports

---

## Sample Failing Output

Running `breakbench run examples/01_max_subarray_py/buggy.py --ref examples/01_max_subarray_py/ref.py --tests 30 --timeout 1500`:

```text
┌───────────────────────── BreakBench Stress Report ──────────────────────────┐
│                                                                             │
│   Status                FAILED                                              │
│   Language / Strategy   python / array                                      │
│   Pass Rate             66.7% (2/3 executed of 30 planned)                  │
│   Avg / Max Runtime     40.11 ms / 45.09 ms                                 │
│   Peak Memory           10.25 MB                                            │
│   AST Warnings          4                                                   │
│                                                                             │
└─────────────────────────────────────────────────────────────────────────────┘
┌─────────────────────────── First Counterexample ────────────────────────────┐
│ WRONG_ANSWER on test #3 (edge:array#3)                                      │
│ Target status: OK (37.94 ms, 9.16 MB)                                       │
│ Reference status: OK (37.04 ms)                                             │
└─────────────────────────────────────────────────────────────────────────────┘
     Counterexample & Shrinking Diff
┌────────────────┬──────────────────────┐
│ Original Input │ Shrunk Minimal Input │
├────────────────┼──────────────────────┤
│ 1              │ 1                    │
│ -1             │ -1                   │
└────────────────┴──────────────────────┘
    Output Mismatch (on Minimal Input)
┌──────────────────────┬─────────────────┐
│ Expected (Reference) │ Actual (Target) │
├──────────────────────┼─────────────────┤
│ -1                   │ 0               │
└──────────────────────┴─────────────────┘
```

---

## Running Tests

```powershell
python -m pytest -v
```
