"""Test: no legacy-language smell terms.

Flags comments, docstrings, identifiers, and string literals that
describe code as `legacy`, `temporary`, `hack`, `workaround`,
`backcompat`, or `deprecated`.
"""

from pathlib import Path

import pytest

PROJECT_ROOT = Path(__file__).resolve().parents[2]
SRC_DIRS = ["src", "app", "lib"]
IGNORE_DIRS = {"venv", ".venv", ".env", "node_modules", "dist", "build", "coverage", "__pycache__", "tests", "test"}
LEGACY_TERMS = ["legacy", "temporary", "hack", "workaround", "backcompat", "deprecated"]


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
def test_no_legacy_terms(filepath: Path) -> None:
    code = filepath.read_text(encoding="utf-8")
    rel = str(filepath.relative_to(PROJECT_ROOT))

    violations: list[str] = []
    lower_lines = code.lower().splitlines()

    for lineno, (original, lower) in enumerate(zip(code.splitlines(), lower_lines), 1):
        found = [term for term in LEGACY_TERMS if term in lower]
        if not found:
            continue
        violations.append(f"  {rel}:{lineno}: {original.strip()} [{', '.join(found)}]")

    assert not violations, f"Legacy-language terms found:\n" + "\n".join(violations)
