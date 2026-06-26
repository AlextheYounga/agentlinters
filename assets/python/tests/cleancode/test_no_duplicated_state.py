"""Test: no duplicated state literals.

Detects repeated path, env-var, and config-key string literals across
production source files. Repeating state in multiple files makes changes
easy to miss — these should live in one canonical constant.

Syntax-only: scans string literals without type inference.
"""

import re
from collections import defaultdict
from pathlib import Path

import pytest

PROJECT_ROOT = Path(__file__).resolve().parents[2]
SRC_DIRS = ["src", "app", "lib"]
IGNORE_DIRS = {"venv", ".venv", ".env", "node_modules", "dist", "build", "coverage", "__pycache__", "tests", "test"}
NOISE_VALUES = {".", "{}/", "{}"}

PATH_SUFFIXES = {".gpg", ".service", ".sh", ".socket", ".toml"}

_STRING_RE = re.compile(r"""(?:"(?:[^"\\]|\\.)*"|'(?:[^'\\]|\\.)*')""")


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


def _unescape(raw: str) -> str:
    return re.sub(r"\\(.)", r"\1", raw[1:-1])


def _string_literals(line: str) -> list[str]:
    return [_unescape(m.group(0)) for m in _STRING_RE.finditer(line)]


def _is_path_like(v: str) -> bool:
    return "/" in v or v.startswith(".") or any(v.endswith(s) for s in PATH_SUFFIXES)


def _is_env_var_like(v: str) -> bool:
    return len(v) >= 3 and v.replace("_", "").isalnum() and v.isupper()


def _is_config_like(v: str) -> bool:
    return "_" in v and v == v.lower() and all(c.isascii() and (c.islower() or c.isdigit() or c == "_") for c in v)


def _classify(v: str) -> str | None:
    if _is_path_like(v):
        return "path"
    if _is_env_var_like(v):
        return "env"
    if _is_config_like(v):
        return "config"
    return None


def _collect_duplicated_state() -> list[str]:
    seen: dict[str, list[str]] = defaultdict(list)

    for filepath in _find_source_files():
        code = filepath.read_text(encoding="utf-8")
        rel = str(filepath.relative_to(PROJECT_ROOT))

        for lineno, line in enumerate(code.splitlines(), 1):
            if "os.environ" in line or "os.getenv" in line:
                continue
            for value in _string_literals(line):
                kind = _classify(value)
                if not kind or value in NOISE_VALUES:
                    continue
                seen[f"{kind}:{value}"].append(f"{rel}:{lineno} {line.strip()}")

    violations: list[str] = []
    for key, hits in seen.items():
        if len(hits) < 2:
            continue
        files = {h.split(":")[0] for h in hits}
        if len(files) < 2:
            continue
        kind, value = key.split(":", 1)
        violations.append(f'  {kind} "{value}": {"; ".join(hits)}')

    return sorted(violations)


_VIOLATIONS = _collect_duplicated_state()


def test_no_duplicated_state() -> None:
    assert not _VIOLATIONS, f"Duplicated state literals found:\n" + "\n".join(_VIOLATIONS)
