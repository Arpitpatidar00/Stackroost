// Shared Ollama storage engine: manifests inspection, deduped blob sizing,
// atime-based last use, active in-use check, and safe `ollama rm` deletion.
// Never wakes the daemon during scans (the watchman rule).

use crate::error::{AppError, AppResult};
use std::collections::{HashMap, HashSet};
use std::fs;
use std::path::PathBuf;

const STALE_DAYS: u64 = 90;

pub fn manifests_dir() -> Option<PathBuf> {
    std::env::var_os("HOME")
        .map(PathBuf::from)
        .map(|h| h.join(".ollama").join("models").join("manifests"))
}

pub fn ollama_available() -> bool {
    manifests_dir().is_some_and(|d| d.is_dir())
}

#[derive(Debug, Clone, PartialEq, Eq)]
pub struct ModelInfo {
    pub name: String,
    pub digests: Vec<(String, u64)>,
    pub pulled_epoch: u64,
    /// Last READ of the model's weights blob (atime) — approximate, 0 when unavailable.
    pub last_used_epoch: u64,
    /// Weights blob currently open by some process (`lsof -t <file>`).
    pub in_use: bool,
}

/// blobs/sha256-<hex> file for a manifest digest ("sha256:<hex>").
pub fn blob_path(digest: &str) -> Option<PathBuf> {
    let file = digest.replace(':', "-");
    std::env::var_os("HOME")
        .map(PathBuf::from)
        .map(|h| h.join(".ollama").join("models").join("blobs").join(file))
}

/// stat() only — never opens the blob, preserving atime.
pub fn blob_atime_epoch(digest: &str) -> u64 {
    blob_path(digest)
        .and_then(|p| fs::metadata(p).ok())
        .and_then(|m| m.accessed().ok())
        .and_then(|t| t.duration_since(std::time::UNIX_EPOCH).ok())
        .map_or(0, |d| d.as_secs())
}

/// Is any process holding the blob open right now? `lsof -t <file>` is read-only.
pub fn blob_in_use(digest: &str) -> bool {
    let Some(path) = blob_path(digest) else {
        return false;
    };
    crate::core::exec::run(
        "lsof",
        &["-t", &path.to_string_lossy()],
        crate::core::exec::ExecOpts::default().with_timeout(std::time::Duration::from_secs(5)),
    )
    .is_ok_and(|o| !o.stdout.is_empty())
}

/// The weights layer = the largest blob the manifest references.
pub fn weights_digest(digests: &[(String, u64)]) -> Option<&str> {
    digests
        .iter()
        .max_by_key(|(_, size)| *size)
        .map(|(d, _)| d.as_str())
}

/// OCI-style manifest → (digest, size) of every referenced blob.
pub fn parse_manifest(raw: &str) -> Option<Vec<(String, u64)>> {
    let v: serde_json::Value = serde_json::from_str(raw).ok()?;
    let mut out = Vec::new();
    let mut push = |item: &serde_json::Value| -> Option<()> {
        let digest = item.get("digest")?.as_str()?.to_string();
        let size = item.get("size")?.as_u64()?;
        out.push((digest, size));
        Some(())
    };
    push(v.get("config")?)?;
    for layer in v.get("layers")?.as_array()? {
        push(layer)?;
    }
    Some(out)
}

/// Walk manifests/<registry>/<namespace>/<model>/<tag> files.
pub fn scan_models() -> Vec<ModelInfo> {
    let Some(root) = manifests_dir() else {
        return vec![];
    };
    let mut models = Vec::new();
    let mut stack = vec![(root.clone(), 0usize)];
    while let Some((dir, depth)) = stack.pop() {
        let Ok(rd) = fs::read_dir(&dir) else { continue };
        for entry in rd.filter_map(Result::ok) {
            let path = entry.path();
            let name = entry.file_name().to_string_lossy().into_owned();
            if name.starts_with('.') {
                continue; // .DS_Store and friends
            }
            if path.is_dir() {
                stack.push((path, depth + 1));
            } else if depth >= 3 {
                // <registry>/<namespace>/<model>/<tag>
                let Ok(raw) = fs::read_to_string(&path) else {
                    continue;
                };
                let Some(digests) = parse_manifest(&raw) else {
                    continue;
                };
                let model = dir.file_name().map(|n| n.to_string_lossy().into_owned());
                let Some(model) = model else { continue };
                let weights = weights_digest(&digests).map(str::to_string);
                let pulled_epoch = path
                    .metadata()
                    .ok()
                    .and_then(|m| m.modified().ok())
                    .and_then(|t| t.duration_since(std::time::UNIX_EPOCH).ok())
                    .map_or(0, |d| d.as_secs());
                models.push(ModelInfo {
                    name: format!("{model}:{name}"),
                    pulled_epoch,
                    last_used_epoch: weights.as_deref().map_or(0, blob_atime_epoch),
                    in_use: weights.as_deref().is_some_and(blob_in_use),
                    digests,
                });
            }
        }
    }
    models.sort_by(|a, b| a.name.cmp(&b.name));
    models
}

#[derive(Debug, Clone, PartialEq, Eq)]
pub struct PerModel {
    pub name: String,
    pub bytes: u64,
    pub age_days: u64,
    pub stale: bool,
    pub last_used_epoch: u64,
    pub pulled_epoch: u64,
    pub in_use: bool,
}

#[derive(Debug, Clone, PartialEq, Eq)]
pub struct ModelStats {
    pub total_bytes: u64,
    pub shared_bytes: u64,
    pub models: Vec<PerModel>,
}

/// Blob-dedupe across models: total = unique blob bytes; shared = bytes that
/// more than one model references (counted once).
pub fn stats(models: &[ModelInfo], now_epoch: u64) -> ModelStats {
    let mut refcount: HashMap<&str, (u64, u32)> = HashMap::new();
    for m in models {
        for (digest, size) in &m.digests {
            let e = refcount.entry(digest).or_insert((*size, 0));
            e.1 += 1;
        }
    }
    let total_bytes: u64 = refcount.values().map(|(s, _)| s).sum();
    let shared_bytes: u64 = refcount
        .values()
        .filter(|(_, n)| *n > 1)
        .map(|(s, _)| s)
        .sum();

    let per = models
        .iter()
        .map(|m| {
            let unique: HashSet<&str> = m.digests.iter().map(|(d, _)| d.as_str()).collect();
            let bytes: u64 = unique
                .iter()
                .filter_map(|d| refcount.get(*d).map(|(s, _)| *s))
                .sum();
            let reference = if m.last_used_epoch > 0 {
                m.last_used_epoch
            } else {
                m.pulled_epoch
            };
            let age_days = now_epoch.saturating_sub(reference) / 86_400;
            PerModel {
                name: m.name.clone(),
                bytes,
                age_days,
                stale: age_days > STALE_DAYS && !m.in_use,
                last_used_epoch: m.last_used_epoch,
                pulled_epoch: m.pulled_epoch,
                in_use: m.in_use,
            }
        })
        .collect();
    ModelStats {
        total_bytes,
        shared_bytes,
        models: per,
    }
}

pub fn fix_confirmation(model: &str) -> (String, String) {
    (
        format!("Delete {model}?"),
        "Runs `ollama rm` — layers shared with other models are kept. Re-pulling the model \
         downloads it again."
            .into(),
    )
}

/// Delete a model via `ollama rm`. Re-validates against installed models.
pub fn delete_model(model: &str) -> AppResult<String> {
    if !scan_models().iter().any(|m| m.name == model) {
        return Err(AppError::NotFound(format!("no such model: {model}")));
    }
    crate::core::exec::run(
        "ollama",
        &["rm", model],
        crate::core::exec::ExecOpts::default(),
    )?;
    Ok(format!(
        "Deleted {model} — shared layers (if any) were kept for other models"
    ))
}

pub fn fmt_gb(bytes: u64) -> String {
    let gb = bytes as f64 / 1e9;
    if gb >= 1.0 {
        format!("{gb:.1} GB")
    } else {
        format!("{:.0} MB", bytes as f64 / 1e6)
    }
}

#[cfg(test)]
mod tests {
    use super::*;

    const MANIFEST: &str = r#"{
      "schemaVersion": 2,
      "config": {"digest": "sha256:cfg", "size": 487},
      "layers": [
        {"digest": "sha256:model", "size": 1929903072},
        {"digest": "sha256:tmpl", "size": 1615}
      ]
    }"#;

    #[test]
    fn parses_manifest_blobs() {
        let blobs = parse_manifest(MANIFEST).unwrap();
        assert_eq!(blobs.len(), 3);
        assert_eq!(blobs[1], ("sha256:model".into(), 1_929_903_072));
        assert!(parse_manifest(r#"{"layers": "nope"}"#).is_none());
        assert!(parse_manifest("garbage").is_none());
    }

    #[test]
    fn dedupes_shared_blobs_and_flags_stale() {
        let a = ModelInfo {
            name: "a:latest".into(),
            digests: vec![("s:shared".into(), 100), ("s:a".into(), 10)],
            pulled_epoch: 1_000_000,
            last_used_epoch: 0,
            in_use: false,
        };
        let b = ModelInfo {
            name: "b:latest".into(),
            digests: vec![("s:shared".into(), 100), ("s:b".into(), 20)],
            pulled_epoch: 1_000_000,
            last_used_epoch: 1_000_000 + 86_400 * 199,
            in_use: false,
        };
        let c = ModelInfo {
            name: "c:latest".into(),
            digests: vec![("s:c".into(), 5)],
            pulled_epoch: 1_000_000,
            last_used_epoch: 0,
            in_use: true,
        };
        let now = 1_000_000 + 86_400 * 200;
        let s = stats(&[a, b, c], now);
        assert_eq!(s.total_bytes, 135, "shared blob counted once");
        assert_eq!(s.shared_bytes, 100);
        assert!(s.models[0].stale, "old + unused → stale");
        assert!(!s.models[1].stale, "recently USED beats old pull date");
        assert!(!s.models[2].stale, "in use → never stale");
        assert_eq!(s.models[0].bytes, 110, "per-model = its own unique view");
    }

    #[test]
    fn delete_rejects_unknown_models_before_spawning() {
        assert!(delete_model("definitely-not-installed:v0").is_err());
    }
}
