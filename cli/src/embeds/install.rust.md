# Rust setup

Install Rust linting and formatting components:

```bash
rustup component add clippy rustfmt
```

Run clean-code tests:

```bash
cargo test cleancode_
```

The installer adds the `syn` dev-dependency needed by the Rust clean-code tests.
