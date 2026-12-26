"""FastAPI backend for BreakBench Web UI."""

from __future__ import annotations

import platform
from pathlib import Path
from typing import Any

from fastapi import FastAPI, HTTPException
from fastapi.middleware.cors import CORSMiddleware
from fastapi.responses import FileResponse, HTMLResponse
from fastapi.staticfiles import StaticFiles
from pydantic import BaseModel, Field
from starlette.concurrency import run_in_threadpool

from core.fuzzer import SUPPORTED_STRATEGIES
from core.runner import find_cpp_compiler, run_stress_test
from core.static_audit import audit_code

PROJECT_ROOT = Path(__file__).resolve().parent.parent
WEB_DIST_DIR = PROJECT_ROOT / "web" / "dist"
EXAMPLES_DIR = PROJECT_ROOT / "examples"

app = FastAPI(
    title="BreakBench API",
    version="0.1.0",
    description="Zero-API local differential fuzzer, shrinker, and Python AST static auditor.",
)

app.add_middleware(
    CORSMiddleware,
    allow_origins=["http://localhost:5173", "http://127.0.0.1:5173", "http://localhost:8000", "http://127.0.0.1:8000"],
    allow_credentials=True,
    allow_methods=["*"],
    allow_headers=["*"],
)


class AuditRequest(BaseModel):
    code: str
    language: str = "python"


class RunRequest(BaseModel):
    target_code: str
    reference_code: str
    language: str = "python"
    ref_language: str | None = None
    num_tests: int = Field(default=100, ge=1, le=2000)
    timeout_ms: int = Field(default=2000, ge=50, le=30000)
    memory_limit_mb: int = Field(default=256, ge=16, le=4096)
    strategy: str = "auto"
    seed: int = 42
    shrink: bool = True
    custom_inputs: list[str] | None = None


@app.get("/api/health")
def health_check() -> dict[str, Any]:
    """Return local server health and available execution toolchains."""
    cpp_path = find_cpp_compiler()
    return {
        "status": "ok",
        "version": "0.1.0",
        "python_version": platform.python_version(),
        "os": platform.system(),
        "cpp_available": cpp_path is not None,
        "cpp_compiler": cpp_path,
        "strategies": list(SUPPORTED_STRATEGIES),
    }


@app.post("/api/audit")
async def api_audit(req: AuditRequest) -> dict[str, Any]:
    """Run static AST audit on submitted code."""
    report = await run_in_threadpool(audit_code, req.code, req.language)
    return report.to_dict()


@app.post("/api/run")
async def api_run(req: RunRequest) -> dict[str, Any]:
    """Run differential fuzzing, shrinking, and AST audit on target vs reference."""
    report = await run_in_threadpool(
        run_stress_test,
        target_code=req.target_code,
        reference_code=req.reference_code,
        language=req.language,
        ref_language=req.ref_language,
        num_tests=req.num_tests,
        timeout_ms=req.timeout_ms,
        memory_limit_mb=req.memory_limit_mb,
        strategy=req.strategy,
        seed=req.seed,
        shrink=req.shrink,
        custom_inputs=req.custom_inputs,
    )
    return report.to_dict()


@app.get("/api/examples")
def api_examples() -> dict[str, Any]:
    """List bundled buggy/reference example pairs for quick loading in the Web UI."""
    items: list[dict[str, Any]] = []
    if EXAMPLES_DIR.is_dir():
        for folder in sorted(EXAMPLES_DIR.iterdir()):
            if not folder.is_dir():
                continue
            py_bug = folder / "buggy.py"
            py_ref = folder / "ref.py"
            cpp_bug = folder / "buggy.cpp"
            cpp_ref = folder / "ref.cpp"
            if py_bug.is_file() and py_ref.is_file():
                items.append(
                    {
                        "id": folder.name,
                        "name": folder.name.replace("_", " ").title(),
                        "language": "python",
                        "target_code": py_bug.read_text(encoding="utf-8"),
                        "reference_code": py_ref.read_text(encoding="utf-8"),
                    }
                )
            elif cpp_bug.is_file() and cpp_ref.is_file():
                items.append(
                    {
                        "id": folder.name,
                        "name": folder.name.replace("_", " ").title(),
                        "language": "cpp",
                        "target_code": cpp_bug.read_text(encoding="utf-8"),
                        "reference_code": cpp_ref.read_text(encoding="utf-8"),
                    }
                )
    return {"examples": items}


# Mount built React static assets if present
if (WEB_DIST_DIR / "assets").is_dir():
    app.mount("/assets", StaticFiles(directory=str(WEB_DIST_DIR / "assets")), name="assets")


@app.get("/{full_path:path}")
def serve_spa(full_path: str) -> Any:
    """Serve the built React UI from web/dist, or a helpful fallback page."""
    if full_path.startswith("api/"):
        raise HTTPException(status_code=404, detail="API endpoint not found")

    if WEB_DIST_DIR.is_dir():
        candidate = (WEB_DIST_DIR / full_path).resolve()
        if full_path and candidate.is_file() and str(candidate).startswith(str(WEB_DIST_DIR.resolve())):
            return FileResponse(candidate)
        index_html = WEB_DIST_DIR / "index.html"
        if index_html.is_file():
            return FileResponse(index_html)

    return HTMLResponse(
        content=(
            "<!doctype html><html><body style='font-family:sans-serif;background:#0f172a;color:#e2e8f0;padding:2rem;'>"
            "<h1>BreakBench API Running</h1>"
            "<p>The React Web UI is not built yet. Run <code>npm install && npm run build</code> inside <code>web/</code>.</p>"
            "<p>API endpoints: <a style='color:#38bdf8' href='/api/health'>/api/health</a>, "
            "<code>POST /api/audit</code>, <code>POST /api/run</code></p>"
            "</body></html>"
        ),
        status_code=200,
    )
