<div align="center">

# BreakBench

**A local-first code testing, bug-finding, and benchmarking workbench for Python, C++, and Java.**

Stress-test your solutions against a reference implementation, isolate the smallest failing input with character-level diffs, run static Python audits, and visualize runtime growth curves — all locally inside a clean, distraction-free workspace.

[![Python](https://img.shields.io/badge/Python-3.10%2B-3776AB?style=for-the-badge&logo=python&logoColor=white)](https://www.python.org/)
[![C++](https://img.shields.io/badge/C%2B%2B-17%2B-00599C?style=for-the-badge&logo=cplusplus&logoColor=white)](https://isocpp.org/)
[![Java](https://img.shields.io/badge/Java-17%2B-ED8B00?style=for-the-badge&logo=openjdk&logoColor=white)](https://openjdk.org/)
[![React](https://img.shields.io/badge/React-Vite-61DAFB?style=for-the-badge&logo=react&logoColor=black)](https://react.dev/)
[![FastAPI](https://img.shields.io/badge/FastAPI-Backend-009688?style=for-the-badge&logo=fastapi&logoColor=white)](https://fastapi.tiangolo.com/)
[![Tailwind CSS](https://img.shields.io/badge/Tailwind_CSS-UI-EA580C?style=for-the-badge&logo=tailwindcss&logoColor=white)](https://tailwindcss.com/)

<br />

<!-- Hero Screenshot (Image 1 of 7) -->
<img src="docs/screenshots/01-workbench.png" alt="BreakBench Main Workbench" width="100%" />

</div>

---

## Why BreakBench?

Manual edge-case testing is slow, and online judges rarely tell you *why* a solution broke on a massive input. **BreakBench** runs completely on your machine to compare your target code against a trusted reference implementation, shrink massive failing cases down to minimal reproducible inputs, and highlight subtle logic and performance regressions.

---

## Key Features

- **Multi-Language Execution** — Test and compare code written in **Python**, **C++**, and **Java** with unified execution tracking.
- **Automated Stress Testing & Fuzzing** — Generate structured edge cases and randomized inputs via `core/fuzzer.py` to expose hidden bugs fast.
- **Minimal Failing Input Shrinking** — Automatically reduce large failing test cases into the smallest reproducible counterexample using `core/shrinker.py`.
- **Character-Level Diff Highlighting** — Quickly spot exact mismatches between expected and actual outputs.
- **Static Python Code Audit** — Surface potential code issues and edge-case risks before execution via `core/static_audit.py`.
- **Custom Edge-Case Testing** — Add, manage, and re-run custom input scenarios directly in the workspace.
- **Run History & Report Export** — Keep track of previous runs locally (`localStorage`) and export diagnostic reports.
- **Runtime Growth Visualization** — Compare target vs. reference execution timings across scaling inputs with interactive charts.
- **Local-First Workspace** — Resizable VS Code–style split panes, CodeMirror editors, floating sidebar rail, and Light / Dark / System themes with Signal Orange (`#EA580C` / `#F97316`) branding.

---

## Screenshots

<table>
  <tr>
    <td align="center" width="50%">
      <img src="docs/screenshots/02-failing-input.png" alt="Smallest Failing Input and Diff" width="100%" /><br />
      <sub><b>Smallest Failing Input & Diff</b></sub>
    </td>
    <td align="center" width="50%">
      <img src="docs/screenshots/03-code-check.png" alt="Static Code Check" width="100%" /><br />
      <sub><b>Static Code Audit</b></sub>
    </td>
  </tr>
  <tr>
    <td align="center" width="50%">
      <img src="docs/screenshots/04-runtime-chart.png" alt="Runtime Growth Chart" width="100%" /><br />
      <sub><b>Runtime Growth Curves</b></sub>
    </td>
    <td align="center" width="50%">
      <img src="docs/screenshots/05-custom-inputs.png" alt="Custom Inputs Panel" width="100%" /><br />
      <sub><b>Custom Edge-Case Inputs</b></sub>
    </td>
  </tr>
  <tr>
    <td align="center" width="50%">
      <img src="docs/screenshots/06-history.png" alt="Run History" width="100%" /><br />
      <sub><b>Local Run History</b></sub>
    </td>
    <td align="center" width="50%">
      <img src="docs/screenshots/07-light-mode.png" alt="Light Mode and Settings" width="100%" /><br />
      <sub><b>Light Mode & Settings</b></sub>
    </td>
  </tr>
</table>

---

## Tech Stack

| Layer | Technologies |
| :--- | :--- |
| **Core Engine** | Python (`fuzzer.py`, `runner.py`, `shrinker.py`, `static_audit.py`) |
| **Backend API** | FastAPI (`api/server.py`) |
| **CLI** | Python CLI (`cli/main.py`) |
| **Frontend UI** | React, Vite, Tailwind CSS, CodeMirror |
| **Languages Supported** | Python, C++, Java |
| **Testing** | Pytest (`tests/`) |

---

## Project Structure

```text
BreakBench/
├── api/                     # FastAPI server exposing runner, fuzzing & audit endpoints
│   └── server.py
├── cli/                     # Command-line interface
│   └── main.py
├── core/                    # Verification engine
│   ├── fuzzer.py            # Automated input generation
│   ├── runner.py            # Subprocess execution & timing harness
│   ├── shrinker.py          # Counterexample minimization
│   └── static_audit.py      # Static checks for Python code
├── examples/                # Ready-to-run buggy vs. reference examples
│   ├── 01_max_subarray_py/
│   ├── 02_second_largest_py/
│   ├── 03_string_compress_py/
│   └── 04_zero_pair_cpp/
├── tests/                   # Automated unit and integration tests
│   ├── test_api_and_cli.py
│   ├── test_fuzzer.py
│   ├── test_runner.py
│   ├── test_shrinker.py
│   └── test_static_audit.py
├── web/                     # React + Vite + Tailwind CSS workbench UI
│   ├── public/
│   └── src/
│       ├── components/      # Editors, charts, modals, sidebar rail, brand logo
│       └── utils/           # Diffing, local run history, report export
├── docs/
│   └── screenshots/         # UI screenshots displayed in this README
└── pyproject.toml
