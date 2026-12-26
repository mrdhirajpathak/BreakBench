"""Unit tests for core.shrinker."""

from core.shrinker import shrink_counterexample


def test_shrink_array_to_single_negative_element():
    # Bug: fails whenever array contains any negative number
    original = "8\n50 12 -47 88 99 -31 4 10\n"

    def fails_on_negative(stdin_data: str) -> bool:
        lines = stdin_data.strip().splitlines()
        if len(lines) < 2:
            return False
        n = int(lines[0])
        arr = list(map(int, lines[1].split()))
        return len(arr) == n and any(x < 0 for x in arr)

    res = shrink_counterexample(original, fails_on_negative)
    assert res.shrunk is True
    assert res.minimized_input == "1\n-1\n" or res.minimized_input == "1\n1\n"
    # Since negative is required, -1 is minimal!
    assert res.minimized_input == "1\n-1\n"
    assert res.reduction_pct > 50.0


def test_shrink_pair_of_equal_numbers_in_array():
    # Bug: fails when array has at least two elements > 5
    original = "7\n1 2 30 4 50 6 7\n"

    def fails_when_two_gt_5(stdin_data: str) -> bool:
        lines = stdin_data.strip().splitlines()
        if len(lines) < 2:
            return False
        arr = list(map(int, lines[1].split()))
        return sum(1 for x in arr if x > 5) >= 2

    res = shrink_counterexample(original, fails_when_two_gt_5)
    assert res.shrunk is True
    assert res.minimized_input == "2\n6 6\n"


def test_shrink_single_integer():
    original = "45291\n"
    res = shrink_counterexample(original, lambda s: int(s.strip()) >= 100)
    assert res.shrunk is True
    assert res.minimized_input == "100\n"


def test_shrink_string_counterexample():
    original = "zzabxxyzqq\n"
    res = shrink_counterexample(original, lambda s: "ab" in s)
    assert res.shrunk is True
    assert res.minimized_input == "ab\n"


def test_shrink_multiline_n_pairs():
    original = "4\n10 20\n30 40\n-5 9\n11 12\n"

    def has_neg(stdin_data: str) -> bool:
        lines = stdin_data.strip().splitlines()
        if not lines:
            return False
        n = int(lines[0])
        if n != len(lines) - 1:
            return False
        for row in lines[1:]:
            if any(int(x) < 0 for x in row.split()):
                return True
        return False

    res = shrink_counterexample(original, has_neg)
    assert res.shrunk is True
    assert res.minimized_input == "1\n-1 0\n"
