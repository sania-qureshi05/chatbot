"""Background job runner for training/validate/test scripts.

Long-running work (training in particular) cannot safely run inside a
single HTTP request, so this module launches the relevant training/*.py
script as a subprocess, tracks its status/log output in memory, and lets
the API poll for progress via GET /api/model/training/{training_id}.

This intentionally shells out to the same scripts documented in
training/README.md rather than reimplementing training logic in the
backend — the CLI and the API always do exactly the same thing.
"""
from __future__ import annotations

import asyncio
import re
import uuid
from dataclasses import dataclass, field
from pathlib import Path
from typing import Literal

JobStatus = Literal["queued", "running", "completed", "failed"]

REPO_ROOT = Path(__file__).resolve().parents[3]

_EPOCH_RE = re.compile(r"^\s*(\d+)/(\d+)\s")


@dataclass
class Job:
    id: str
    kind: str  # "train" | "validate" | "test"
    status: JobStatus = "queued"
    epoch: int | None = None
    total_epochs: int | None = None
    log_lines: list[str] = field(default_factory=list)
    error: str | None = None
    metrics: dict = field(default_factory=dict)
    process: asyncio.subprocess.Process | None = None

    def tail(self, n: int = 40) -> list[str]:
        return self.log_lines[-n:]


_jobs: dict[str, Job] = {}


def get_job(job_id: str) -> Job | None:
    return _jobs.get(job_id)


def list_jobs() -> list[Job]:
    return list(_jobs.values())


async def _stream_output(job: Job) -> None:
    assert job.process is not None and job.process.stdout is not None
    async for raw_line in job.process.stdout:
        line = raw_line.decode("utf-8", errors="replace").rstrip()
        if not line:
            continue
        job.log_lines.append(line)
        if job.kind == "train":
            match = _EPOCH_RE.match(line)
            if match:
                job.epoch = int(match.group(1))
                job.total_epochs = int(match.group(2))

    return_code = await job.process.wait()
    job.status = "completed" if return_code == 0 else "failed"
    if return_code != 0:
        job.error = f"Process exited with code {return_code}. See log_tail for details."


async def start_job(kind: str, args: list[str]) -> Job:
    job_id = str(uuid.uuid4())
    job = Job(id=job_id, kind=kind)
    _jobs[job_id] = job

    script = {
        "train": REPO_ROOT / "training" / "train.py",
        "validate": REPO_ROOT / "training" / "validate.py",
        "test": REPO_ROOT / "training" / "test.py",
    }[kind]

    cmd = ["python", str(script), *args]
    try:
        process = await asyncio.create_subprocess_exec(
            *cmd,
            cwd=str(REPO_ROOT),
            stdout=asyncio.subprocess.PIPE,
            stderr=asyncio.subprocess.STDOUT,
        )
    except FileNotFoundError as exc:
        job.status = "failed"
        job.error = f"Could not launch training process: {exc}"
        return job

    job.process = process
    job.status = "running"
    asyncio.create_task(_stream_output(job))
    return job
