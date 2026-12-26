"""BreakBench CLI: Typer commands, Rich reporting, and prompt_toolkit interactive REPL."""

from __future__ import annotations

import json
import shlex
import sys
import threading
import time
import webbrowser
from pathlib import Path
from typing import Optional

import typer
from prompt_toolkit import PromptSession
from prompt_toolkit.completion import WordCompleter
from prompt_toolkit.history import InMemoryHistory
from rich import box
from rich.console import Console
from rich.panel import Panel
from rich.table import Table
from rich.text import Text

from core.fuzzer import SUPPORTED_STRATEGIES
from core.runner import (
    ExecutionStatus,
    StressTestReport,
    compile_or_prepare,
    compute_output_diff,
    detect_language,
    evaluate_pair,
    run_once,
    run_stress_test,
)
from core.shrinker import shrink_counterexample
from core.static_audit import AuditReport, audit_code

app = typer.Typer(
    name="breakbench",
    help="Zero-API local stress-testing, differential fuzzing, shrinking, and AST auditing for Python & C++.",
    invoke_without_command=True,
    no_args_is_help=False,
)

console = Console()

BANNER = r"""
 ____                 _    ____                  _
| __ ) _ __ ___  __ _| | _| __ )  ___ _ __   ___| |__
|  _ \| '__/ _ \/ _` | |/ /  _ \ / _ \ '_ \ / __| '_ \
| |_) | | |  __/ (_| |   <| |_) |  __/ | | | (__| | | |
|____/|_|  \___|\__,_|_|\_\____/ \___|_| |_|\___|_| |_|
"""


def _read_source(path_str: str) -> tuple[Path, str]:
    path = Path(path_str).expanduser().resolve()
    if not path.is_file():
        raise FileNotFoundError(f"File not found: {path}")
    return path, path.read_text(encoding="utf-8")


def _severity_style(sev: str) -> str:
    return {
        "HIGH": "bold red",
        "MEDIUM": "bold yellow",
        "LOW": "cyan",
    }.get(sev.upper(), "white")


def render_audit_report(report: AuditReport, label: str = "Target") -> None:
    """Render an AST static audit report using Rich."""
    if not report.supported:
        console.print(
            Panel(
                f"Static AST audit is Python-specific; skipped for [bold]{report.language}[/bold] ({label}).",
                title="Static Audit",
                border_style="dim",
            )
        )
        return

    if report.syntax_error:
        console.print(
            Panel(
                f"[bold red]{report.syntax_error}[/bold red]",
                title=f"Static Audit — {label}",
                border_style="red",
            )
        )
        return

    if not report.warnings:
        console.print(
            Panel(
                "[bold green]0 AST warnings found.[/bold green] Clean static scan.",
                title=f"Static Audit — {label}",
                border_style="green",
            )
        )
        return

    table = Table(
        title=f"Static AST Audit — {label} ({len(report.warnings)} warning(s))",
        box=box.ROUNDED,
        show_lines=True,
    )
    table.add_column("Rule", style="bold magenta", width=7)
    table.add_column("Severity", width=9)
    table.add_column("Loc", width=8)
    table.add_column("Finding & Suggestion")

    for w in report.warnings:
        sev_txt = Text(w.severity, style=_severity_style(w.severity))
        detail = f"[bold]{w.message}[/bold]\n[dim]Code:[/dim] [cyan]{w.snippet}[/cyan]\n[dim]Fix:[/dim] {w.suggestion}"
        table.add_row(w.rule_id, sev_txt, f"L{w.line}:{w.col}", detail)

    console.print(table)


def render_stress_report(report: StressTestReport) -> None:
    """Render a full differential stress test + shrink + audit report using Rich."""
    status_color = {"PASSED": "green", "FAILED": "red", "ERROR": "red"}.get(report.status, "white")

    summary = Table(box=box.SIMPLE_HEAVY, show_header=False)
    summary.add_column("Metric", style="bold cyan")
    summary.add_column("Value")
    summary.add_row("Status", f"[bold {status_color}]{report.status}[/bold {status_color}]")
    summary.add_row("Language / Strategy", f"{report.language} / {report.strategy}")
    summary.add_row(
        "Pass Rate",
        f"{report.pass_rate:.1f}% ({report.passed_tests}/{report.executed_tests} executed of {report.total_tests} planned)",
    )
    summary.add_row("Avg / Max Runtime", f"{report.avg_runtime_ms:.2f} ms / {report.max_runtime_ms:.2f} ms")
    summary.add_row("Peak Memory", f"{report.max_memory_mb:.2f} MB")
    if report.audit_report and report.audit_report.supported:
        summary.add_row("AST Warnings", str(len(report.audit_report.warnings)))

    console.print(Panel(summary, title="BreakBench Stress Report", border_style=status_color))

    if report.error_message:
        console.print(Panel(f"[bold red]{report.error_message}[/bold red]", title="Execution Error", border_style="red"))

    if report.first_failure:
        f = report.first_failure
        fail_meta = (
            f"[bold red]{f.failure_type}[/bold red] on test #{f.test_index} ([cyan]{f.test_label}[/cyan])\n"
            f"Target status: {f.target_result.status} ({f.target_result.runtime_ms:.2f} ms, {f.target_result.peak_memory_mb:.2f} MB)\n"
            f"Reference status: {f.reference_result.status} ({f.reference_result.runtime_ms:.2f} ms)"
        )
        if f.target_result.error_message:
            fail_meta += f"\n[red]Error:[/red] {f.target_result.error_message}"
        if f.reference_result.error_message:
            fail_meta += f"\n[red]Reference Error:[/red] {f.reference_result.error_message}"
        console.print(Panel(fail_meta, title="First Counterexample", border_style="red"))

        # Original vs Shrunk side-by-side comparison
        comp = Table(title="Counterexample & Shrinking Diff", box=box.ROUNDED, show_lines=True)
        comp.add_column("Original Input", style="yellow")
        comp.add_column("Shrunk Minimal Input", style="green")

        shrunk_text = (
            f.shrink_result.minimized_input.rstrip()
            if f.shrink_result
            else f.input_data.rstrip()
        )
        comp.add_row(f.input_data.rstrip() or "<empty>", shrunk_text or "<empty>")
        console.print(comp)

        if f.shrink_result:
            sr = f.shrink_result
            console.print(
                f"[dim]Shrinker: {sr.original_chars} -> {sr.minimized_chars} chars "
                f"({sr.reduction_pct:.1f}% reduction in {sr.steps_taken} steps, {sr.evaluations} evals)[/dim]"
            )

        # Output comparison for Wrong Answer
        if f.failure_type == ExecutionStatus.WRONG_ANSWER:
            exp_out = f.minimized_expected_output if (f.shrink_result and f.shrink_result.shrunk) else f.expected_output
            act_out = f.minimized_actual_output if (f.shrink_result and f.shrink_result.shrunk) else f.actual_output
            out_tbl = Table(title="Output Mismatch (on Minimal Input)", box=box.ROUNDED)
            out_tbl.add_column("Expected (Reference)", style="green")
            out_tbl.add_column("Actual (Target)", style="red")
            out_tbl.add_row(exp_out.rstrip() or "<empty>", act_out.rstrip() or "<empty>")
            console.print(out_tbl)

    if report.audit_report:
        render_audit_report(report.audit_report)


def _open_browser_when_ready(url: str, delay_s: float = 1.0) -> None:
    def _worker() -> None:
        time.sleep(delay_s)
        try:
            webbrowser.open(url)
        except Exception:
            pass

    threading.Thread(target=_worker, daemon=True).start()


def _launch_ui_server(host: str = "127.0.0.1", port: int = 8000, open_browser: bool = True) -> None:
    import uvicorn
    from api.server import app as api_app

    url = f"http://localhost:{port}"
    console.print(f"[bold green]Starting BreakBench Web UI at[/bold green] [link={url}]{url}[/link]")
    console.print("[dim]Press Ctrl+C to stop the server.[/dim]")
    if open_browser:
        _open_browser_when_ready(url)
    uvicorn.run(api_app, host=host, port=port, log_level="warning")


def _print_repl_help() -> None:
    tbl = Table(title="BreakBench Interactive Slash Commands", box=box.ROUNDED)
    tbl.add_column("Command", style="bold cyan", width=34)
    tbl.add_column("Description")
    tbl.add_row("/load <path>", "Load target solution file (.py or .cpp)")
    tbl.add_row("/ref <path>", "Load reference solution file (.py or .cpp)")
    tbl.add_row("/fuzz [n] [timeout_ms] [strategy]", f"Run differential fuzzer (strategies: {', '.join(SUPPORTED_STRATEGIES)})")
    tbl.add_row("/shrink", "Minimize the last failing counterexample")
    tbl.add_row("/audit [path]", "Run Python AST static bug & trap scanner")
    tbl.add_row("/ui [port]", "Start FastAPI server and open Web UI (default port 8000)")
    tbl.add_row("/help", "Show this command reference")
    tbl.add_row("/exit", "Exit BreakBench REPL")
    console.print(tbl)


def _run_repl() -> None:
    console.print(Text(BANNER, style="bold cyan"))
    console.print(
        Panel(
            "Zero-API Local Stress Tester, Differential Fuzzer, Counterexample Shrinker & Python AST Auditor.\n"
            "Type [bold cyan]/help[/bold cyan] for commands or [bold cyan]/load <file>[/bold cyan] to begin.",
            border_style="cyan",
        )
    )

    state: dict[str, object] = {
        "target_path": None,
        "target_code": None,
        "target_lang": "python",
        "ref_path": None,
        "ref_code": None,
        "ref_lang": None,
        "last_report": None,
        "timeout_ms": 2000,
        "memory_mb": 256,
    }

    commands = ["/load", "/ref", "/fuzz", "/shrink", "/audit", "/ui", "/help", "/exit", "/quit"]
    completer = WordCompleter(commands, ignore_case=True)
    session: PromptSession[str] | None = None
    if sys.stdin.isatty():
        try:
            session = PromptSession(history=InMemoryHistory(), completer=completer)
        except Exception:
            session = None

    while True:
        try:
            if session is not None:
                raw = session.prompt("breakbench> ")
            else:
                raw = input("breakbench> ")
        except (EOFError, KeyboardInterrupt):
            console.print("\n[dim]Goodbye.[/dim]")
            break

        line = raw.strip()
        if not line:
            continue

        try:
            parts = shlex.split(line, posix=(sys.platform != "win32"))
        except ValueError as exc:
            console.print(f"[red]Parse error:[/red] {exc}")
            continue

        cmd = parts[0].lower()
        args = [a.strip('"').strip("'") for a in parts[1:]]

        if cmd in ("/exit", "/quit", "exit", "quit"):
            console.print("[dim]Goodbye.[/dim]")
            break

        if cmd in ("/help", "help"):
            _print_repl_help()
            continue

        if cmd == "/load":
            if not args:
                console.print("[yellow]Usage:[/yellow] /load <path>")
                continue
            try:
                p, code = _read_source(args[0])
                lang = detect_language(str(p))
                state["target_path"] = p
                state["target_code"] = code
                state["target_lang"] = lang
                state["last_report"] = None
                console.print(f"[green]Loaded target:[/green] {p} ([cyan]{lang}[/cyan], {len(code.splitlines())} lines)")
            except Exception as exc:
                console.print(f"[red]Failed to load target:[/red] {exc}")
            continue

        if cmd == "/ref":
            if not args:
                console.print("[yellow]Usage:[/yellow] /ref <path>")
                continue
            try:
                p, code = _read_source(args[0])
                lang = detect_language(str(p))
                state["ref_path"] = p
                state["ref_code"] = code
                state["ref_lang"] = lang
                state["last_report"] = None
                console.print(f"[green]Loaded reference:[/green] {p} ([cyan]{lang}[/cyan], {len(code.splitlines())} lines)")
            except Exception as exc:
                console.print(f"[red]Failed to load reference:[/red] {exc}")
            continue

        if cmd == "/audit":
            if args:
                try:
                    p, code = _read_source(args[0])
                    rep = audit_code(code, detect_language(str(p)))
                    render_audit_report(rep, label=p.name)
                except Exception as exc:
                    console.print(f"[red]Audit error:[/red] {exc}")
            elif state["target_code"] is not None:
                p = state["target_path"]
                rep = audit_code(str(state["target_code"]), str(state["target_lang"]))
                render_audit_report(rep, label=p.name if isinstance(p, Path) else "Target")
            else:
                console.print("[yellow]No target loaded. Use /load <path> or /audit <path>.[/yellow]")
            continue

        if cmd == "/fuzz":
            if state["target_code"] is None or state["ref_code"] is None:
                console.print("[yellow]Load both target (/load <file>) and reference (/ref <file>) first.[/yellow]")
                continue
            num_tests = 100
            timeout_ms = int(state["timeout_ms"])  # type: ignore[arg-type]
            strategy = "auto"
            try:
                if len(args) >= 1:
                    num_tests = int(args[0])
                if len(args) >= 2:
                    timeout_ms = int(args[1])
                if len(args) >= 3:
                    strategy = args[2]
            except ValueError:
                console.print("[yellow]Usage:[/yellow] /fuzz [num_tests] [timeout_ms] [strategy]")
                continue

            with console.status(f"[cyan]Fuzzing {num_tests} test cases (strategy={strategy})...[/cyan]"):
                report = run_stress_test(
                    target_code=str(state["target_code"]),
                    reference_code=str(state["ref_code"]),
                    language=str(state["target_lang"]),
                    ref_language=str(state["ref_lang"]) if state["ref_lang"] else None,
                    num_tests=num_tests,
                    timeout_ms=timeout_ms,
                    memory_limit_mb=int(state["memory_mb"]),  # type: ignore[arg-type]
                    strategy=strategy,
                    shrink=True,
                )
            state["last_report"] = report
            render_stress_report(report)
            continue

        if cmd == "/shrink":
            last = state.get("last_report")
            if not isinstance(last, StressTestReport) or last.first_failure is None:
                console.print("[yellow]No failing counterexample cached yet. Run /fuzz first.[/yellow]")
                continue
            failure = last.first_failure
            tgt_code = str(state["target_code"])
            ref_code = str(state["ref_code"])
            tgt_lang = str(state["target_lang"])
            r_lang = str(state["ref_lang"] or tgt_lang)
            timeout_ms = int(state["timeout_ms"])  # type: ignore[arg-type]
            mem_mb = int(state["memory_mb"])  # type: ignore[arg-type]

            t_prog, t_err = compile_or_prepare(tgt_code, tgt_lang)
            r_prog, r_err = compile_or_prepare(ref_code, r_lang)
            if t_err or r_err or t_prog is None or r_prog is None:
                console.print("[red]Unable to re-prepare programs for shrinking.[/red]")
                continue

            with t_prog, r_prog, console.status("[cyan]Shrinking counterexample...[/cyan]"):
                def _fails(cand: str) -> bool:
                    ok, ftype, _, _ = evaluate_pair(t_prog, r_prog, cand, timeout_ms, mem_mb)
                    return (not ok) and (ftype == failure.failure_type)

                sr = shrink_counterexample(failure.input_data, _fails, max_evaluations=200)
                _, _, mt, mr = evaluate_pair(t_prog, r_prog, sr.minimized_input, timeout_ms, mem_mb)

            tbl = Table(title="Manual Shrink Result", box=box.ROUNDED, show_lines=True)
            tbl.add_column("Original Input", style="yellow")
            tbl.add_column("Minimized Input", style="green")
            tbl.add_row(failure.input_data.rstrip(), sr.minimized_input.rstrip())
            console.print(tbl)
            console.print(
                f"[dim]Reduced {sr.original_chars} -> {sr.minimized_chars} chars ({sr.reduction_pct:.1f}%), "
                f"Expected: {mr.stdout.strip()!r}, Actual: {mt.stdout.strip()!r}[/dim]"
            )
            continue

        if cmd == "/ui":
            port = 8000
            if args:
                try:
                    port = int(args[0])
                except ValueError:
                    console.print("[yellow]Usage:[/yellow] /ui [port]")
                    continue
            _launch_ui_server(port=port, open_browser=True)
            continue

        console.print(f"[red]Unknown command:[/red] {cmd}. Type [cyan]/help[/cyan] for available commands.")


@app.callback()
def main(ctx: typer.Context) -> None:
    """Launch interactive REPL when invoked without a subcommand."""
    if ctx.invoked_subcommand is None:
        _run_repl()


@app.command("run")
def run_cmd(
    target: Path = typer.Argument(..., help="Path to target solution (.py or .cpp)"),
    ref: Path = typer.Option(..., "--ref", "-r", help="Path to reference solution (.py or .cpp)"),
    tests: int = typer.Option(100, "--tests", "-n", min=1, help="Number of fuzz/edge test cases"),
    timeout: int = typer.Option(2000, "--timeout", "-t", min=50, help="Per-test timeout in milliseconds"),
    memory: int = typer.Option(256, "--memory", "-m", min=16, help="Memory limit in MB"),
    strategy: str = typer.Option("auto", "--strategy", "-s", help=f"Generator strategy ({', '.join(SUPPORTED_STRATEGIES)})"),
    seed: int = typer.Option(42, "--seed", help="Deterministic PRNG seed"),
    no_shrink: bool = typer.Option(False, "--no-shrink", help="Disable counterexample shrinking"),
    json_output: bool = typer.Option(False, "--json", help="Print machine-readable JSON report"),
) -> None:
    """Run differential fuzzing, shrinking, and AST audit on TARGET vs REF."""
    if not target.is_file():
        console.print(f"[bold red]Target file not found:[/bold red] {target}")
        raise typer.Exit(code=2)
    if not ref.is_file():
        console.print(f"[bold red]Reference file not found:[/bold red] {ref}")
        raise typer.Exit(code=2)

    target_code = target.read_text(encoding="utf-8")
    ref_code = ref.read_text(encoding="utf-8")
    tgt_lang = detect_language(str(target))
    ref_lang = detect_language(str(ref))

    report = run_stress_test(
        target_code=target_code,
        reference_code=ref_code,
        language=tgt_lang,
        ref_language=ref_lang,
        num_tests=tests,
        timeout_ms=timeout,
        memory_limit_mb=memory,
        strategy=strategy,
        seed=seed,
        shrink=not no_shrink,
    )

    if json_output:
        typer.echo(json.dumps(report.to_dict(), indent=2))
    else:
        render_stress_report(report)

    if report.status != "PASSED":
        raise typer.Exit(code=1)


@app.command("audit")
def audit_cmd(
    target: Path = typer.Argument(..., help="Path to Python (or C++) source file to audit"),
    json_output: bool = typer.Option(False, "--json", help="Print machine-readable JSON report"),
) -> None:
    """Run Python AST static bug & trap scanner on TARGET."""
    if not target.is_file():
        console.print(f"[bold red]Target file not found:[/bold red] {target}")
        raise typer.Exit(code=2)

    code = target.read_text(encoding="utf-8")
    lang = detect_language(str(target))
    report = audit_code(code, lang)

    if json_output:
        typer.echo(json.dumps(report.to_dict(), indent=2))
    else:
        render_audit_report(report, label=target.name)

    if report.syntax_error:
        raise typer.Exit(code=1)


@app.command("ui")
def ui_cmd(
    host: str = typer.Option("127.0.0.1", "--host", help="Host interface to bind"),
    port: int = typer.Option(8000, "--port", "-p", help="HTTP port for FastAPI + Web UI"),
    no_browser: bool = typer.Option(False, "--no-browser", help="Do not open browser automatically"),
) -> None:
    """Start the local BreakBench FastAPI server and Web UI."""
    _launch_ui_server(host=host, port=port, open_browser=not no_browser)


if __name__ == "__main__":
    app()
