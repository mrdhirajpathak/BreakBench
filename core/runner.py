"""Subprocess compiler/runner with strict timeout (TLE) & memory limit (MLE)."""

from __future__ import annotations

import ast
import difflib
import os
import shutil
import subprocess
import sys
import tempfile
import threading
import time
from dataclasses import asdict, dataclass, field
from pathlib import Path
from typing import Any

from core.fuzzer import FuzzConfig, generate_test_cases, infer_strategy_from_code
from core.shrinker import ShrinkResult, shrink_counterexample
from core.static_audit import AuditReport, audit_code

try:
    import psutil
except ImportError:  # pragma: no cover - psutil is installed, fallback kept for safety
    psutil = None  # type: ignore[assignment]

if os.name != "nt":  # pragma: no cover - Windows primary target
    try:
        import resource as _unix_resource
    except ImportError:
        _unix_resource = None
else:
    _unix_resource = None


class ExecutionStatus:
    """Deterministic execution status codes."""

    OK = "OK"
    SYNTAX_ERROR = "SYNTAX_ERROR"
    COMPILATION_ERROR = "COMPILATION_ERROR"
    TOOLCHAIN_MISSING = "TOOLCHAIN_MISSING"
    TLE = "TLE"
    MLE = "MLE"
    RUNTIME_ERROR = "RUNTIME_ERROR"
    WRONG_ANSWER = "WRONG_ANSWER"
    REFERENCE_ERROR = "REFERENCE_ERROR"


@dataclass
class RunResult:
    """Result of compiling/preparing or executing a single program."""

    status: str
    stdout: str = ""
    stderr: str = ""
    returncode: int | None = None
    runtime_ms: float = 0.0
    peak_memory_mb: float = 0.0
    error_message: str = ""

    def to_dict(self) -> dict[str, Any]:
        return asdict(self)


@dataclass
class CompiledProgram:
    """Prepared Python script or compiled C++ binary ready for repeated execution."""

    language: str
    executable_cmd: list[str]
    source_path: Path
    work_dir: Path
    _temp_dir: tempfile.TemporaryDirectory[str] | None = field(default=None, repr=False)

    def cleanup(self) -> None:
        if self._temp_dir is not None:
            try:
                self._temp_dir.cleanup()
            except OSError:
                pass
            self._temp_dir = None

    def __enter__(self) -> CompiledProgram:
        return self

    def __exit__(self, exc_type: Any, exc: Any, tb: Any) -> None:
        self.cleanup()


@dataclass
class FailureDetail:
    """Detailed information on the first failing test case and optional shrink."""

    test_index: int
    test_label: str
    failure_type: str
    input_data: str
    expected_output: str
    actual_output: str
    diff: str
    target_result: RunResult
    reference_result: RunResult
    shrink_result: ShrinkResult | None = None
    minimized_expected_output: str = ""
    minimized_actual_output: str = ""
    minimized_diff: str = ""

    def to_dict(self) -> dict[str, Any]:
        data = {
            "test_index": self.test_index,
            "test_label": self.test_label,
            "failure_type": self.failure_type,
            "input_data": self.input_data,
            "expected_output": self.expected_output,
            "actual_output": self.actual_output,
            "diff": self.diff,
            "target_result": self.target_result.to_dict(),
            "reference_result": self.reference_result.to_dict(),
            "shrink_result": self.shrink_result.to_dict() if self.shrink_result else None,
            "minimized_expected_output": self.minimized_expected_output,
            "minimized_actual_output": self.minimized_actual_output,
            "minimized_diff": self.minimized_diff,
        }
        return data


@dataclass
class StressTestReport:
    """Aggregated report for a differential fuzz + shrink + audit session."""

    language: str
    strategy: str
    status: str  # PASSED | FAILED | ERROR
    total_tests: int
    executed_tests: int
    passed_tests: int
    failed_tests: int
    pass_rate: float
    avg_runtime_ms: float
    max_runtime_ms: float
    max_memory_mb: float
    error_message: str = ""
    first_failure: FailureDetail | None = None
    audit_report: AuditReport | None = None
    cases_summary: list[dict[str, Any]] = field(default_factory=list)
    custom_inputs_count: int = 0
    benchmark_points: list[dict[str, Any]] = field(default_factory=list)

    def to_dict(self) -> dict[str, Any]:
        return {
            "language": self.language,
            "strategy": self.strategy,
            "status": self.status,
            "total_tests": self.total_tests,
            "executed_tests": self.executed_tests,
            "passed_tests": self.passed_tests,
            "failed_tests": self.failed_tests,
            "pass_rate": self.pass_rate,
            "avg_runtime_ms": self.avg_runtime_ms,
            "max_runtime_ms": self.max_runtime_ms,
            "max_memory_mb": self.max_memory_mb,
            "error_message": self.error_message,
            "first_failure": self.first_failure.to_dict() if self.first_failure else None,
            "audit_report": self.audit_report.to_dict() if self.audit_report else None,
            "cases_summary": self.cases_summary,
            "custom_inputs_count": self.custom_inputs_count,
            "benchmark_points": self.benchmark_points,
        }


def detect_language(path_or_code: str, hint: str | None = None) -> str:
    """Detect whether target/reference is 'python' or 'cpp'."""
    if hint:
        h = hint.lower().strip()
        if h in ("py", "python"):
            return "python"
        if h in ("cpp", "c++", "cc", "cxx"):
            return "cpp"
    lower = path_or_code.lower().strip()
    if lower.endswith((".cpp", ".cc", ".cxx", ".hpp", ".h")):
        return "cpp"
    if lower.endswith(".py"):
        return "python"
    if "#include" in path_or_code or "int main(" in path_or_code:
        return "cpp"
    return "python"


def find_cpp_compiler() -> str | None:
    """Return path to g++ (or clang++) if installed, else None."""
    return shutil.which("g++") or shutil.which("clang++")


def normalize_output(text: str) -> str:
    """Normalize stdout for competitive-programming style comparison."""
    lines = [line.rstrip() for line in text.replace("\r\n", "\n").rstrip().splitlines()]
    return "\n".join(lines)


def outputs_match(actual: str, expected: str) -> bool:
    """Return True if normalized outputs match."""
    return normalize_output(actual) == normalize_output(expected)


def compute_output_diff(expected: str, actual: str) -> str:
    """Produce a readable unified diff between expected and actual outputs."""
    exp_lines = normalize_output(expected).splitlines(keepends=True)
    act_lines = normalize_output(actual).splitlines(keepends=True)
    diff = difflib.unified_diff(
        exp_lines,
        act_lines,
        fromfile="expected (reference)",
        tofile="actual (target)",
    )
    return "".join(diff)


def _kill_process_tree(pid: int, proc: subprocess.Popen[str]) -> None:
    """Terminate a process and all its child processes cleanly on Windows/POSIX."""
    if psutil is not None:
        try:
            parent = psutil.Process(pid)
            children = parent.children(recursive=True)
            for child in children:
                try:
                    child.kill()
                except psutil.Error:
                    pass
            try:
                parent.kill()
            except psutil.Error:
                pass
            return
        except psutil.Error:
            pass
    try:
        proc.kill()
    except OSError:
        pass


def compile_or_prepare(
    code: str,
    language: str,
    compile_timeout_s: float = 15.0,
) -> tuple[CompiledProgram | None, RunResult | None]:
    """Validate syntax (Python) or compile (C++) into an isolated temp directory."""
    lang = detect_language(code, language)
    temp_dir = tempfile.TemporaryDirectory(prefix="breakbench_")
    work_dir = Path(temp_dir.name)

    if lang == "python":
        try:
            ast.parse(code)
            compile(code, "<target>", "exec")
        except SyntaxError as exc:
            temp_dir.cleanup()
            msg = f"SyntaxError at line {exc.lineno}, col {exc.offset}: {exc.msg}"
            return None, RunResult(
                status=ExecutionStatus.SYNTAX_ERROR,
                stderr=msg,
                error_message=msg,
            )

        src = work_dir / "solution.py"
        src.write_text(code, encoding="utf-8")
        return (
            CompiledProgram(
                language="python",
                executable_cmd=[sys.executable, "-I", str(src)],
                source_path=src,
                work_dir=work_dir,
                _temp_dir=temp_dir,
            ),
            None,
        )

    # C++ compilation
    compiler = find_cpp_compiler()
    if compiler is None:
        temp_dir.cleanup()
        msg = (
            "C++ compiler (g++ / clang++) not found on PATH. "
            "Install MinGW-w64 / MSYS2 g++ or switch language to Python."
        )
        return None, RunResult(
            status=ExecutionStatus.TOOLCHAIN_MISSING,
            stderr=msg,
            error_message=msg,
        )

    src = work_dir / "solution.cpp"
    exe_name = "solution.exe" if os.name == "nt" else "solution"
    exe_path = work_dir / exe_name
    src.write_text(code, encoding="utf-8")

    try:
        comp = subprocess.run(
            [compiler, "-O2", "-std=c++17", str(src), "-o", str(exe_path)],
            capture_output=True,
            text=True,
            timeout=compile_timeout_s,
            cwd=str(work_dir),
        )
    except subprocess.TimeoutExpired:
        temp_dir.cleanup()
        msg = f"C++ compilation timed out after {compile_timeout_s}s."
        return None, RunResult(
            status=ExecutionStatus.COMPILATION_ERROR,
            stderr=msg,
            error_message=msg,
        )
    except OSError as exc:
        temp_dir.cleanup()
        msg = f"Failed to invoke C++ compiler '{compiler}': {exc}"
        return None, RunResult(
            status=ExecutionStatus.COMPILATION_ERROR,
            stderr=msg,
            error_message=msg,
        )

    if comp.returncode != 0:
        temp_dir.cleanup()
        err = (comp.stderr or comp.stdout or "Unknown C++ compilation error").strip()
        return None, RunResult(
            status=ExecutionStatus.COMPILATION_ERROR,
            stderr=err,
            returncode=comp.returncode,
            error_message=err,
        )

    return (
        CompiledProgram(
            language="cpp",
            executable_cmd=[str(exe_path)],
            source_path=src,
            work_dir=work_dir,
            _temp_dir=temp_dir,
        ),
        None,
    )


def execute_program(
    program: CompiledProgram,
    stdin_data: str,
    timeout_ms: int = 2000,
    memory_limit_mb: int = 256,
) -> RunResult:
    """Execute a prepared program with strict timeout (TLE) and memory monitoring (MLE)."""
    timeout_s = max(0.05, timeout_ms / 1000.0)
    preexec_fn = None
    if os.name != "nt" and _unix_resource is not None and psutil is None and memory_limit_mb > 0:
        limit_bytes = memory_limit_mb * 1024 * 1024

        def _set_unix_mem_limit() -> None:  # pragma: no cover
            _unix_resource.setrlimit(_unix_resource.RLIMIT_AS, (limit_bytes, limit_bytes))

        preexec_fn = _set_unix_mem_limit

    start = time.perf_counter()
    try:
        proc = subprocess.Popen(
            program.executable_cmd,
            stdin=subprocess.PIPE,
            stdout=subprocess.PIPE,
            stderr=subprocess.PIPE,
            text=True,
            cwd=str(program.work_dir),
            preexec_fn=preexec_fn,
        )
    except OSError as exc:
        return RunResult(
            status=ExecutionStatus.RUNTIME_ERROR,
            error_message=f"Failed to start process: {exc}",
        )

    peak_bytes = 0
    done_event = threading.Event()
    mle_event = threading.Event()

    def _monitor_memory() -> None:
        nonlocal peak_bytes
        if psutil is None:
            return
        try:
            ps_proc = psutil.Process(proc.pid)
        except psutil.Error:
            return
        limit_bytes = memory_limit_mb * 1024 * 1024 if memory_limit_mb > 0 else 0
        while not done_event.is_set():
            try:
                rss = ps_proc.memory_info().rss
                for child in ps_proc.children(recursive=True):
                    try:
                        rss += child.memory_info().rss
                    except psutil.Error:
                        pass
                if rss > peak_bytes:
                    peak_bytes = rss
                if limit_bytes > 0 and rss > limit_bytes:
                    mle_event.set()
                    _kill_process_tree(proc.pid, proc)
                    return
            except psutil.Error:
                return
            done_event.wait(0.005)

    monitor = threading.Thread(target=_monitor_memory, daemon=True)
    monitor.start()

    timed_out = False
    stdout = ""
    stderr = ""
    try:
        stdout, stderr = proc.communicate(input=stdin_data, timeout=timeout_s)
    except subprocess.TimeoutExpired:
        timed_out = True
        _kill_process_tree(proc.pid, proc)
        try:
            stdout, stderr = proc.communicate(timeout=1.0)
        except (subprocess.TimeoutExpired, OSError):
            stdout, stderr = "", ""
    finally:
        done_event.set()
        monitor.join(timeout=0.2)

    runtime_ms = round((time.perf_counter() - start) * 1000.0, 3)
    peak_memory_mb = round(peak_bytes / (1024.0 * 1024.0), 3)

    if mle_event.is_set():
        return RunResult(
            status=ExecutionStatus.MLE,
            stdout=stdout,
            stderr=stderr,
            returncode=proc.returncode,
            runtime_ms=runtime_ms,
            peak_memory_mb=peak_memory_mb,
            error_message=f"Memory Limit Exceeded ({peak_memory_mb:.1f} MB > {memory_limit_mb} MB)",
        )

    if timed_out:
        return RunResult(
            status=ExecutionStatus.TLE,
            stdout=stdout,
            stderr=stderr,
            returncode=proc.returncode,
            runtime_ms=runtime_ms,
            peak_memory_mb=peak_memory_mb,
            error_message=f"Time Limit Exceeded (> {timeout_ms} ms)",
        )

    if proc.returncode != 0:
        err_text = (stderr or f"Process exited with code {proc.returncode}").strip()
        return RunResult(
            status=ExecutionStatus.RUNTIME_ERROR,
            stdout=stdout,
            stderr=stderr,
            returncode=proc.returncode,
            runtime_ms=runtime_ms,
            peak_memory_mb=peak_memory_mb,
            error_message=err_text,
        )

    return RunResult(
        status=ExecutionStatus.OK,
        stdout=stdout,
        stderr=stderr,
        returncode=0,
        runtime_ms=runtime_ms,
        peak_memory_mb=peak_memory_mb,
    )


def run_once(
    code: str,
    language: str,
    stdin_data: str = "",
    timeout_ms: int = 2000,
    memory_limit_mb: int = 256,
) -> RunResult:
    """Compile/prepare and execute a single program once."""
    program, err = compile_or_prepare(code, language)
    if err is not None or program is None:
        return err or RunResult(status=ExecutionStatus.RUNTIME_ERROR, error_message="Preparation failed")
    with program:
        return execute_program(program, stdin_data, timeout_ms=timeout_ms, memory_limit_mb=memory_limit_mb)


def evaluate_pair(
    target_prog: CompiledProgram,
    ref_prog: CompiledProgram,
    stdin_data: str,
    timeout_ms: int,
    memory_limit_mb: int,
) -> tuple[bool, str, RunResult, RunResult]:
    """Run reference and target on one input; return (passed, failure_type, target_res, ref_res)."""
    ref_res = execute_program(ref_prog, stdin_data, timeout_ms=timeout_ms, memory_limit_mb=memory_limit_mb)
    tgt_res = execute_program(target_prog, stdin_data, timeout_ms=timeout_ms, memory_limit_mb=memory_limit_mb)

    if ref_res.status != ExecutionStatus.OK:
        return False, ExecutionStatus.REFERENCE_ERROR, tgt_res, ref_res
    if tgt_res.status != ExecutionStatus.OK:
        return False, tgt_res.status, tgt_res, ref_res
    if not outputs_match(tgt_res.stdout, ref_res.stdout):
        return False, ExecutionStatus.WRONG_ANSWER, tgt_res, ref_res
    return True, ExecutionStatus.OK, tgt_res, ref_res


def _sample_benchmark_points(
    raw_points: list[dict[str, Any]],
    max_points: int = 20,
) -> list[dict[str, Any]]:
    """Sort benchmark points by input_size and evenly sample up to max_points."""
    if not raw_points:
        return []
    ordered = sorted(raw_points, key=lambda p: (p["input_size"], p["label"]))
    if len(ordered) <= max_points:
        return ordered
    sampled: list[dict[str, Any]] = []
    seen_indices: set[int] = set()
    last = len(ordered) - 1
    for i in range(max_points):
        idx = round(i * last / (max_points - 1))
        if idx not in seen_indices:
            seen_indices.add(idx)
            sampled.append(ordered[idx])
    return sampled


def run_stress_test(
    target_code: str,
    reference_code: str,
    language: str = "python",
    ref_language: str | None = None,
    num_tests: int = 100,
    timeout_ms: int = 2000,
    memory_limit_mb: int = 256,
    strategy: str = "auto",
    seed: int = 42,
    shrink: bool = True,
    stop_on_first_failure: bool = True,
    custom_inputs: list[str] | None = None,
) -> StressTestReport:
    """Run differential fuzzing, optional counterexample shrinking, and static AST audit."""
    tgt_lang = detect_language(target_code, language)
    r_lang = detect_language(reference_code, ref_language or tgt_lang)
    resolved_strategy = (
        infer_strategy_from_code(target_code + "\n" + reference_code, tgt_lang)
        if strategy == "auto"
        else strategy
    )
    audit_report = audit_code(target_code, tgt_lang)

    target_prog, tgt_err = compile_or_prepare(target_code, tgt_lang)
    if tgt_err is not None or target_prog is None:
        return StressTestReport(
            language=tgt_lang,
            strategy=resolved_strategy,
            status="ERROR",
            total_tests=num_tests,
            executed_tests=0,
            passed_tests=0,
            failed_tests=0,
            pass_rate=0.0,
            avg_runtime_ms=0.0,
            max_runtime_ms=0.0,
            max_memory_mb=0.0,
            error_message=f"Target {tgt_err.status if tgt_err else 'ERROR'}: {tgt_err.error_message if tgt_err else ''}",
            audit_report=audit_report,
        )

    ref_prog, ref_err = compile_or_prepare(reference_code, r_lang)
    if ref_err is not None or ref_prog is None:
        target_prog.cleanup()
        return StressTestReport(
            language=tgt_lang,
            strategy=resolved_strategy,
            status="ERROR",
            total_tests=num_tests,
            executed_tests=0,
            passed_tests=0,
            failed_tests=0,
            pass_rate=0.0,
            avg_runtime_ms=0.0,
            max_runtime_ms=0.0,
            max_memory_mb=0.0,
            error_message=f"Reference {ref_err.status if ref_err else 'ERROR'}: {ref_err.error_message if ref_err else ''}",
            audit_report=audit_report,
        )

    custom_cases: list[tuple[str, str]] = []
    for raw in custom_inputs or []:
        if raw is None:
            continue
        text = str(raw).replace("\r\n", "\n")
        if text.strip() == "":
            continue
        normalized = text if text.endswith("\n") else text + "\n"
        custom_cases.append((f"custom#{len(custom_cases) + 1}", normalized))

    fuzz_cfg = FuzzConfig(strategy=resolved_strategy, num_tests=max(1, num_tests), seed=seed)
    generated_cases = generate_test_cases(fuzz_cfg, target_code=target_code, language=tgt_lang)
    cases = custom_cases + generated_cases

    passed = 0
    failed = 0
    runtimes: list[float] = []
    max_mem = 0.0
    first_failure: FailureDetail | None = None
    cases_summary: list[dict[str, Any]] = []
    raw_benchmark_points: list[dict[str, Any]] = []

    with target_prog, ref_prog:
        for idx, (label, stdin_data) in enumerate(cases, start=1):
            ok, failure_type, tgt_res, ref_res = evaluate_pair(
                target_prog, ref_prog, stdin_data, timeout_ms, memory_limit_mb
            )
            runtimes.append(tgt_res.runtime_ms)
            if tgt_res.peak_memory_mb > max_mem:
                max_mem = tgt_res.peak_memory_mb

            is_custom = label.startswith("custom#")
            cases_summary.append(
                {
                    "index": idx,
                    "label": label,
                    "is_custom": is_custom,
                    "status": ExecutionStatus.OK if ok else failure_type,
                    "runtime_ms": tgt_res.runtime_ms,
                    "ref_runtime_ms": ref_res.runtime_ms,
                    "memory_mb": tgt_res.peak_memory_mb,
                }
            )
            raw_benchmark_points.append(
                {
                    "input_size": len(stdin_data.strip()),
                    "target_ms": round(tgt_res.runtime_ms, 2),
                    "ref_ms": round(ref_res.runtime_ms, 2),
                    "label": label,
                }
            )

            if ok:
                passed += 1
            else:
                failed += 1
                if first_failure is None:
                    diff_text = (
                        compute_output_diff(ref_res.stdout, tgt_res.stdout)
                        if failure_type == ExecutionStatus.WRONG_ANSWER
                        else ""
                    )
                    shrink_res: ShrinkResult | None = None
                    min_exp = ""
                    min_act = ""
                    min_diff = ""

                    if shrink and failure_type != ExecutionStatus.REFERENCE_ERROR:
                        def _reproduces(cand_stdin: str) -> bool:
                            c_ok, c_type, _, _ = evaluate_pair(
                                target_prog, ref_prog, cand_stdin, timeout_ms, memory_limit_mb
                            )
                            return (not c_ok) and (c_type == failure_type)

                        shrink_res = shrink_counterexample(stdin_data, _reproduces)
                        if shrink_res.minimized_input != stdin_data:
                            _, _, m_tgt, m_ref = evaluate_pair(
                                target_prog,
                                ref_prog,
                                shrink_res.minimized_input,
                                timeout_ms,
                                memory_limit_mb,
                            )
                            min_exp = m_ref.stdout
                            min_act = m_tgt.stdout
                            if failure_type == ExecutionStatus.WRONG_ANSWER:
                                min_diff = compute_output_diff(min_exp, min_act)
                        else:
                            min_exp = ref_res.stdout
                            min_act = tgt_res.stdout
                            min_diff = diff_text

                    first_failure = FailureDetail(
                        test_index=idx,
                        test_label=label,
                        failure_type=failure_type,
                        input_data=stdin_data,
                        expected_output=ref_res.stdout,
                        actual_output=tgt_res.stdout,
                        diff=diff_text,
                        target_result=tgt_res,
                        reference_result=ref_res,
                        shrink_result=shrink_res,
                        minimized_expected_output=min_exp,
                        minimized_actual_output=min_act,
                        minimized_diff=min_diff,
                    )
                if stop_on_first_failure:
                    break

    executed = passed + failed
    pass_rate = round((passed / executed) * 100.0, 2) if executed > 0 else 0.0
    avg_rt = round(sum(runtimes) / len(runtimes), 3) if runtimes else 0.0
    max_rt = round(max(runtimes), 3) if runtimes else 0.0

    return StressTestReport(
        language=tgt_lang,
        strategy=resolved_strategy,
        status="PASSED" if failed == 0 else "FAILED",
        total_tests=len(cases),
        executed_tests=executed,
        passed_tests=passed,
        failed_tests=failed,
        pass_rate=pass_rate,
        avg_runtime_ms=avg_rt,
        max_runtime_ms=max_rt,
        max_memory_mb=round(max_mem, 3),
        first_failure=first_failure,
        audit_report=audit_report,
        cases_summary=cases_summary,
        custom_inputs_count=len(custom_cases),
        benchmark_points=_sample_benchmark_points(raw_benchmark_points, max_points=20),
    )
