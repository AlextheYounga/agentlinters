I found three high-value issues.

## 1. CLI implementation problems

The biggest bug: **the README usage probably does not match the actual CLI parser**. README says this works:

```bash
agentlinters --env rust --env python
agentlinters --list "rust,python"
```

But the Clap model puts `--env` and `--list` under an `install` subcommand:

```rust
pub enum Commands {
    Install(InstallArgs),
}
```

and the flags live inside `InstallArgs`.  So the real command shape appears to be:

```bash
agentlinters install --env rust --env python
agentlinters install --list "rust,python"
```

The current `run()` only defaults to interactive install when there is **no command at all**; it does not flatten install args onto the top-level CLI.  I would fix this either by updating the README/docs, or better, by making top-level `--env` / `--list` work because that is the nicer UX.

Second: **your install/build instructions look brittle because the Cargo project is under `cli/`**. The README says `cargo install --git https://github.com/AlextheYounga/agentlinters agentlinters`.  The manifest I found is `cli/Cargo.toml`, not root `Cargo.toml`.  Your project docs say `./cli/compile.sh`, but that script runs `cargo build --release` without `cd cli`, so it only works if launched from inside `cli/`, not from repo root.

Third: **collision behavior is not fully stable**. Single-environment installs redirect collisions to `.linters/{flattened_path}`, while multi-environment installs redirect to `.linters/{environment}/{relative_path}`.  That means running `javascript` alone today and `typescript` alone tomorrow can fight over `.linters/.oxlintrc.json`. I would always namespace redirected files by environment. It is simpler and safer:

```text
.linters/javascript/.oxlintrc.json
.linters/typescript/.oxlintrc.json
.linters/rust/Cargo.toml
```

Also, your docs writing path does not follow the same “never overwrite existing files” rule. `write_docs()` writes directly into `docs/lints/...` with `write_if_changed`, not redirect-on-collision.  That may be fine for generated docs, but it contradicts the README’s stronger “never overwrite your existing files” promise.
