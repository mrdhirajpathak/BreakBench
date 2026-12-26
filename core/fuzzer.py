"""Edge-case and randomized input generators for BreakBench fuzzing."""

from __future__ import annotations

import random
import re
from dataclasses import asdict, dataclass
from typing import Any


SUPPORTED_STRATEGIES = (
    "auto",
    "array",
    "two_arrays",
    "integers",
    "string",
    "pairs",
    "matrix",
    "graph",
    "tree",
)


@dataclass
class FuzzConfig:
    """Configuration for deterministic edge-case and random test generation."""

    strategy: str = "auto"
    num_tests: int = 100
    seed: int = 42
    min_n: int = 0
    max_n: int = 30
    min_val: int = -100
    max_val: int = 100
    include_edge_cases: bool = True

    def to_dict(self) -> dict[str, Any]:
        return asdict(self)


def _strip_comments(code: str) -> str:
    """Remove Python/C++ comments so prose comments don't skew heuristics."""
    no_block = re.sub(r"/\*[\s\S]*?\*/", " ", code)
    no_line = re.sub(r"(?:#|//).*$", " ", no_block, flags=re.MULTILINE)
    return no_line


def infer_strategy_from_code(code: str, language: str = "python") -> str:
    """Heuristically infer the stdin input shape from target/reference source code."""
    cleaned = _strip_comments(code)
    lower = cleaned.lower()
    if re.search(r"\b(grid|matrix|rows|cols|board)\b", lower):
        return "matrix"
    if re.search(r"\b(adj|edges)\b", lower) or "u, v" in lower or "u,v" in lower or "cin >> u >> v" in lower:
        if "n - 1" in lower or "n-1" in lower or "parent" in lower or "tree" in lower:
            return "tree"
        return "graph"
    if re.search(
        r"(input\(\)\.(?:strip|rstrip|lstrip)\(|sys\.stdin\.readline\(\)\.(?:strip|rstrip|lstrip)\(|getline\s*\(|string\s+s\b)",
        cleaned,
    ):
        if "split()" not in cleaned and "vector<" not in cleaned:
            return "string"
    if re.search(r"(map\(int,\s*input\(\)\.split\(\)\)|split\(\)\)|vector<int>|for\s*\(int\s+i\s*=\s*0)", cleaned):
        if cleaned.count("split()") >= 2 or cleaned.count("vector<int>") >= 2:
            return "two_arrays"
        return "array"
    if re.search(r"(int\(input\(\)\)|int\s+n\s*;\s*cin\s*>>\s*n)", cleaned):
        return "integers"
    return "array"


def _edge_cases_for_array(min_val: int, max_val: int) -> list[str]:
    lo = min(min_val, -1000)
    hi = max(max_val, 1000)
    cases = [
        "0\n",
        "1\n0\n",
        "1\n-1\n",
        "1\n1\n",
        f"1\n{hi}\n",
        f"1\n{lo}\n",
        "2\n1 1\n",
        "2\n2 1\n",
        "2\n-5 5\n",
        "5\n7 7 7 7 7\n",
        "5\n0 0 0 0 0\n",
        "5\n-1 -2 -3 -4 -5\n",
        "5\n-10 -1 -10 -5 -2\n",
        "6\n1 2 3 4 5 6\n",
        "6\n6 5 4 3 2 1\n",
        "6\n1 -1 1 -1 1 -1\n",
        "4\n-1000000 0 1000000 -1000000\n",
    ]
    return cases


def _edge_cases_for_two_arrays() -> list[str]:
    return [
        "0 0\n\n\n",
        "1 1\n0\n0\n",
        "1 1\n-5\n5\n",
        "3 3\n1 1 1\n1 1 1\n",
        "4 2\n-3 -1 0 5\n-1 5\n",
        "5 5\n5 4 3 2 1\n1 2 3 4 5\n",
    ]


def _edge_cases_for_integers(min_val: int, max_val: int) -> list[str]:
    return [
        "0\n",
        "1\n",
        "-1\n",
        "2\n",
        "-2\n",
        f"{min_val}\n",
        f"{max_val}\n",
        "10\n",
        "99\n",
        "100\n",
    ]


def _edge_cases_for_string() -> list[str]:
    return [
        "\n",
        "a\n",
        "z\n",
        "aa\n",
        "ab\n",
        "aba\n",
        "aaaaaaa\n",
        "abababab\n",
        "abcddcba\n",
        "zyxwvutsrqponmlkjihgfedcba\n",
    ]


def _edge_cases_for_pairs() -> list[str]:
    return [
        "0\n",
        "1\n0 0\n",
        "1\n-5 5\n",
        "3\n1 2\n1 2\n1 2\n",
        "4\n-10 -5\n-5 0\n0 5\n5 10\n",
        "4\n1 10\n2 5\n3 4\n1 10\n",
    ]


def _edge_cases_for_matrix() -> list[str]:
    return [
        "1 1\n0\n",
        "1 1\n-1\n",
        "2 2\n0 0\n0 0\n",
        "2 2\n-1 -2\n-3 -4\n",
        "3 3\n1 2 3\n4 5 6\n7 8 9\n",
    ]


def _edge_cases_for_graph() -> list[str]:
    return [
        "1 0\n",
        "2 0\n",
        "2 1\n1 2\n",
        "3 3\n1 2\n2 3\n1 3\n",
        "4 2\n1 2\n3 4\n",
    ]


def _edge_cases_for_tree() -> list[str]:
    return [
        "1\n",
        "2\n1 2\n",
        "4\n1 2\n1 3\n1 4\n",
        "5\n1 2\n2 3\n3 4\n4 5\n",
    ]


def _random_case(strategy: str, rng: random.Random, cfg: FuzzConfig, scale_ratio: float) -> str:
    effective_max_n = max(1, int(cfg.min_n + (cfg.max_n - cfg.min_n) * scale_ratio))
    lo_n = max(0, min(cfg.min_n, effective_max_n))

    if strategy == "array":
        n = rng.randint(max(0, lo_n), max(1, effective_max_n))
        # Mix normal range, duplicates, and all-negative bursts
        mode = rng.random()
        if n == 0:
            return "0\n"
        if mode < 0.15:
            # Duplicate-heavy
            pool = [rng.randint(cfg.min_val, cfg.max_val) for _ in range(max(1, min(3, n)))]
            arr = [rng.choice(pool) for _ in range(n)]
        elif mode < 0.3:
            # Negative-only
            hi = min(-1, cfg.max_val) if cfg.min_val < 0 else cfg.max_val
            arr = [rng.randint(cfg.min_val, hi) for _ in range(n)]
        else:
            arr = [rng.randint(cfg.min_val, cfg.max_val) for _ in range(n)]
        return f"{n}\n" + " ".join(map(str, arr)) + "\n"

    if strategy == "two_arrays":
        n = rng.randint(max(0, lo_n), max(1, effective_max_n))
        m = rng.randint(max(0, lo_n), max(1, effective_max_n))
        a = [rng.randint(cfg.min_val, cfg.max_val) for _ in range(n)]
        b = [rng.randint(cfg.min_val, cfg.max_val) for _ in range(m)]
        return f"{n} {m}\n" + " ".join(map(str, a)) + "\n" + " ".join(map(str, b)) + "\n"

    if strategy == "integers":
        val = rng.randint(cfg.min_val, cfg.max_val)
        return f"{val}\n"

    if strategy == "string":
        n = rng.randint(max(0, lo_n), max(1, effective_max_n))
        alphabet = rng.choice(["ab", "abc", "abcdef", "abcdefghijklmnopqrstuvwxyz", "01"])
        s = "".join(rng.choice(alphabet) for _ in range(n))
        return f"{s}\n"

    if strategy == "pairs":
        n = rng.randint(max(0, lo_n), max(1, effective_max_n))
        lines = [str(n)]
        for _ in range(n):
            u = rng.randint(cfg.min_val, cfg.max_val)
            v = rng.randint(cfg.min_val, cfg.max_val)
            lines.append(f"{u} {v}")
        return "\n".join(lines) + "\n"

    if strategy == "matrix":
        r = rng.randint(1, max(2, min(8, effective_max_n)))
        c = rng.randint(1, max(2, min(8, effective_max_n)))
        lines = [f"{r} {c}"]
        for _ in range(r):
            row = [str(rng.randint(cfg.min_val, cfg.max_val)) for _ in range(c)]
            lines.append(" ".join(row))
        return "\n".join(lines) + "\n"

    if strategy == "graph":
        n = rng.randint(1, max(2, min(15, effective_max_n)))
        max_edges = n * (n - 1) // 2
        m = rng.randint(0, min(max_edges, max(1, effective_max_n)))
        possible = [(u, v) for u in range(1, n + 1) for v in range(u + 1, n + 1)]
        chosen = rng.sample(possible, min(m, len(possible)))
        lines = [f"{n} {len(chosen)}"]
        for u, v in chosen:
            lines.append(f"{u} {v}")
        return "\n".join(lines) + "\n"

    if strategy == "tree":
        n = rng.randint(1, max(2, min(20, effective_max_n)))
        lines = [str(n)]
        nodes = list(range(1, n + 1))
        rng.shuffle(nodes)
        for i in range(1, n):
            parent = nodes[rng.randint(0, i - 1)]
            child = nodes[i]
            lines.append(f"{parent} {child}")
        return "\n".join(lines) + "\n"

    # Fallback to array
    return _random_case("array", rng, cfg, scale_ratio)


def generate_test_cases(
    cfg: FuzzConfig,
    target_code: str = "",
    language: str = "python",
) -> list[tuple[str, str]]:
    """Generate deterministic test cases as a list of (label, stdin_text) tuples."""
    strategy = cfg.strategy.lower().strip()
    if strategy == "auto":
        strategy = infer_strategy_from_code(target_code, language)
    if strategy not in SUPPORTED_STRATEGIES:
        strategy = "array"

    cases: list[tuple[str, str]] = []
    seen: set[str] = set()

    if cfg.include_edge_cases:
        edge_map = {
            "array": _edge_cases_for_array(cfg.min_val, cfg.max_val),
            "two_arrays": _edge_cases_for_two_arrays(),
            "integers": _edge_cases_for_integers(cfg.min_val, cfg.max_val),
            "string": _edge_cases_for_string(),
            "pairs": _edge_cases_for_pairs(),
            "matrix": _edge_cases_for_matrix(),
            "graph": _edge_cases_for_graph(),
            "tree": _edge_cases_for_tree(),
        }
        for idx, data in enumerate(edge_map.get(strategy, []), start=1):
            if len(cases) >= cfg.num_tests:
                break
            if data not in seen:
                seen.add(data)
                cases.append((f"edge:{strategy}#{idx}", data))

    rng = random.Random(cfg.seed)
    attempts = 0
    max_attempts = max(cfg.num_tests * 4, 50)
    rand_idx = 0
    while len(cases) < cfg.num_tests and attempts < max_attempts:
        attempts += 1
        progress = (len(cases) + 1) / max(1, cfg.num_tests)
        # Progressive size scaling: start small, grow toward max_n
        scale_ratio = min(1.0, 0.15 + 0.85 * progress)
        data = _random_case(strategy, rng, cfg, scale_ratio)
        if data not in seen or attempts > cfg.num_tests * 2:
            seen.add(data)
            rand_idx += 1
            cases.append((f"fuzz:{strategy}#{rand_idx}", data))

    return cases[: cfg.num_tests]
