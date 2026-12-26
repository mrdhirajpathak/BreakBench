"""Integration tests for FastAPI endpoints and Typer CLI commands."""

from pathlib import Path

from fastapi.testclient import TestClient
from typer.testing import CliRunner

from api.server import app as fastapi_app
from cli.main import app as cli_app

ROOT = Path(__file__).resolve().parent.parent


def test_api_health_and_examples():
    client = TestClient(fastapi_app)
    health = client.get("/api/health")
    assert health.status_code == 200
    payload = health.json()
    assert payload["status"] == "ok"
    assert "python_version" in payload

    examples = client.get("/api/examples")
    assert examples.status_code == 200
    assert len(examples.json()["examples"]) == 4

    root_html = client.get("/")
    assert root_html.status_code == 200
    assert "BreakBench" in root_html.text


def test_api_audit_and_run():
    client = TestClient(fastapi_app)
    buggy = (ROOT / "examples" / "02_second_largest_py" / "buggy.py").read_text(encoding="utf-8")
    ref = (ROOT / "examples" / "02_second_largest_py" / "ref.py").read_text(encoding="utf-8")

    audit_resp = client.post("/api/audit", json={"code": buggy, "language": "python"})
    assert audit_resp.status_code == 200
    assert audit_resp.json()["total_warnings"] >= 1

    run_resp = client.post(
        "/api/run",
        json={
            "target_code": buggy,
            "reference_code": ref,
            "language": "python",
            "num_tests": 25,
            "timeout_ms": 1500,
            "strategy": "array",
            "shrink": True,
        },
    )
    assert run_resp.status_code == 200
    data = run_resp.json()
    assert data["status"] == "FAILED"
    assert data["first_failure"]["failure_type"] == "WRONG_ANSWER"
    assert data["first_failure"]["shrink_result"] is not None
    assert "benchmark_points" in data
    assert isinstance(data["benchmark_points"], list)
    assert len(data["benchmark_points"]) >= 1
    assert {"input_size", "target_ms", "ref_ms", "label"}.issubset(data["benchmark_points"][0].keys())


def test_api_run_custom_inputs_execute_first():
    client = TestClient(fastapi_app)
    buggy = (ROOT / "examples" / "01_max_subarray_py" / "buggy.py").read_text(encoding="utf-8")
    ref = (ROOT / "examples" / "01_max_subarray_py" / "ref.py").read_text(encoding="utf-8")

    # Pass a custom all-negative case that fails immediately as custom#1
    run_resp = client.post(
        "/api/run",
        json={
            "target_code": buggy,
            "reference_code": ref,
            "language": "python",
            "num_tests": 5,
            "timeout_ms": 1500,
            "strategy": "array",
            "shrink": True,
            "custom_inputs": ["   ", "2\n-5 -2\n", "1\n7\n"],
        },
    )
    assert run_resp.status_code == 200
    data = run_resp.json()
    assert data["custom_inputs_count"] == 2
    assert data["status"] == "FAILED"
    assert data["first_failure"]["test_label"] == "custom#1"
    assert data["cases_summary"][0]["label"] == "custom#1"
    assert data["cases_summary"][0]["is_custom"] is True


def test_cli_audit_and_run_commands():
    runner = CliRunner()
    buggy_path = str(ROOT / "examples" / "01_max_subarray_py" / "buggy.py")
    ref_path = str(ROOT / "examples" / "01_max_subarray_py" / "ref.py")

    audit_res = runner.invoke(cli_app, ["audit", buggy_path])
    assert audit_res.exit_code == 0
    assert "BB001" in audit_res.stdout

    run_res = runner.invoke(
        cli_app,
        ["run", buggy_path, "--ref", ref_path, "--tests", "20", "--timeout", "1500"],
    )
    assert run_res.exit_code == 1
    assert "WRONG_ANSWER" in run_res.stdout
    assert "Shrunk Minimal Input" in run_res.stdout
