# Agent Linters

Linter configs with opinions. Strong ones. Built around Clean Code, because readable code beats clever code every time. Drop them into a project and your AI agent — or your human teammate — gets real guardrails out of the box. No hand-wavy "best practices" docs to argue about. The rules are the rules.

## What it is

A single Rust binary. Embeds everything at compile time. No runtime dependencies, no fetch step, no "please run `npm install` first" nonsense. You run `agentlinters`, it copies the right configs into your project, tells you what to install, and writes a prompt you can hand to an AI agent to finish the integration. That's it.

It will not overwrite your existing project files. Collisions go to `.linters/`. Generated docs live under `docs/lints/` and are updated when they change. The tool has manners.

## Supported environments

Nine of them. Each gets linter config, formatter config where applicable, and — for most — a couple of clean-code tests that catch the kind of fallbacks and dead branches that sneak in when nobody's watching.

| Environment | Linter | Formatter | Clean code tests |
|---|---|---|---|
| JavaScript | OXLint | Oxfmt | Suspicious fallback, unnecessary fallback |
| TypeScript | OXLint | Oxfmt | Suspicious fallback, unnecessary fallback |
| React | OXLint (react) | Oxfmt | Inherits JS/TS tests |
| Vue | OXLint (vue) | Oxfmt | Inherits JS/TS tests |
| Python | Ruff + Pylint | Ruff | Suspicious fallback, unnecessary fallback |
| Ruby | RuboCop | RuboCop | Suspicious fallback, unnecessary fallback |
| Rust | Clippy | rustfmt | Duplicated state, legacy terms, manufactured success, wrapped fallback, vague naming, file too long |
| PHP | PHPStan | Pint | Suspicious fallback, unnecessary fallback |
| Shell | ShellCheck | shfmt | — |

React and Vue ride on top of the JS/TS OXLint setup with framework-specific rule files. No separate ecosystems to wrangle.

## Usage

Install it:

```bash
cargo install --git https://github.com/AlextheYounga/agentlinters --path cli
```

Run it from any project directory:

```bash
agentlinters
```

You'll get a multi-select prompt. Pick what you want. Done.

Or skip the prompt:

```bash
agentlinters install --env rust --env python
agentlinters install --list "rust,python"
```

The CLI copies config files only. It does not install packages for you. It prints the commands you need to run. You run them. This is intentional — the tool places files, you own the project.

For Rust specifically, it merges `[lints.clippy]` into your existing `Cargo.toml` non-destructively and adds `syn` as a dev-dependency for the AST-based tests. Everything else is copy-and-go.

## Clean code tests

The linters catch the obvious stuff. The tests catch the sneaky stuff — the patterns that compile, pass, and still smell. Two checks run across most languages:

- **Suspicious fallback** — a catch block that swallows the error and returns success. No rethrow, no log, just pretend it didn't happen.
- **Unnecessary fallback** — `x ?? y` where `x` can never be null. Dead code dressed up as safety.

Rust goes further: duplicated state literals, legacy terminology ("hack", "workaround"), manufactured success in `match` arms, wrapped-literal fallbacks, vague naming, and a 400-line file cap. Boring code is the goal. These tests make boring code the path of least resistance.

Test harnesses match the environment: `#[test]` with `syn` for Rust, `node:test` with `@babel/parser` for JS/TS, `pytest` with `ast` for Python, `minitest` with `parser` for Ruby, `phpunit` with `nikic/php-parser` for PHP.

## Agent integration

After install, look in `docs/lints/{environment}/integration-prompt.md`. That's a prompt you can paste into your AI agent. It tells the agent what was installed, what to look for, and how to wire it into your project without making a mess. The CLI writes it for you.

## Philosophy

Clean Code, enforced. Not as a wiki page someone might read. As rules the compiler and linter actually check.

- **Small, focused functions** — complexity gates that push you toward extraction, not deeper nesting
- **No dead code** — unused imports, unreachable branches, commented-out cruft are errors, not warnings
- **Explicit over clever** — strict equality, required braces, no implicit coercion, no magic
- **Boy Scout Rule** — auto-fixable where the tool supports it, so every run leaves the code cleaner
- **Safety** — panics, unwraps, unsafe patterns, debug leftovers get denied

The price of admission is discipline. The reward is code you can actually read six months later.
