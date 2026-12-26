"""Unit tests for core.fuzzer."""

from core.fuzzer import FuzzConfig, SUPPORTED_STRATEGIES, generate_test_cases, infer_strategy_from_code


def test_fuzzer_is_deterministic_with_seed():
    cfg = FuzzConfig(strategy="array", num_tests=25, seed=123)
    run1 = generate_test_cases(cfg)
    run2 = generate_test_cases(cfg)
    assert run1 == run2
    assert len(run1) == 25


def test_array_edge_cases_cover_empty_single_duplicates_negatives():
    cfg = FuzzConfig(strategy="array", num_tests=20, seed=7, include_edge_cases=True)
    cases = generate_test_cases(cfg)
    inputs = [stdin for _, stdin in cases]
    assert "0\n" in inputs  # empty array
    assert "1\n0\n" in inputs  # single element
    assert "5\n7 7 7 7 7\n" in inputs  # duplicates
    assert "5\n-1 -2 -3 -4 -5\n" in inputs  # all negatives


def test_all_strategies_generate_requested_count():
    for strat in SUPPORTED_STRATEGIES:
        if strat == "auto":
            continue
        cfg = FuzzConfig(strategy=strat, num_tests=12, seed=99)
        cases = generate_test_cases(cfg)
        assert len(cases) == 12
        for label, payload in cases:
            assert label
            assert isinstance(payload, str)


def test_infer_strategy_from_code():
    assert infer_strategy_from_code("grid = [[0]*m for _ in range(n)]") == "matrix"
    assert infer_strategy_from_code("s = input().strip()") == "string"
    assert infer_strategy_from_code('s = sys.stdin.readline().rstrip("\\r\\n")\n# shared rows comment') == "string"
    assert infer_strategy_from_code("n = int(input())\nprint(n * 2)") == "integers"
    assert infer_strategy_from_code("nums = list(map(int, input().split()))") == "array"
