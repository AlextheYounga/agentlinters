"""Test: source files must stay at or below 400 lines.

Structural scan — no type inference needed.
"""

from pathlib import Path

import pytest

PROJECT_ROOT = Path(__file__).resolve().parents[2]
SRC_DIRS = ["src", "app", "lib"]
IGNORE_DIRS = {"venv", ".venv", ".env", "node_modules", "dist", "build", "coverage", "__pycache__", "tests", "test"}
MAX_LINES = 400


def _find_source_files() -> list[Path]:
    files = []
    for d in SRC_DIRS:
        src = PROJECT_ROOT / d
        if not src.is_dir():
            continue
        files.extend(
            path
            for path in src.rglob("*.py")
            if not any(part in IGNORE_DIRS for part in path.relative_to(PROJECT_ROOT).parts)
        )
    return files


_SOURCE_FILES = _find_source_files()


@pytest.mark.parametrize("filepath", _SOURCE_FILES, ids=lambda p: str(p.relative_to(PROJECT_ROOT)))
def test_file_too_long(filepath: Path) -> None:
    code = filepath.read_text(encoding="utf-8")
    parts = code.split("\n")
    line_count = 0 if code == "" else (len(parts) - 1 if parts[-1] == "" else len(parts))
    rel = str(filepath.relative_to(PROJECT_ROOT))

    assert line_count <= MAX_LINES, f"{rel}: {line_count} lines (max {MAX_LINES})"
