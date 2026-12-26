"""Unit tests for core.runner."""

from pathlib import Path

from core.runner import (
    ExecutionStatus,
    detect_language,
    find_cpp_compiler,
    normalize_output,
    outputs_match,
    run_once,
    run_stress_test,
)


def test_detect_language():
    assert detect_language("solution.py") == "python"
    assert detect_language("solution.cpp") == "cpp"
    assert detect_language("#include <iostream>\nint main(){}") == "cpp"
    assert detect_language("print(123)") == "python"


def test_normalize_and_compare_outputs():
    assert normalize_output("1 2  \r\n3\n\n") == "1 2\n3"
    assert outputs_match("42 \n\n", "42\r\n") is True
    assert outputs_match("42\n", "43\n") is False


def test_run_once_ok_syntax_error_runtime_error_tle():
    ok = run_once("import sys\nprint(int(sys.stdin.read()) * 2)", "python", "21\n")
    assert ok.status == ExecutionStatus.OK
    assert ok.stdout.strip() == "42"

    syn = run_once("def bad(:\n  pass", "python", "")
    assert syn.status == ExecutionStatus.SYNTAX_ERROR

    re_res = run_once("raise ValueError('boom')", "python", "")
    assert re_res.status == ExecutionStatus.RUNTIME_ERROR
    assert "ValueError" in re_res.error_message

    tle = run_once("while True:\n    pass", "python", "", timeout_ms=150)
    assert tle.status == ExecutionStatus.TLE


def test_run_once_mle():
    # Allocate ~120MB while limiting to 25MB
    code = "a = bytearray(120 * 1024 * 1024)\nprint(len(a))\n"
    res = run_once(code, "python", "", timeout_ms=4000, memory_limit_mb=25)
    assert res.status == ExecutionStatus.MLE


def test_differential_stress_test_catches_and_shrinks_bug():
    root = Path(__file__).resolve().parent.parent
    buggy = (root / "examples" / "01_max_subarray_py" / "buggy.py").read_text(encoding="utf-8")
    ref = (root / "examples" / "01_max_subarray_py" / "ref.py").read_text(encoding="utf-8")

    report = run_stress_test(
        target_code=buggy,
        reference_code=ref,
        language="python",
        num_tests=30,
        timeout_ms=1500,
        strategy="array",
        seed=42,
        shrink=True,
    )
    assert report.status == "FAILED"
    assert report.first_failure is not None
    assert report.first_failure.failure_type == ExecutionStatus.WRONG_ANSWER
    assert report.first_failure.shrink_result is not None
    # Minimal failing input for Kadane's all-negative bug is 1 element [-1]
    assert report.first_failure.shrink_result.minimized_input == "1\n-1\n"
    assert report.audit_report is not None
    assert len(report.audit_report.warnings) >= 3


def test_cpp_toolchain_missing_or_compile_error():
    compiler = find_cpp_compiler()
    if compiler is None:
        res = run_once("int main() { return 0; }", "cpp", "")
        assert res.status == ExecutionStatus.TOOLCHAIN_MISSING
        assert "not found" in res.error_message.lower()
    else:
        bad = run_once("int main() { broken syntax }", "cpp", "")
        assert bad.status == ExecutionStatus.COMPILATION_ERROR


def test_custom_inputs_and_benchmark_points_sorted_and_capped():
    code = "import sys\nprint(sys.stdin.read().strip())\n"
    report = run_stress_test(
        target_code=code,
        reference_code=code,
        language="python",
        num_tests=25,
        timeout_ms=1500,
        strategy="string",
        custom_inputs=["hello", "world_custom"],
    )
    assert report.status == "PASSED"
    assert report.custom_inputs_count == 2
    assert report.cases_summary[0]["label"] == "custom#1"
    assert report.cases_summary[0]["is_custom"] is True
    assert report.cases_summary[1]["label"] == "custom#2"
    assert report.cases_summary[1]["is_custom"] is True
    assert 1 <= len(report.benchmark_points) <= 20
    sizes = [p["input_size"] for p in report.benchmark_points]
    assert sizes == sorted(sizes)
