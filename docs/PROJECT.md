# Project Overview

A CLI tool (`agentlinters`) that embeds opinionated Clean Code-first linter configurations for 9 environments and installs them into a target project directory. It also generates integration prompts for AI coding agents so they can integrate the linters cleanly.

## Architecture

Single Rust binary using `rust-embed` to bundle assets at compile time. No external files needed at runtime.

### Dependencies

- **clap** 4.6 — CLI argument parsing (derive macros)
- **dialoguer** 0.12 — Interactive terminal prompts (MultiSelect)
- **rust-embed** 8.11 — Compile-time file embedding
- **toml_edit** 0.23 — Non-destructive TOML merging (Rust Cargo.toml only)
- **anyhow** 1 — Error handling

### Build

```bash
cd cli && cargo build --release
# or
cd cli && ./compile.sh
```

Output binary: `cli/agentlinters`

## CLI Usage

```bash
agentlinters
agentlinters install [OPTIONS]
```

- `install --env <ENVIRONMENT>` — Repeatable flag, specify one or more environments (e.g. `agentlinters install --env rust --env python`)
- `install --list <LIST>` — Comma-separated environments string (e.g. `agentlinters install --list "rust,python"`)

When run without flags, discovers all supported environments and opens an interactive `MultiSelect` prompt to let the user pick.

### Installation behavior

1. Iterates over embedded `assets/{environment}/` files
2. Copies each file to the current working directory relative to its asset path
3. **Existing project files are never overwritten** — collisions are redirected:
   - Single environment: `.linters/{flattened_path}` (separators → `__`)
   - Multiple environments: `.linters/{environment}/{relative_path}`
4. Uses `write_if_changed` to avoid unnecessary writes (checks content identity)
5. Prints setup guide (package install commands) to stdout per environment
6. Writes `docs/lints/README.md` and `docs/lints/{environment}/integration-prompt.md` when the generated content changes

### Rust special handling

The Rust installer (`install/rust.rs`) skips generic copy of `Cargo.toml`, instead:
- Parses existing or creates new `Cargo.toml`
- Merges `[lints.clippy]` from bundled assets
- Adds `[dev-dependencies.syn]` with version `"2"` and features `["full", "extra-traits", "visit"]`

## Supported Environments (9)

| Environment | Linter | Formatter | Clean code tests |
|---|---|---|---|
| javascript | OXLint | Oxfmt | 5 (suspicious fallback, unnecessary fallback, duplicated state, legacy terms, file too long) |
| typescript | OXLint | Oxfmt | 5 (suspicious fallback, unnecessary fallback, duplicated state, legacy terms, file too long) |
| react | OXLint (react config) | Oxfmt | — (inherits JS/TS tests) |
| vue | OXLint (vue config) | Oxfmt | — (inherits JS/TS tests) |
| python | Ruff + Pylint | Ruff | 5 (suspicious fallback, unnecessary fallback, duplicated state, legacy terms, file too long) |
| ruby | RuboCop | RuboCop | 5 (suspicious fallback, unnecessary fallback, duplicated state, legacy terms, file too long) |
| rust | Clippy | rustfmt | 6 (duplicated state, legacy terms, manufactured success, literal wrapped fallback, vague naming, file too long) |
| php | PHPStan | Pint | 5 (suspicious fallback, unnecessary fallback, duplicated state, legacy terms, file too long) |
| shell | ShellCheck | shfmt | 0 |

React and Vue are separate environments but share the same JS/TS OXLint infrastructure with framework-specific config files (`.oxlintrc.react.json`, `.oxlintrc.vue.json`).

### Clean code tests

Cross-language checks for anti-patterns:
- **Suspicious fallback**: try/catch (or begin/rescue) that returns success without rethrowing
- **Unnecessary fallback**: `??`/`||`/`or` with always-truthy/non-null left operand
- **Duplicated state**: string literals that look like paths, env vars, or config keys repeated across multiple files
- **Legacy terms**: code containing "legacy", "temporary", "hack", "workaround", "backcompat", or "deprecated"
- **File length**: source files must stay at or below 400 lines
- **Rust-only**: manufactured success (match arms), literal wrapped fallback (Some/Ok unwrap_or patterns), vague naming

Test frameworks vary by environment:
- Rust: `#[test]` with `syn` AST visitor (dev-dep added automatically)
- JS/TS: `node:test` with `@babel/parser`
- Python: `pytest` with `ast` module
- Ruby: `minitest` with `parser` gem
- PHP: `phpunit` with `nikic/php-parser`

## Asset Structure

```
assets/
├── {environment}/
│   ├── .linterconfig        # Linter/formatter config files
│   ├── .gitignore           # (python, ruby only)
│   └── tests/cleancode/     # Integration test files
```

All assets embedded via `rust-embed` in two groups:
- `Assets` — `../assets/` (linter configs + tests)
- `EmbeddedFiles` — `src/embeds/` (markdown guides + doc templates)

Embedded markdown files:
- `install.{environment}.md` — Per-environment setup guide (package install commands)
- `docs/README.md` — Template placed at `docs/lints/README.md`
- `docs/integration-prompt.md` — Agent prompt template placed at `docs/lints/{environment}/integration-prompt.md`

## Agent Integration Prompt

After installation, the CLI writes `docs/lints/{environment}/integration-prompt.md` with instructions for an AI agent to:
- Review linter rules in context of the existing project
- Scan for violations and fix systematically
- Document architectural changes
- Handle integration considerations (config conflicts, CI integration, Boy Scout Rule)

## Known Discrepancies (README vs. Reality)

The `README.md` table is out of date:

| Claimed | Actual |
|---|---|
| ESLint + Prettier for JS/TS/React/Vue | OXLint + Oxfmt |
| Dylint for Rust | Not present (no dylint directory or config) |
| HTML/Markdown/YAML/GraphQL configs | Not present |
| Directory layout uses `javascript/` subpaths | Assets are flatter, per-environment dirs |
| Python fallback checker | Pylint instead |
| PHP custom rules | Not present |

The README describes an earlier design intent. Current implementation uses OXLint as the JS/TS linter and does not include Prettier or ESLint configs.
