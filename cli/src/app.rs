use std::collections::HashSet;

use anyhow::{Result, bail};
use clap::Parser;
use dialoguer::MultiSelect;
use std::path::Path;

use crate::args::{Cli, Commands, InstallArgs, parse_environment_list};
use crate::assets::{load_environments, read_setup_guide};
use crate::install::install_environment;
use crate::summary::{CopySummary, InstallMode};
use crate::utils::write_if_changed;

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
    for environment in &unique {
        summary.merge(install_environment(environment, &destination, install_mode, false)?);
    }

    copy_docs_lints(&destination, &mut summary)?;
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

fn print_setup_guides(environments: &[String]) -> Result<()> {
    if environments.is_empty() {
        return Ok(());
    }

    println!("\nManual setup instructions (run these yourself in project root):");

    for environment in environments {
        let guide = read_setup_guide(environment)?;
        println!("\n===== {environment} =====");
        println!("{guide}");
    }

    println!("\nDocumentation is available in ./docs/lints");
    Ok(())
}

fn print_install_summary(summary: &CopySummary) {
    if !summary.root_installed.is_empty() {
        println!("\nInstalled {} file(s) to project root:", summary.root_installed.len());
        for path in &summary.root_installed {
            println!("  - {path}");
        }
    }

    if !summary.redirected_to_linters.is_empty() {
        println!("\nRedirected {} colliding file(s) to '.linters':", summary.redirected_to_linters.len());
        for path in &summary.redirected_to_linters {
            println!("  - {path}");
        }
    }

    if !summary.skipped_identical.is_empty() {
        println!("\nSkipped {} unchanged file(s):", summary.skipped_identical.len());
        for path in &summary.skipped_identical {
            println!("  - {path}");
        }
    }

    if !summary.docs_installed.is_empty() {
        println!("\nInstalled {} documentation file(s) to project root:", summary.docs_installed.len());
        for path in &summary.docs_installed {
            println!("  - {path}");
        }
    }
}

fn copy_docs_lints(destination: &Path, summary: &mut CopySummary) -> Result<()> {
    eprintln!("DEBUG: copy_docs_lints called");
    let prefix = "docs/lints/";
    let mut found = false;

    for path in crate::assets::Assets::iter() {
        let path_str = path.as_ref();
        if !path_str.starts_with(prefix) {
            continue;
        }

        found = true;

        let relative = &path_str[prefix.len()..];
        if relative.is_empty() {
            continue;
        }

        let file = crate::assets::Assets::get(path_str).unwrap();
        let dest_path = destination.join(relative);

        let content = String::from_utf8_lossy(file.data.as_ref()).to_string();

        // Fill in the placeholder with installed lint files
        let content = if relative == "integration-prompt.md" {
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

            content.replace(
                "[LIST INSTALLED LINT FILES HERE - e.g., from cargo install or copied paths]",
                &installed_files,
            )
        } else {
            content
        };

        if write_if_changed(&dest_path, content.as_bytes())? {
            summary.docs_installed.push(relative.to_string());
        }
    }

    if !found {
        return Ok(());
    }

    // Debug: print summary.root_installed
    eprintln!("DEBUG: summary.root_installed = {:?}", summary.root_installed);

    Ok(())
}

#[cfg(test)]
mod tests {
    use super::*;
    use std::fs;

    #[test]
    fn copy_docs_lints_installs_documentation_files() {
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

        let mut summary = CopySummary::default();
        copy_docs_lints(&temp_dir, &mut summary).expect("copy docs");

        // Check that docs files were installed
        assert!(!summary.docs_installed.is_empty(), "Expected docs to be installed");

        let _ = fs::remove_dir_all(&temp_dir);
    }
}
