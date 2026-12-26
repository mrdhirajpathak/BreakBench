"""Binary-search style counterexample shrinker for BreakBench."""

from __future__ import annotations

from dataclasses import asdict, dataclass
from typing import Any, Callable


@dataclass
class ShrinkResult:
    """Result of minimizing a failing counterexample."""

    original_input: str
    minimized_input: str
    original_chars: int
    minimized_chars: int
    original_lines: int
    minimized_lines: int
    reduction_pct: float
    steps_taken: int
    evaluations: int
    shrunk: bool

    def to_dict(self) -> dict[str, Any]:
        return asdict(self)


def _is_int_token(tok: str) -> bool:
    try:
        int(tok)
        return True
    except ValueError:
        return False


def _ddmin_sequence(
    items: list[Any],
    render: Callable[[list[Any]], str],
    test_fn: Callable[[str], bool],
    min_len: int = 0,
) -> tuple[list[Any], int]:
    """Binary-search delta debugging over a sequence of items.

    Attempts removing halves / chunks (granularity n = 2, 4, ...) to find a
    minimal subsequence that still triggers the failure.
    """
    current = list(items)
    steps = 0
    if len(current) <= min_len:
        return current, steps

    # Fast binary-prefix/suffix cut first
    n = 2
    while len(current) > min_len:
        chunk_size = max(1, len(current) // n)
        reduced = False
        i = 0
        while i < len(current):
            candidate_items = current[:i] + current[i + chunk_size :]
            if len(candidate_items) >= min_len:
                cand_str = render(candidate_items)
                if test_fn(cand_str):
                    current = candidate_items
                    steps += 1
                    reduced = True
                    # Stay at same i and try removing more
                    if len(current) <= min_len:
                        break
                    continue
            i += chunk_size

        if not reduced:
            if n >= len(current):
                break
            n = min(len(current), n * 2)
        else:
            n = max(2, n // 2)

    return current, steps


def _binary_search_int(
    value: int,
    render_with: Callable[[int], str],
    test_fn: Callable[[str], bool],
) -> tuple[int, int]:
    """Binary-search an integer toward 0 while preserving failure."""
    if value == 0:
        return 0, 0
    steps = 0
    # First test 0 directly
    if test_fn(render_with(0)):
        return 0, 1

    # Also test 1 or -1 directly
    unit = 1 if value > 0 else -1
    if value != unit and test_fn(render_with(unit)):
        return unit, 1

    # Binary search in [0, value] (or [value, 0] for negative values)
    best = value
    if value > 0:
        lo, hi = 1, value - 1
        while lo <= hi:
            mid = (lo + hi) // 2
            if test_fn(render_with(mid)):
                best = mid
                hi = mid - 1
                steps += 1
            else:
                lo = mid + 1
    else:
        # Negative value: search toward 0 (from -1 down to value + 1)
        # First check if positive abs(value) also fails for cleaner output
        if test_fn(render_with(-value)):
            pos_best, pos_steps = _binary_search_int(-value, render_with, test_fn)
            return pos_best, pos_steps + 1

        lo, hi = value + 1, -1
        while lo <= hi:
            mid = (lo + hi) // 2
            if test_fn(render_with(mid)):
                best = mid
                lo = mid + 1
                steps += 1
            else:
                hi = mid - 1

    return best, steps


def _shrink_string_token(
    text: str,
    render_with: Callable[[str], str],
    test_fn: Callable[[str], bool],
) -> tuple[str, int]:
    """Binary-search shrink a string token's length and simplify characters."""
    if not text:
        return text, 0
    steps = 0
    chars = list(text)
    # 1. Binary-search ddmin on characters
    chars, c_steps = _ddmin_sequence(chars, lambda cs: render_with("".join(cs)), test_fn, min_len=0)
    steps += c_steps
    # 2. Simplify characters toward 'a'
    for idx in range(len(chars)):
        if chars[idx] != "a":
            saved = chars[idx]
            chars[idx] = "a"
            if test_fn(render_with("".join(chars))):
                steps += 1
            else:
                chars[idx] = saved
    return "".join(chars), steps


def shrink_counterexample(
    failing_input: str,
    fails_fn: Callable[[str], bool],
    max_evaluations: int = 160,
) -> ShrinkResult:
    """Minimize a failing stdin input using binary-search delta debugging.

    `fails_fn(candidate_stdin)` should return True when `candidate_stdin`
    reproduces a failure (wrong answer, runtime error, TLE, or MLE).
    """
    cache: dict[str, bool] = {failing_input: True}
    eval_count = 0
    steps_taken = 0

    def cached_test(candidate: str) -> bool:
        nonlocal eval_count
        if candidate in cache:
            return cache[candidate]
        if eval_count >= max_evaluations:
            return False
        eval_count += 1
        res = fails_fn(candidate)
        cache[candidate] = res
        return res

    current = failing_input
    lines = current.splitlines()

    # Phase 1: Structure-aware length reduction
    # Pattern A: Line 0 is count `n`, Line 1 has `n` tokens (e.g. `n\na1 a2 ... an`)
    if len(lines) >= 2:
        first_tokens = lines[0].split()
        second_tokens = lines[1].split()
        if (
            len(first_tokens) == 1
            and _is_int_token(first_tokens[0])
            and int(first_tokens[0]) == len(second_tokens)
            and len(lines) == 2
        ):
            def render_array(items: list[str]) -> str:
                if not items:
                    return "0\n"
                return f"{len(items)}\n" + " ".join(items) + "\n"

            shrunk_items, s1 = _ddmin_sequence(second_tokens, render_array, cached_test, min_len=0)
            steps_taken += s1
            current = render_array(shrunk_items)

            # Shrink integer magnitudes in the array
            if shrunk_items and all(_is_int_token(t) for t in shrunk_items):
                nums = [int(t) for t in shrunk_items]
                for idx in range(len(nums)):
                    def render_idx(val: int, i: int = idx, arr: list[int] = nums) -> str:
                        copy_arr = list(arr)
                        copy_arr[i] = val
                        return f"{len(copy_arr)}\n" + " ".join(map(str, copy_arr)) + "\n"

                    new_val, s_int = _binary_search_int(nums[idx], render_idx, cached_test)
                    if new_val != nums[idx]:
                        nums[idx] = new_val
                        steps_taken += s_int
                current = f"{len(nums)}\n" + " ".join(map(str, nums)) + "\n"

        # Pattern B: Line 0 is count `n`, followed by `n` lines (pairs, tree, etc.)
        elif (
            len(first_tokens) == 1
            and _is_int_token(first_tokens[0])
            and int(first_tokens[0]) == len(lines) - 1
            and len(lines) > 2
        ):
            body_lines = lines[1:]

            def render_n_lines(items: list[str]) -> str:
                if not items:
                    return "0\n"
                return f"{len(items)}\n" + "\n".join(items) + "\n"

            shrunk_lines, s1 = _ddmin_sequence(body_lines, render_n_lines, cached_test, min_len=0)
            steps_taken += s1
            current = render_n_lines(shrunk_lines)

    # Phase 2: General line-level ddmin if input still has multiple lines
    cur_lines = current.splitlines()
    if len(cur_lines) > 2:
        def render_lines(ls: list[str]) -> str:
            return ("\n".join(ls) + "\n") if ls else "\n"

        shrunk_lines, s2 = _ddmin_sequence(cur_lines, render_lines, cached_test, min_len=1)
        if s2 > 0:
            steps_taken += s2
            current = render_lines(shrunk_lines)

    # Phase 3: Single-line / token-level shrinking
    cur_lines = current.splitlines()
    if len(cur_lines) == 1:
        toks = cur_lines[0].split()
        if len(toks) == 1:
            tok = toks[0]
            if _is_int_token(tok):
                new_val, s3 = _binary_search_int(int(tok), lambda v: f"{v}\n", cached_test)
                steps_taken += s3
                current = f"{new_val}\n"
            else:
                new_s, s3 = _shrink_string_token(tok, lambda s: f"{s}\n", cached_test)
                steps_taken += s3
                current = f"{new_s}\n"
        elif len(toks) > 1:
            # Try shrinking numeric tokens individually
            for idx in range(len(toks)):
                if _is_int_token(toks[idx]):
                    def render_tok(val: int, i: int = idx, arr: list[str] = toks) -> str:
                        copy_t = list(arr)
                        copy_t[i] = str(val)
                        return " ".join(copy_t) + "\n"

                    new_val, s3 = _binary_search_int(int(toks[idx]), render_tok, cached_test)
                    if new_val != int(toks[idx]):
                        toks[idx] = str(new_val)
                        steps_taken += s3
            current = " ".join(toks) + "\n"
    elif len(cur_lines) > 1:
        # Shrink integer tokens on non-header lines (skip line 0 if it equals item count)
        grid = [ln.split() for ln in cur_lines]
        skip_line0 = (
            len(grid[0]) == 1
            and _is_int_token(grid[0][0])
            and (
                (len(grid) == 2 and int(grid[0][0]) == len(grid[1]))
                or (int(grid[0][0]) == len(grid) - 1)
            )
        )
        start_row = 1 if skip_line0 else 0
        for r in range(start_row, len(grid)):
            for c in range(len(grid[r])):
                if _is_int_token(grid[r][c]):
                    def render_cell(val: int, row: int = r, col: int = c, g: list[list[str]] = grid) -> str:
                        copy_g = [list(x) for x in g]
                        copy_g[row][col] = str(val)
                        return "\n".join(" ".join(x) for x in copy_g) + "\n"

                    orig_v = int(grid[r][c])
                    new_v, s4 = _binary_search_int(orig_v, render_cell, cached_test)
                    if new_v != orig_v:
                        grid[r][c] = str(new_v)
                        steps_taken += s4
        current = "\n".join(" ".join(x) for x in grid) + "\n"

    orig_chars = len(failing_input)
    min_chars = len(current)
    orig_lines = len(failing_input.splitlines())
    min_lines = len(current.splitlines())
    reduction_pct = (
        round(((orig_chars - min_chars) / orig_chars) * 100.0, 2)
        if orig_chars > 0
        else 0.0
    )

    return ShrinkResult(
        original_input=failing_input,
        minimized_input=current,
        original_chars=orig_chars,
        minimized_chars=min_chars,
        original_lines=orig_lines,
        minimized_lines=min_lines,
        reduction_pct=max(0.0, reduction_pct),
        steps_taken=steps_taken,
        evaluations=eval_count,
        shrunk=current != failing_input,
    )
