"""Unit tests for core.static_audit."""

from core.static_audit import audit_code, audit_python_code


def test_detects_mutable_default_arguments():
    code = """
def f(a=[], b={}, c=set(), *, d=[]):
    return len(a) + len(b) + len(c) + len(d)
"""
    report = audit_python_code(code)
    bb001 = [w for w in report.warnings if w.rule_id == "BB001"]
    assert len(bb001) == 4
    assert all(w.severity == "HIGH" for w in bb001)


def test_detects_shallow_copy_and_list_multiplication():
    code = """
import copy
def g(grid):
    a = grid[:]
    b = copy.copy(grid)
    c = grid.copy()
    matrix = [[0] * 3] * 4
    return a, b, c, matrix
"""
    report = audit_python_code(code)
    bb002 = [w for w in report.warnings if w.rule_id == "BB002"]
    assert len(bb002) >= 4
    assert any(w.severity == "HIGH" for w in bb002)


def test_detects_unused_variables_and_ignores_underscore():
    code = """
def h(x):
    _ignored = 123
    dead_var = x + 1
    used = x * 2
    return used
"""
    report = audit_python_code(code)
    bb003 = [w for w in report.warnings if w.rule_id == "BB003"]
    assert len(bb003) == 1
    assert "dead_var" in bb003[0].message


def test_detects_hardcoded_return_and_bare_except():
    code = """
def stub(n, arr):
    return 42

def safe_read():
    try:
        return int(input())
    except:
        return 0
"""
    report = audit_python_code(code)
    rule_ids = {w.rule_id for w in report.warnings}
    assert "BB004" in rule_ids
    assert "BB005" in rule_ids


def test_detects_builtin_shadow_lambda_and_is_literal():
    code = """
def weird():
    list = [1, 2, 3]
    funcs = [lambda: i for i in range(3)]
    if len(list) is 3:
        return funcs
    return []
"""
    report = audit_python_code(code)
    rule_ids = {w.rule_id for w in report.warnings}
    assert "BB006" in rule_ids
    assert "BB007" in rule_ids
    assert "BB008" in rule_ids


def test_handles_syntax_error_and_cpp_gracefully():
    bad = audit_python_code("def broken(:\n    pass\n")
    assert bad.syntax_error is not None
    assert bad.warnings == []

    cpp_rep = audit_code("int main() { return 0; }", language="cpp")
    assert cpp_rep.supported is False
    assert cpp_rep.warnings == []
