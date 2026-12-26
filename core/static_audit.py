"""Python AST static bug & trap scanner for BreakBench."""

from __future__ import annotations

import ast
from dataclasses import asdict, dataclass, field
from typing import Any


BUILTIN_NAMES = {
    "abs",
    "all",
    "any",
    "bin",
    "bool",
    "bytes",
    "callable",
    "chr",
    "dict",
    "dir",
    "divmod",
    "enumerate",
    "filter",
    "float",
    "format",
    "frozenset",
    "hash",
    "hex",
    "id",
    "input",
    "int",
    "isinstance",
    "len",
    "list",
    "map",
    "max",
    "min",
    "next",
    "object",
    "open",
    "ord",
    "pow",
    "print",
    "range",
    "repr",
    "reversed",
    "round",
    "set",
    "slice",
    "sorted",
    "str",
    "sum",
    "tuple",
    "type",
    "zip",
}

MUTABLE_CALL_NAMES = {"list", "dict", "set", "bytearray", "defaultdict", "deque"}


@dataclass
class AuditWarning:
    """Single static audit finding."""

    rule_id: str
    severity: str  # HIGH | MEDIUM | LOW
    line: int
    col: int
    message: str
    suggestion: str
    snippet: str = ""

    def to_dict(self) -> dict[str, Any]:
        return asdict(self)


@dataclass
class AuditReport:
    """Complete static audit result for a source file or snippet."""

    language: str
    supported: bool = True
    syntax_error: str | None = None
    warnings: list[AuditWarning] = field(default_factory=list)
    summary: dict[str, int] = field(default_factory=dict)

    def to_dict(self) -> dict[str, Any]:
        return {
            "language": self.language,
            "supported": self.supported,
            "syntax_error": self.syntax_error,
            "warnings": [w.to_dict() for w in self.warnings],
            "summary": self.summary,
            "total_warnings": len(self.warnings),
        }


def _is_constant_literal(node: ast.AST | None) -> tuple[bool, Any]:
    """Return (True, value) if node is a literal constant or signed numeric literal."""
    if isinstance(node, ast.Constant):
        return True, node.value
    if (
        isinstance(node, ast.UnaryOp)
        and isinstance(node.op, (ast.USub, ast.UAdd))
        and isinstance(node.operand, ast.Constant)
        and isinstance(node.operand.value, (int, float))
        and not isinstance(node.operand.value, bool)
    ):
        val = -node.operand.value if isinstance(node.op, ast.USub) else +node.operand.value
        return True, val
    return False, None


def _is_mutable_expr(node: ast.AST) -> bool:
    """Return True if an AST node constructs a mutable container."""
    if isinstance(node, (ast.List, ast.Dict, ast.Set, ast.ListComp, ast.SetComp, ast.DictComp)):
        return True
    if isinstance(node, ast.Call):
        if isinstance(node.func, ast.Name) and node.func.id in MUTABLE_CALL_NAMES:
            return True
        if isinstance(node.func, ast.Attribute) and node.func.attr in MUTABLE_CALL_NAMES:
            return True
    return False


def _extract_assigned_names(target: ast.AST) -> list[tuple[str, int, int]]:
    """Collect assigned variable names from assignment targets."""
    results: list[tuple[str, int, int]] = []
    if isinstance(target, ast.Name):
        results.append((target.id, target.lineno, target.col_offset))
    elif isinstance(target, (ast.Tuple, ast.List)):
        for elt in target.elts:
            results.extend(_extract_assigned_names(elt))
    elif isinstance(target, ast.Starred):
        results.extend(_extract_assigned_names(target.value))
    return results


class _ScopeCollector(ast.NodeVisitor):
    """Collect variable definitions and loads within a single function scope."""

    def __init__(self) -> None:
        self.assigned: dict[str, tuple[int, int]] = {}
        self.loaded: set[str] = set()
        self.global_or_nonlocal: set[str] = set()

    def visit_FunctionDef(self, node: ast.FunctionDef) -> None:
        # Record function name as assigned in enclosing scope, do not descend into nested defs
        if node.name not in self.assigned:
            self.assigned[node.name] = (node.lineno, node.col_offset)
        # Inspect defaults and decorators in enclosing scope
        for dec in node.decorator_list:
            self.visit(dec)
        for default in node.args.defaults:
            self.visit(default)
        for default in node.args.kw_defaults:
            if default is not None:
                self.visit(default)

    def visit_AsyncFunctionDef(self, node: ast.AsyncFunctionDef) -> None:
        self.visit_FunctionDef(node)  # type: ignore[arg-type]

    def visit_ClassDef(self, node: ast.ClassDef) -> None:
        if node.name not in self.assigned:
            self.assigned[node.name] = (node.lineno, node.col_offset)

    def visit_Global(self, node: ast.Global) -> None:
        self.global_or_nonlocal.update(node.names)

    def visit_Nonlocal(self, node: ast.Nonlocal) -> None:
        self.global_or_nonlocal.update(node.names)

    def visit_Name(self, node: ast.Name) -> None:
        if isinstance(node.ctx, ast.Load):
            self.loaded.add(node.id)
        elif isinstance(node.ctx, (ast.Store, ast.Del)):
            if node.id not in self.assigned:
                self.assigned[node.id] = (node.lineno, node.col_offset)

    def visit_ExceptHandler(self, node: ast.ExceptHandler) -> None:
        if node.name and node.name not in self.assigned:
            self.assigned[node.name] = (node.lineno, node.col_offset)
        if node.type:
            self.visit(node.type)
        for stmt in node.body:
            self.visit(stmt)


class _StaticAuditVisitor(ast.NodeVisitor):
    """AST visitor scanning Python source for algorithmic bugs and traps."""

    def __init__(self, lines: list[str]) -> None:
        self.lines = lines
        self.warnings: list[AuditWarning] = []
        self._loop_vars: list[set[str]] = []

    def _snippet(self, line: int) -> str:
        if 1 <= line <= len(self.lines):
            return self.lines[line - 1].strip()
        return ""

    def _add_at(
        self,
        rule_id: str,
        severity: str,
        line: int,
        col_offset: int,
        message: str,
        suggestion: str,
    ) -> None:
        self.warnings.append(
            AuditWarning(
                rule_id=rule_id,
                severity=severity,
                line=line,
                col=col_offset + 1,
                message=message,
                suggestion=suggestion,
                snippet=self._snippet(line),
            )
        )

    def _add(
        self,
        rule_id: str,
        severity: str,
        node: ast.AST,
        message: str,
        suggestion: str,
    ) -> None:
        line = getattr(node, "lineno", 1)
        col = getattr(node, "col_offset", 0)
        self._add_at(rule_id, severity, line, col, message, suggestion)

    def visit_FunctionDef(self, node: ast.FunctionDef) -> None:
        self._check_mutable_defaults(node)
        self._check_hardcoded_return(node)
        self._check_unused_locals(node)
        self.generic_visit(node)

    def visit_AsyncFunctionDef(self, node: ast.AsyncFunctionDef) -> None:
        self._check_mutable_defaults(node)
        self._check_hardcoded_return(node)
        self._check_unused_locals(node)
        self.generic_visit(node)

    def _check_mutable_defaults(self, node: ast.FunctionDef | ast.AsyncFunctionDef) -> None:
        all_args = list(node.args.posonlyargs) + list(node.args.args)
        defaults = [None] * (len(all_args) - len(node.args.defaults)) + list(node.args.defaults)
        for arg, default in zip(all_args, defaults):
            if default is not None and _is_mutable_expr(default):
                self._add(
                    "BB001",
                    "HIGH",
                    default,
                    f"Mutable default argument for parameter '{arg.arg}' in '{node.name}()'.",
                    "Use None as the default value and initialize a fresh container inside the function body.",
                )
        for arg, default in zip(node.args.kwonlyargs, node.args.kw_defaults):
            if default is not None and _is_mutable_expr(default):
                self._add(
                    "BB001",
                    "HIGH",
                    default,
                    f"Mutable default argument for keyword parameter '{arg.arg}' in '{node.name}()'.",
                    "Use None as the default value and initialize inside the function body.",
                )

    def _check_hardcoded_return(self, node: ast.FunctionDef | ast.AsyncFunctionDef) -> None:
        # Ignore trivial dunder methods or pass/docstring-only stubs
        body = [
            stmt
            for stmt in node.body
            if not (isinstance(stmt, ast.Expr) and isinstance(stmt.value, ast.Constant) and isinstance(stmt.value.value, str))
        ]
        if not body:
            return
        if len(body) == 1 and isinstance(body[0], ast.Return):
            is_const, const_val = _is_constant_literal(body[0].value)
            if is_const:
                has_params = bool(node.args.args or node.args.posonlyargs or node.args.kwonlyargs)
                if has_params:
                    self._add(
                        "BB004",
                        "MEDIUM",
                        body[0],
                        f"Function '{node.name}()' ignores its parameters and returns a hardcoded constant ({const_val!r}).",
                        "Ensure the algorithm computes the return value from its inputs rather than returning a stub literal.",
                    )
                else:
                    self._add(
                        "BB004",
                        "LOW",
                        body[0],
                        f"Function '{node.name}()' always returns a hardcoded constant ({const_val!r}).",
                        "Verify this is not leftover placeholder/stub logic.",
                    )

    def _check_unused_locals(self, node: ast.FunctionDef | ast.AsyncFunctionDef) -> None:
        collector = _ScopeCollector()
        for stmt in node.body:
            collector.visit(stmt)
        for name, (line, col) in collector.assigned.items():
            if name.startswith("_") or name in collector.global_or_nonlocal:
                continue
            if name not in collector.loaded:
                self._add_at(
                    "BB003",
                    "LOW",
                    line,
                    col,
                    f"Unused local variable '{name}' in '{node.name}()'.",
                    f"Remove '{name}', use it in the computation, or prefix with '_{name}' if intentionally ignored.",
                )

    def visit_ExceptHandler(self, node: ast.ExceptHandler) -> None:
        if node.type is None:
            self._add(
                "BB005",
                "MEDIUM",
                node,
                "Bare 'except:' catches SystemExit, KeyboardInterrupt, and masks real bugs.",
                "Catch a specific exception class (e.g. 'except ValueError:' or 'except Exception as exc:').",
            )
        self.generic_visit(node)

    def visit_BinOp(self, node: ast.BinOp) -> None:
        # Detect nested mutable list multiplication trap: [[0] * m] * n or [[]] * n
        if isinstance(node.op, ast.Mult):
            list_side: ast.List | None = None
            if isinstance(node.left, ast.List):
                list_side = node.left
            elif isinstance(node.right, ast.List):
                list_side = node.right
            if list_side is not None and any(
                _is_mutable_expr(elt)
                or (
                    isinstance(elt, ast.BinOp)
                    and isinstance(elt.op, ast.Mult)
                    and (isinstance(elt.left, ast.List) or isinstance(elt.right, ast.List))
                )
                for elt in list_side.elts
            ):
                self._add(
                    "BB002",
                    "HIGH",
                    node,
                    "List multiplication with nested mutable elements creates shared row/object references.",
                    "Use a list comprehension instead, e.g. '[[0] * m for _ in range(n)]'.",
                )
        self.generic_visit(node)

    def visit_Call(self, node: ast.Call) -> None:
        # Detect copy.copy(...) or .copy() shallow copy traps
        if isinstance(node.func, ast.Attribute):
            if (
                node.func.attr == "copy"
                and isinstance(node.func.value, ast.Name)
                and node.func.value.id == "copy"
            ):
                self._add(
                    "BB002",
                    "MEDIUM",
                    node,
                    "Shallow copy via 'copy.copy()' shares nested mutable elements.",
                    "Use 'copy.deepcopy()' if nested lists, dicts, or sets may be mutated.",
                )
            elif node.func.attr == "copy" and not node.args and not node.keywords:
                self._add(
                    "BB002",
                    "LOW",
                    node,
                    "Shallow '.copy()' only duplicates the outer container; nested mutables remain aliased.",
                    "Ensure elements are immutable or use 'copy.deepcopy()' for nested structures.",
                )
        self.generic_visit(node)

    def visit_Assign(self, node: ast.Assign) -> None:
        # Detect slice shallow copy: x = y[:]
        if (
            isinstance(node.value, ast.Subscript)
            and isinstance(node.value.slice, ast.Slice)
            and node.value.slice.lower is None
            and node.value.slice.upper is None
            and node.value.slice.step is None
        ):
            self._add(
                "BB002",
                "LOW",
                node,
                "Full slice '[:]' creates a shallow copy; nested mutable objects remain shared.",
                "Use 'copy.deepcopy()' when cloning 2D arrays, adjacency lists, or nested dicts.",
            )

        # Detect builtin shadowing
        for target in node.targets:
            for name, line, col in _extract_assigned_names(target):
                if name in BUILTIN_NAMES:
                    self._add_at(
                        "BB006",
                        "LOW",
                        line,
                        col,
                        f"Assignment shadows Python built-in '{name}'.",
                        f"Rename '{name}' to avoid breaking subsequent calls to built-in '{name}()'.",
                    )
        self.generic_visit(node)

    def visit_For(self, node: ast.For) -> None:
        vars_in_loop = {name for name, _, _ in _extract_assigned_names(node.target)}
        self._loop_vars.append(vars_in_loop)
        self.generic_visit(node)
        self._loop_vars.pop()

    def _visit_comprehension(self, generators: list[ast.comprehension], node: ast.AST) -> None:
        vars_in_comp: set[str] = set()
        for gen in generators:
            vars_in_comp.update(name for name, _, _ in _extract_assigned_names(gen.target))
        self._loop_vars.append(vars_in_comp)
        self.generic_visit(node)
        self._loop_vars.pop()

    def visit_ListComp(self, node: ast.ListComp) -> None:
        self._visit_comprehension(node.generators, node)

    def visit_SetComp(self, node: ast.SetComp) -> None:
        self._visit_comprehension(node.generators, node)

    def visit_DictComp(self, node: ast.DictComp) -> None:
        self._visit_comprehension(node.generators, node)

    def visit_GeneratorExp(self, node: ast.GeneratorExp) -> None:
        self._visit_comprehension(node.generators, node)

    def visit_Lambda(self, node: ast.Lambda) -> None:
        if self._loop_vars:
            active_loop_vars = set().union(*self._loop_vars)
            lambda_params = {a.arg for a in node.args.args + node.args.posonlyargs + node.args.kwonlyargs}
            captured = {
                n.id
                for n in ast.walk(node.body)
                if isinstance(n, ast.Name) and isinstance(n.ctx, ast.Load)
            }
            late_bound = (captured & active_loop_vars) - lambda_params
            if late_bound:
                names = ", ".join(sorted(late_bound))
                self._add(
                    "BB007",
                    "MEDIUM",
                    node,
                    f"Lambda inside loop captures loop variable(s) ({names}) by reference (late binding).",
                    f"Bind as a default parameter (e.g. 'lambda ..., {next(iter(sorted(late_bound)))}={next(iter(sorted(late_bound)))}: ...').",
                )
        self.generic_visit(node)

    def visit_Compare(self, node: ast.Compare) -> None:
        for op, comparator in zip(node.ops, node.comparators):
            if isinstance(op, (ast.Is, ast.IsNot)) and isinstance(comparator, ast.Constant):
                if comparator.value is not None and not isinstance(comparator.value, bool):
                    self._add(
                        "BB008",
                        "MEDIUM",
                        node,
                        f"Identity check ('is'/'is not') against literal {comparator.value!r} instead of equality.",
                        "Use '==' or '!=' for comparing numbers and strings; reserve 'is' for None/singletons.",
                    )
        self.generic_visit(node)


def audit_python_code(code: str) -> AuditReport:
    """Run Python AST static bug & trap scanner on source code."""
    lines = code.splitlines()
    try:
        tree = ast.parse(code)
    except SyntaxError as exc:
        return AuditReport(
            language="python",
            supported=True,
            syntax_error=f"SyntaxError at line {exc.lineno}, col {exc.offset}: {exc.msg}",
            warnings=[],
            summary={"HIGH": 0, "MEDIUM": 0, "LOW": 0},
        )

    visitor = _StaticAuditVisitor(lines)
    visitor.visit(tree)

    # Sort deterministically by line, col, rule_id
    warnings = sorted(visitor.warnings, key=lambda w: (w.line, w.col, w.rule_id))
    summary = {"HIGH": 0, "MEDIUM": 0, "LOW": 0}
    for w in warnings:
        summary[w.severity] = summary.get(w.severity, 0) + 1

    return AuditReport(
        language="python",
        supported=True,
        syntax_error=None,
        warnings=warnings,
        summary=summary,
    )


def audit_code(code: str, language: str = "python") -> AuditReport:
    """Audit code in the given language (full AST scan for Python, graceful note for C++)."""
    lang = language.lower().strip()
    if lang in ("py", "python"):
        return audit_python_code(code)
    return AuditReport(
        language="cpp" if lang in ("cpp", "c++", "cc", "cxx") else lang,
        supported=False,
        syntax_error=None,
        warnings=[],
        summary={"HIGH": 0, "MEDIUM": 0, "LOW": 0},
    )
