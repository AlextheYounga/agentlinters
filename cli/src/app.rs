use std::collections::HashSet;
use std::path::Path;

use anyhow::{Result, bail};
use clap::Parser;
use dialoguer::MultiSelect;

use crate::args::{Cli, Commands, InstallArgs, parse_environment_list};
use crate::assets::{load_environments, read_doc_template, read_setup_guide};
use crate::install::install_environment;
use crate::summary::{CopySummary, InstallMode};
use crate::utils::{style, write_if_changed};

pub fn run() -> Result<()> {
    let cli = Cli::parse();

    match cli.command {
        Some(Commands::Install(args)) => install(args),
        None => install(InstallArgs { environments: vec![], env_list: None }),
    }
}

fn install(args: InstallArgs) -> Result<()> {
    let supported = load_environments()?;
    let mut chosen = args.environments;

    if let Some(list) = args.env_list {
        chosen.extend(parse_environment_list(&list));
    }

    if chosen.is_empty() {
        chosen = prompt_for_environments(&supported)?;
    }

    let mut seen = HashSet::new();
    let unique: Vec<String> = chosen.into_iter().filter(|environment| seen.insert(environment.clone())).collect();

    validate_environments(&unique, &supported)?;

    let destination = std::env::current_dir()?;
    let install_mode =
        if unique.len() > 1 { InstallMode::MultipleEnvironments } else { InstallMode::SingleEnvironment };

    let mut summary = CopySummary::default();
    let mut env_summaries: Vec<(String, CopySummary)> = Vec::new();
    for environment in &unique {
        let env_summary = install_environment(environment, &destination, install_mode, false)?;
        env_summaries.push((environment.clone(), env_summary));
    }
    for (_, env_summary) in &env_summaries {
        summary.merge(env_summary.clone());
    }

    write_docs(&destination, &env_summaries)?;
    print_install_summary(&summary);
    print_setup_guides(&unique)?;
    Ok(())
}

fn prompt_for_environments(environments: &[String]) -> Result<Vec<String>> {
    let selections = MultiSelect::new().with_prompt("Select environments to install").items(environments).interact()?;

    if selections.is_empty() {
        bail!("No environments selected.");
    }

    Ok(selections.iter().map(|&index| environments[index].clone()).collect())
}

fn validate_environments(environments: &[String], supported: &[String]) -> Result<()> {
    let unknown: Vec<&str> = environments
        .iter()
        .filter(|environment| !supported.iter().any(|candidate| candidate == *environment))
        .map(|environment| environment.as_str())
        .collect();

    if !unknown.is_empty() {
        let supported = supported.join(", ");
        let invalid = unknown.join(", ");
        bail!("Unknown environment(s): {invalid}. Supported values: {supported}");
    }

    Ok(())
}

fn environment_label(environment: &str) -> String {
    match environment {
        "javascript" => "JavaScript".to_string(),
        "typescript" => "TypeScript".to_string(),
        "python" => "Python".to_string(),
        "ruby" => "Ruby".to_string(),
        "rust" => "Rust".to_string(),
        "php" => "PHP".to_string(),
        "shell" => "Shell".to_string(),
        "react" => "React".to_string(),
        "vue" => "Vue".to_string(),
        other => other.to_string(),
    }
}

fn print_setup_guides(environments: &[String]) -> Result<()> {
    if environments.is_empty() {
        return Ok(());
    }

    println!("\n{}", style("Manual setup instructions (run these yourself in project root):", "\x1b[1;34m"));

    for environment in environments {
        let guide = read_setup_guide(environment)?;
        println!("\n{}", style(format!("===== {environment} ====="), "\x1b[1;36m"));
        println!("{guide}");
        let language = environment_label(environment);
        let prompt_path = format!("./docs/lints/{environment}/integration-prompt.md");
        println!(
            "{} {}",
            style("Agent prompt:", "\x1b[1;33m"),
            style(
                format!(
                    "Read {prompt_path} for the full integration prompt and use it to integrate the installed {language} linters."
                ),
                "\x1b[1;36m"
            )
        );
    }

    println!("\n{}", style("Integration prompts installed to ./docs/lints/", "\x1b[1;35m"));

    for environment in environments {
        println!("  {}", style(format!("./docs/lints/{environment}/integration-prompt.md"), "\x1b[1;36m"));
    }

    Ok(())
}

fn print_install_summary(summary: &CopySummary) {
    if !summary.root_installed.is_empty() {
        println!("\n{}", style(format!("Installed {} file(s) to project root:", summary.root_installed.len()), "\x1b[1;32m"));
        for path in &summary.root_installed {
            println!("  - {}", style(path, "\x1b[1;36m"));
        }
    }

    if !summary.redirected_to_linters.is_empty() {
        println!("\n{}", style(format!("Redirected {} colliding file(s) to '.linters':", summary.redirected_to_linters.len()), "\x1b[1;33m"));
        for path in &summary.redirected_to_linters {
            println!("  - {}", style(path, "\x1b[1;36m"));
        }
    }

    if !summary.skipped_identical.is_empty() {
        println!("\n{}", style(format!("Skipped {} unchanged file(s):", summary.skipped_identical.len()), "\x1b[2;37m"));
        for path in &summary.skipped_identical {
            println!("  - {}", style(path, "\x1b[1;36m"));
        }
    }
}

fn write_docs(destination: &Path, env_summaries: &[(String, CopySummary)]) -> Result<()> {
    let docs_dir = destination.join("docs").join("lints");

    // Write README.md
    let readme_content = read_doc_template("README.md")?;
    write_if_changed(&docs_dir.join("README.md"), readme_content.as_bytes())?;

    // Write one integration-prompt.md per installed environment
    for (environment, summary) in env_summaries {
        let template = read_doc_template("integration-prompt.md")?;

        let installed_files = if !summary.root_installed.is_empty() {
            summary
                .root_installed
                .iter()
                .map(|f| format!("  - {f}"))
                .collect::<Vec<_>>()
                .join("\n")
        } else {
            "  (No lint config files were installed)".to_string()
        };

        let content = template.replace(
            "[LIST INSTALLED LINT FILES HERE - e.g., from cargo install or copied paths]",
            &installed_files,
        );

        let env_dir = docs_dir.join(environment);
        let dest_path = env_dir.join("integration-prompt.md");
        write_if_changed(&dest_path, content.as_bytes())?;
    }

    Ok(())
}

#[cfg(test)]
mod tests {
    use super::*;
    use std::fs;

    #[test]
    fn write_docs_installs_integration_prompts() {
        let unique = format!(
            "agentlinters_test_docs_{}_{}",
            std::process::id(),
            std::time::SystemTime::now()
                .duration_since(std::time::UNIX_EPOCH)
                .expect("clock")
                .as_nanos()
        );
        let temp_dir = std::env::temp_dir().join(unique);
        fs::create_dir_all(&temp_dir).expect("create temp dir");

        let env_summaries = vec![(
            "javascript".to_string(),
            CopySummary {
                root_installed: vec![".oxlintrc.json".to_string()],
                ..Default::default()
            },
        )];

        write_docs(&temp_dir, &env_summaries).expect("write docs");

        let prompt_path = temp_dir.join("docs").join("lints").join("javascript").join("integration-prompt.md");
        assert!(prompt_path.exists(), "Expected integration prompt to exist at {prompt_path:?}");

        let readme_path = temp_dir.join("docs").join("lints").join("README.md");
        assert!(readme_path.exists(), "Expected README to exist at {readme_path:?}");

        let content = fs::read_to_string(&prompt_path).expect("read prompt");
        assert!(content.contains(".oxlintrc.json"), "Prompt should contain the installed file list");

        let _ = fs::remove_dir_all(&temp_dir);
    }
}
