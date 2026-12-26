"""Shared core engine for BreakBench: runner, fuzzer, shrinker, and static AST audit."""

from core.fuzzer import FuzzConfig, SUPPORTED_STRATEGIES, generate_test_cases, infer_strategy_from_code
from core.runner import (
    CompiledProgram,
    ExecutionStatus,
    FailureDetail,
    RunResult,
    StressTestReport,
    compile_or_prepare,
    compute_output_diff,
    detect_language,
    evaluate_pair,
    execute_program,
    find_cpp_compiler,
    normalize_output,
    outputs_match,
    run_once,
    run_stress_test,
)
from core.shrinker import ShrinkResult, shrink_counterexample
from core.static_audit import AuditReport, AuditWarning, audit_code, audit_python_code

__all__ = [
    "AuditReport",
    "AuditWarning",
    "CompiledProgram",
    "ExecutionStatus",
    "FailureDetail",
    "FuzzConfig",
    "RunResult",
    "SUPPORTED_STRATEGIES",
    "ShrinkResult",
    "StressTestReport",
    "audit_code",
    "audit_python_code",
    "compile_or_prepare",
    "compute_output_diff",
    "detect_language",
    "evaluate_pair",
    "execute_program",
    "find_cpp_compiler",
    "generate_test_cases",
    "infer_strategy_from_code",
    "normalize_output",
    "outputs_match",
    "run_once",
    "run_stress_test",
    "shrink_counterexample",
]
