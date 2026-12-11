// Phase 4 — ollama_models: saved local models WITHOUT waking the daemon.
// Reads manifest files directly (`ollama list` auto-starts the server — the
// watchman lesson). Sizing and manifest parsing extracted to shared storage engine
// `crate::services::storage_engines::ollama`.

use super::{Finding, Platform, Probe, Scope, Severity, Tag};
use crate::error::AppResult;
use crate::services::storage_engines::ollama as engine;
pub use engine::{
    delete_model as engine_delete_model, fix_confirmation, fmt_gb, scan_models, stats, ModelInfo,
    ModelStats, PerModel,
};

const UNIX: &[Platform] = &[Platform::MacOs];

pub const OLLAMA_MODELS: Probe = Probe {
    id: "ollama_models",
    scope: Scope::Disk,
    platforms: UNIX,
    available: engine::ollama_available,
    run: run_ollama_models,
};

/// One overview line + one row PER MODEL, each with a Delete fix.
fn run_ollama_models() -> Vec<Finding> {
    let models = engine::scan_models();
    if models.is_empty() {
        return vec![]; // installed but no models → nothing to report
    }
    let s = engine::stats(&models, super::claude::now_epoch());
    let any_stale = s.models.iter().any(|m| m.stale);
    let mut out = vec![Finding {
        probe_id: OLLAMA_MODELS.id,
        scope: OLLAMA_MODELS.scope,
        severity: if any_stale {
            Severity::Yellow
        } else {
            Severity::Green
        },
        tag: Tag::Storage,
        summary: format!(
            "{} ollama model{} · {}{}",
            s.models.len(),
            if s.models.len() == 1 { "" } else { "s" },
            engine::fmt_gb(s.total_bytes),
            if s.shared_bytes > 0 {
                format!(" ({} shared)", engine::fmt_gb(s.shared_bytes))
            } else {
                String::new()
            }
        ),
        explain: "Measured from manifests without waking the daemon; layers shared between \
                  models are counted once. Each model below can be deleted individually."
            .into(),
        guide: None,
        fix: None,
    }];
    for m in &s.models {
        let last_used = if m.in_use {
            "in use right now".to_string()
        } else if m.last_used_epoch > 0 {
            format!("last used {}", super::claude::ago(m.last_used_epoch))
        } else {
            "never used since pull".to_string()
        };
        out.push(Finding {
            probe_id: OLLAMA_MODELS.id,
            scope: OLLAMA_MODELS.scope,
            severity: if m.stale {
                Severity::Yellow
            } else {
                Severity::Green
            },
            tag: Tag::Storage,
            summary: format!(
                "{} · {} · {last_used}{}",
                m.name,
                engine::fmt_gb(m.bytes),
                if m.stale {
                    format!(" — {}d idle", m.age_days)
                } else {
                    String::new()
                }
            ),
            explain: format!(
                "Pulled {} ({}). \"Last used\" is when the weights were last read from disk \
                 (approximate). Deleting frees up to {} — layers shared with other models \
                 survive, `ollama rm` refcounts them safely. Before deleting, check nothing \
                 references this model in project configs or eval scripts.{}",
                super::claude::format_date(m.pulled_epoch),
                super::claude::ago(m.pulled_epoch),
                engine::fmt_gb(m.bytes),
                if m.in_use {
                    " A process is holding this model open right now, so no delete is offered."
                } else {
                    ""
                }
            ),
            guide: None,
            // No delete while something has the model loaded.
            fix: (!m.in_use).then(|| format!("ollama_rm:{}", m.name)),
        });
    }
    out
}

pub fn delete_model(model: &str) -> AppResult<String> {
    let res = engine::delete_model(model)?;
    super::claude::journal(&format!(
        r#"{{"tsEpoch":{},"action":"ollamaRm","model":"{model}"}}"#,
        super::claude::now_epoch()
    ));
    Ok(res)
}
