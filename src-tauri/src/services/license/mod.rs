// Subscription license (stackroost-backend, docs/INTEGRATION.md). Signing in with
// Google (`connect`) or a license key activates this Mac and returns an Ed25519-signed token listing what the plan
// unlocks. The token is verified locally, so opening the app needs no network;
// `core::capabilities` + `module_gate` enforce it, and `restrict` keeps
// background jobs inside the plan too.

pub mod connect;

use crate::core::error::{AppError, AppResult};
use crate::core::exec::{run, ExecOpts};
use base64::{engine::general_purpose::URL_SAFE_NO_PAD, Engine};
use ring::signature::{UnparsedPublicKey, ED25519};
use serde::{Deserialize, Serialize};
use serde_json::{json, Value};
use std::path::PathBuf;
use std::sync::Mutex;
use std::time::{Duration, SystemTime, UNIX_EPOCH};

const API_URL: &str = match option_env!("STACKROOST_API_URL") {
    Some(url) => url,
    None if cfg!(debug_assertions) => "http://localhost:4000",
    None => "https://stackroost.dpdns.org/api",
};
const WEBSITE_URL: &str = match option_env!("STACKROOST_WEBSITE_URL") {
    Some(url) => url,
    None if cfg!(debug_assertions) => "http://localhost:3000",
    None => "https://stackroost.dpdns.org",
};
/// Raw Ed25519 public key (base64url) of the PRODUCTION backend's
/// LICENSE_SIGNING_PUBLIC_KEY. Release builds always embed exactly this.
const RELEASE_PUBLIC_KEY: &str = "lqv3B6XJ5TYHqJvG0vmLyRv8ygVeXcrbKfNuVokVCkE";
/// Debug builds may verify a local backend's dev key instead, set at compile time:
/// `STACKROOST_LICENSE_PUBLIC_KEY=<raw b64url> npm start`. Never honoured in release.
const PUBLIC_KEY: &str = match option_env!("STACKROOST_LICENSE_PUBLIC_KEY") {
    Some(key) if cfg!(debug_assertions) => key,
    _ => RELEASE_PUBLIC_KEY,
};
const KEY_ID: &str = "k1";
const FILE_NAME: &str = "license.json";
/// Matches nothing, so an empty plan can't read as `module_enabled`'s "corrupt list → all on".
const LOCKED: &str = "__locked__";

#[derive(Debug, Clone, Default, Serialize, Deserialize)]
struct Stored {
    token: Option<String>,
}

#[derive(Debug, Clone, PartialEq, Eq, Deserialize)]
pub struct Claims {
    pub sub: String,
    pub dev: String,
    pub plan: Option<String>,
    pub modules: Vec<String>,
    pub features: Vec<String>,
    pub exp: i64,
}

#[derive(Debug, Clone, Serialize)]
#[serde(rename_all = "camelCase")]
pub struct LicenseStatus {
    /// False only in dev builds with no license, which run unlocked.
    pub enforced: bool,
    pub activated: bool,
    pub plan: Option<String>,
    pub modules: Vec<String>,
    pub features: Vec<String>,
    pub expires_at: Option<i64>,
}

/// Checks the token's signature, key id, device binding and expiry.
fn verify_token(token: &str, public_key: &[u8], device: &str, now: i64) -> Option<Claims> {
    let mut parts = token.split('.');
    let (header, payload, signature) = (parts.next()?, parts.next()?, parts.next()?);
    let head: Value = serde_json::from_slice(&URL_SAFE_NO_PAD.decode(header).ok()?).ok()?;
    if head["alg"] != "EdDSA" || head["kid"] != KEY_ID || parts.next().is_some() {
        return None;
    }
    UnparsedPublicKey::new(&ED25519, public_key)
        .verify(
            format!("{header}.{payload}").as_bytes(),
            &URL_SAFE_NO_PAD.decode(signature).ok()?,
        )
        .ok()?;
    let claims: Claims = serde_json::from_slice(&URL_SAFE_NO_PAD.decode(payload).ok()?).ok()?;
    (claims.dev == device && claims.exp > now).then_some(claims)
}

fn now() -> i64 {
    SystemTime::now()
        .duration_since(UNIX_EPOCH)
        .map_or(0, |d| d.as_secs() as i64)
}

fn parse_platform_uuid(ioreg: &str) -> Option<&str> {
    ioreg
        .lines()
        .find(|l| l.contains("\"IOPlatformUUID\""))?
        .rsplit('"')
        .nth(1)
}

/// Opaque per-Mac id: a salted hash, so the hardware UUID never leaves the machine.
fn device_id() -> Option<String> {
    let out = run(
        "/usr/sbin/ioreg",
        &["-rd1", "-cIOPlatformExpertDevice"],
        ExecOpts::default().with_timeout(Duration::from_secs(5)),
    )
    .ok()?;
    let uuid = parse_platform_uuid(&out.stdout_str)?;
    Some(
        blake3::hash(format!("stackroost-device:{uuid}").as_bytes())
            .to_hex()
            .to_string(),
    )
}

fn device_name() -> String {
    run(
        "/usr/sbin/scutil",
        &["--get", "ComputerName"],
        ExecOpts::default().with_timeout(Duration::from_secs(3)),
    )
    .map(|o| o.stdout_str.trim().chars().take(80).collect::<String>())
    .ok()
    .filter(|n| !n.is_empty())
    .unwrap_or_else(|| "Mac".into())
}

/// Backend envelope → data. License rejections become `Forbidden` (the caller
/// may drop the activation); everything else is transient and keeps it.
pub(crate) fn parse_response(body: &str) -> AppResult<Value> {
    if body.trim().is_empty() {
        return Ok(Value::Null); // 204
    }
    let v: Value = serde_json::from_str(body)
        .map_err(|_| AppError::Io("The license server sent an unreadable reply.".into()))?;
    if v["success"] == true {
        return Ok(v["data"].clone());
    }
    let message = v["error"]["message"]
        .as_str()
        .unwrap_or("License request failed.")
        .to_string();
    let code = v["error"]["code"].as_str().unwrap_or_default();
    Err(
        if code.starts_with("LICENSE_") || code == "DEVICE_LIMIT_REACHED" {
            AppError::Forbidden(message)
        } else {
            AppError::Io(message)
        },
    )
}

/// The Stackroost API origin (a runtime `STACKROOST_API_URL` wins, for local testing).
pub(crate) fn api_base() -> String {
    std::env::var("STACKROOST_API_URL").unwrap_or_else(|_| API_URL.to_string())
}

/// The website (a runtime `STACKROOST_WEBSITE_URL` wins, for local testing).
pub(crate) fn website_base() -> String {
    std::env::var("STACKROOST_WEBSITE_URL").unwrap_or_else(|_| WEBSITE_URL.to_string())
}

/// `host[:port]` of a base URL, without its path: what the network allow-list names.
pub(crate) fn host_of(base_url: &str) -> &str {
    let rest = base_url.split_once("://").map_or(base_url, |(_, r)| r);
    rest.split('/').next().unwrap_or(rest)
}

fn api(path: &str, body: &Value) -> AppResult<Value> {
    let base_url = api_base();
    crate::core::net::check_outbound_allowed(host_of(&base_url))?;
    // Body over stdin: license keys, codes and tokens must not appear in the process list.
    let out = run(
        "curl",
        &[
            "-sS",
            "--max-time",
            "15",
            "-X",
            "POST",
            "-H",
            "content-type: application/json",
            "--data-binary",
            "@-",
            &format!("{base_url}/v1/licenses/{path}"),
        ],
        ExecOpts::default()
            .with_timeout(Duration::from_secs(20))
            .with_stdin(body.to_string().into_bytes()),
    )
    .map_err(|_| {
        AppError::Io("Couldn't reach the license server. Check your connection.".into())
    })?;
    parse_response(&out.stdout_str)
}

pub(crate) fn app_version() -> &'static str {
    env!("CARGO_PKG_VERSION")
}

pub struct LicenseState {
    path: PathBuf,
    device: Option<String>,
    public_key: Vec<u8>,
    inner: Mutex<(Stored, Option<Claims>)>,
}

impl LicenseState {
    pub fn load(dir: PathBuf) -> Self {
        let path = dir.join(FILE_NAME);
        let stored: Stored = crate::core::store::load_store(&path);
        let state = Self {
            device: device_id(),
            public_key: URL_SAFE_NO_PAD.decode(PUBLIC_KEY).unwrap_or_default(),
            inner: Mutex::new((Stored::default(), None)),
            path,
        };
        let claims = state.verified(stored.token.as_deref());
        *state.lock() = (stored, claims);
        state
    }

    fn lock(&self) -> std::sync::MutexGuard<'_, (Stored, Option<Claims>)> {
        self.inner.lock().unwrap_or_else(|e| e.into_inner())
    }

    fn verified(&self, token: Option<&str>) -> Option<Claims> {
        verify_token(token?, &self.public_key, self.device.as_deref()?, now())
    }

    fn store(&self, stored: Stored) -> AppResult<()> {
        crate::core::store::save_store(&self.path, &stored, true)?;
        let claims = self.verified(stored.token.as_deref());
        *self.lock() = (stored, claims);
        Ok(())
    }

    fn enforced(stored: &Stored) -> bool {
        !cfg!(debug_assertions) || stored.token.is_some()
    }

    /// The current claims, unless they expired since they were verified.
    fn live(claims: &Option<Claims>) -> Option<&Claims> {
        claims.as_ref().filter(|c| c.exp > now())
    }

    pub fn status(&self) -> LicenseStatus {
        let guard = self.lock();
        let claims = Self::live(&guard.1);
        LicenseStatus {
            enforced: Self::enforced(&guard.0),
            activated: guard.0.token.is_some(),
            plan: claims.and_then(|c| c.plan.clone()),
            modules: claims.map(|c| c.modules.clone()).unwrap_or_default(),
            features: claims.map(|c| c.features.clone()).unwrap_or_default(),
            expires_at: claims.map(|c| c.exp),
        }
    }

    pub fn allows_module(&self, module: &str) -> bool {
        let guard = self.lock();
        !Self::enforced(&guard.0)
            || Self::live(&guard.1).is_some_and(|c| c.modules.iter().any(|m| m == module))
    }

    pub fn allows_feature(&self, feature: &str) -> bool {
        let guard = self.lock();
        !Self::enforced(&guard.0)
            || Self::live(&guard.1).is_some_and(|c| c.features.iter().any(|f| f == feature))
    }

    /// Settings as background jobs and the tray must see them: only licensed modules on.
    pub fn restrict(&self, settings: Option<Value>) -> Option<Value> {
        let status = self.status();
        status
            .enforced
            .then(|| apply_plan(settings.clone(), &status.modules))
            .or(settings)
    }

    pub fn activate(&self, license_key: &str) -> AppResult<LicenseStatus> {
        let key = license_key.trim();
        if key.len() < 10 || key.len() > 64 {
            return Err(AppError::InvalidName(
                "That license key is not valid.".into(),
            ));
        }
        self.unlock("activate", json!({ "licenseKey": key }))
    }

    /// "Continue with Google": signs in on the website and unlocks this Mac, no key needed.
    pub fn connect(&self) -> AppResult<LicenseStatus> {
        connect::run(
            &website_base(),
            |url| {
                run("/usr/bin/open", &[url], ExecOpts::default())
                    .map(|_| ())
                    .map_err(|_| AppError::Io("Couldn't open your browser.".into()))
            },
            |code, verifier| {
                self.unlock("connect", json!({ "code": code, "codeVerifier": verifier }))
            },
        )
    }

    /// Sends a credential with this Mac's details and keeps the token that comes back.
    fn unlock(&self, path: &str, mut body: Value) -> AppResult<LicenseStatus> {
        let device = self
            .device
            .as_deref()
            .ok_or_else(|| AppError::Io("Couldn't identify this Mac.".into()))?;
        body["deviceId"] = json!(device);
        body["deviceName"] = json!(device_name());
        body["appVersion"] = json!(app_version());
        let data = api(path, &body)?;
        let token = data["token"].as_str().unwrap_or_default();
        if self.verified(Some(token)).is_none() {
            return Err(AppError::Parse(
                "The license server sent an invalid token.".into(),
            ));
        }
        self.store(Stored {
            token: Some(token.to_string()),
        })?;
        Ok(self.status())
    }

    /// Fetches the current plan. A rejected token drops the activation; being
    /// offline keeps it, and the app stays usable until the token expires.
    pub fn refresh(&self) -> AppResult<LicenseStatus> {
        let stored = self.lock().0.clone();
        let Some(token) = stored.token.clone() else {
            return Ok(self.status());
        };
        match api(
            "refresh",
            &json!({ "token": token, "appVersion": app_version() }),
        ) {
            Ok(data) => {
                let token = data["token"].as_str().unwrap_or_default();
                if self.verified(Some(token)).is_none() {
                    return Err(AppError::Parse(
                        "The license server sent an invalid token.".into(),
                    ));
                }
                self.store(Stored {
                    token: Some(token.to_string()),
                })?;
            }
            Err(AppError::Forbidden(_)) => self.store(Stored::default())?,
            Err(e) => return Err(e),
        }
        Ok(self.status())
    }

    /// Frees this Mac's seat. Only a network failure keeps the local activation.
    /// Uses the token: it works however this Mac was unlocked, and after the key is replaced.
    pub fn deactivate(&self) -> AppResult<LicenseStatus> {
        let stored = self.lock().0.clone();
        if let Some(token) = &stored.token {
            match api("deactivate", &json!({ "token": token })) {
                Ok(_) | Err(AppError::Forbidden(_)) => {}
                Err(e) => return Err(e),
            }
        }
        self.store(Stored::default())?;
        Ok(self.status())
    }
}

fn apply_plan(settings: Option<Value>, licensed: &[String]) -> Value {
    let mut settings = settings.unwrap_or_else(|| json!({}));
    let chosen = settings["enabledModules"].as_array().cloned();
    let mut allowed: Vec<Value> = match chosen {
        Some(list) => list
            .into_iter()
            .filter(|m| m.as_str().is_some_and(|m| licensed.iter().any(|l| l == m)))
            .collect(),
        None => licensed.iter().map(|m| json!(m)).collect(),
    };
    if allowed.is_empty() {
        allowed.push(json!(LOCKED));
    }
    settings["enabledModules"] = Value::Array(allowed);
    settings
}

#[cfg(test)]
mod tests {
    use super::*;
    use crate::settings::{module_enabled, module_opted_in};
    use ring::rand::SystemRandom;
    use ring::signature::{Ed25519KeyPair, KeyPair};

    fn sign(pair: &Ed25519KeyPair, kid: &str, claims: &Value) -> String {
        let h = URL_SAFE_NO_PAD.encode(json!({ "alg": "EdDSA", "kid": kid }).to_string());
        let p = URL_SAFE_NO_PAD.encode(claims.to_string());
        let s = URL_SAFE_NO_PAD.encode(pair.sign(format!("{h}.{p}").as_bytes()));
        format!("{h}.{p}.{s}")
    }

    fn keypair() -> Ed25519KeyPair {
        let pkcs8 = Ed25519KeyPair::generate_pkcs8(&SystemRandom::new()).unwrap();
        Ed25519KeyPair::from_pkcs8(pkcs8.as_ref()).unwrap()
    }

    fn claims(exp: i64) -> Value {
        json!({ "sub": "lic", "dev": "mac-1", "plan": "pro", "modules": ["ports"], "features": [], "iat": 1, "exp": exp })
    }

    #[test]
    fn verifies_only_authentic_unexpired_tokens_for_this_mac() {
        let pair = keypair();
        let key = pair.public_key().as_ref();
        let token = sign(&pair, KEY_ID, &claims(100));
        assert_eq!(
            verify_token(&token, key, "mac-1", 50)
                .unwrap()
                .plan
                .as_deref(),
            Some("pro")
        );
        assert!(verify_token(&token, key, "mac-1", 100).is_none(), "expired");
        assert!(
            verify_token(&token, key, "other-mac", 50).is_none(),
            "copied to another Mac"
        );
        assert!(verify_token(&sign(&pair, "k2", &claims(100)), key, "mac-1", 50).is_none());
        assert!(verify_token(&token, keypair().public_key().as_ref(), "mac-1", 50).is_none());

        let forged = URL_SAFE_NO_PAD.encode(claims(9_999).to_string());
        let parts: Vec<&str> = token.split('.').collect();
        let tampered = format!("{}.{forged}.{}", parts[0], parts[2]);
        assert!(verify_token(&tampered, key, "mac-1", 50).is_none());
        assert!(verify_token("garbage", key, "mac-1", 50).is_none());
    }

    #[test]
    fn accepts_a_token_signed_by_the_backend() {
        // Produced by stackroost-backend's LicenseTokenSigner with a throwaway key.
        let key = URL_SAFE_NO_PAD.decode(fixture::PUBLIC_KEY).unwrap();
        let c = verify_token(fixture::TOKEN, &key, "device-0000000001", 50).unwrap();
        assert_eq!(c.plan.as_deref(), Some("max"));
        assert_eq!(c.modules, ["homebrew", "kafka"]);
        assert_eq!(c.features, ["maclean.deep_scan"]);
    }

    #[test]
    fn plan_limits_what_settings_report() {
        let on = json!({ "enabledModules": ["ports", "remote"] });
        let s = apply_plan(Some(on), &["ports".into()]);
        assert!(module_enabled(Some(&s), "ports"));
        assert!(!module_enabled(Some(&s), "remote"));
        assert!(!module_opted_in(Some(&s), "remote"));
    }

    #[test]
    fn no_plan_locks_everything_even_with_no_settings_file() {
        let s = apply_plan(None, &[]);
        assert!(!module_enabled(Some(&s), "homebrew"));
        assert!(!module_opted_in(Some(&s), "remote"));
    }

    #[test]
    fn license_errors_are_forbidden_and_others_are_transient() {
        let err = |code: &str| {
            parse_response(
                &json!({ "success": false, "error": { "code": code, "message": "m" } }).to_string(),
            )
            .unwrap_err()
        };
        assert!(matches!(err("LICENSE_INVALID"), AppError::Forbidden(_)));
        assert!(matches!(err("LICENSE_REVOKED"), AppError::Forbidden(_)));
        assert!(matches!(
            err("DEVICE_LIMIT_REACHED"),
            AppError::Forbidden(_)
        ));
        assert!(matches!(err("RATE_LIMITED"), AppError::Io(_)));
        assert!(matches!(parse_response("<html>"), Err(AppError::Io(_))));
        assert_eq!(parse_response("").unwrap(), Value::Null);
        assert_eq!(
            parse_response(r#"{"success":true,"data":{"a":1}}"#).unwrap()["a"],
            1
        );
    }

    #[test]
    fn release_servers_are_declared_by_host() {
        assert_eq!(
            host_of("https://stackroost.dpdns.org/api"),
            "stackroost.dpdns.org"
        );
        assert_eq!(host_of("http://localhost:4000"), "localhost:4000");
        let release = host_of("https://stackroost.dpdns.org/api");
        assert!(crate::core::net::check_outbound_allowed(release).is_ok());
        assert!(crate::core::net::check_outbound_allowed(host_of(API_URL)).is_ok());
    }

    #[test]
    fn a_file_from_before_google_sign_in_still_loads() {
        let old = r#"{"license_key":"SR-OLD","token":"t"}"#;
        let stored: Stored = serde_json::from_str(old).unwrap();
        assert_eq!(stored.token.as_deref(), Some("t"));
    }

    #[test]
    fn reads_the_platform_uuid() {
        let out = "  \"IOPlatformSerialNumber\" = \"X\"\n  \"IOPlatformUUID\" = \"ABC-123\"\n";
        assert_eq!(parse_platform_uuid(out), Some("ABC-123"));
        assert_eq!(parse_platform_uuid("nothing"), None);
    }

    // Against a local backend: LICENSE_KEY=SR-… cargo test license_live -- --ignored --nocapture
    #[test]
    #[ignore]
    fn license_live_activate_refresh_deactivate() {
        let key = std::env::var("LICENSE_KEY").unwrap();
        let dir = std::env::temp_dir().join(format!("sr-license-{}", std::process::id()));
        std::fs::create_dir_all(&dir).unwrap();
        let state = LicenseState::load(dir);
        let s = state.activate(&key).unwrap();
        println!("activated: {s:?}");
        assert!(s.plan.is_some());
        assert!(state.allows_module(&s.modules[0]));
        assert_eq!(state.refresh().unwrap().plan, s.plan);
        assert!(!state.deactivate().unwrap().activated);
    }

    /// Google sign-in against a running backend and website. The page to open is written to
    /// LICENSE_URL_FILE instead of opening a browser, so a script can drive it:
    /// LICENSE_URL_FILE=<path> cargo test license_live_connect -- --ignored --nocapture
    #[test]
    #[ignore]
    fn license_live_connect() {
        let url_file = std::env::var("LICENSE_URL_FILE").expect("LICENSE_URL_FILE");
        let dir = std::env::temp_dir().join(format!("sr-connect-{}", std::process::id()));
        std::fs::create_dir_all(&dir).unwrap();
        let state = LicenseState::load(dir.clone());
        let status = connect::run(
            &website_base(),
            |url| std::fs::write(&url_file, url).map_err(|e| AppError::Io(e.to_string())),
            |code, verifier| {
                state.unlock("connect", json!({ "code": code, "codeVerifier": verifier }))
            },
        )
        .unwrap();
        println!(
            "connected: plan {:?}, {} modules",
            status.plan,
            status.modules.len()
        );
        assert!(status.activated && state.allows_module(&status.modules[0]));
        assert_eq!(state.refresh().unwrap().plan, status.plan);
        assert!(!state.deactivate().unwrap().activated);
        let _ = std::fs::remove_dir_all(dir);
    }

    /// End-to-end against a running backend, one step per run so a script can
    /// change the subscription between steps (scripts/e2e/license-lifecycle.sh):
    /// LICENSE_DIR=<persistent dir> LICENSE_OP=activate|refresh|deactivate|status
    /// [LICENSE_KEY=…] cargo test license_live_step -- --ignored --nocapture
    #[test]
    #[ignore]
    fn license_live_step() {
        let dir = PathBuf::from(std::env::var("LICENSE_DIR").expect("LICENSE_DIR"));
        std::fs::create_dir_all(&dir).unwrap();
        let state = LicenseState::load(dir);
        let op = std::env::var("LICENSE_OP").expect("LICENSE_OP");
        let result = match op.as_str() {
            "activate" => state.activate(&std::env::var("LICENSE_KEY").expect("LICENSE_KEY")),
            "refresh" => state.refresh(),
            "deactivate" => state.deactivate(),
            "status" => Ok(state.status()),
            other => panic!("unknown LICENSE_OP {other}"),
        };
        let line = match result {
            Ok(s) => json!({
                "ok": true,
                "activated": s.activated,
                "plan": s.plan,
                "modules": s.modules,
                "features": s.features,
                "allowsKafka": state.allows_module("kafka"),
                "allowsHomebrew": state.allows_module("homebrew"),
            }),
            Err(e) => json!({ "ok": false, "error": e.to_string() }),
        };
        println!("LICENSE_RESULT {line}");
    }

    mod fixture {
        pub const PUBLIC_KEY: &str = "bToJFIBwzoPdqGklWM0Rg_Q1-y5Eco_nSE9YG1Aq9F0";
        pub const TOKEN: &str = "eyJhbGciOiJFZERTQSIsInR5cCI6IkpXVCIsImtpZCI6ImsxIn0.eyJzdWIiOiJsaWNfMSIsImRldiI6ImRldmljZS0wMDAwMDAwMDAxIiwicGxhbiI6Im1heCIsIm1vZHVsZXMiOlsiaG9tZWJyZXciLCJrYWZrYSJdLCJmZWF0dXJlcyI6WyJtYWNsZWFuLmRlZXBfc2NhbiJdLCJpYXQiOjEsImV4cCI6MTAwfQ.dOJSk3QlGatjVmMmnHTSCF2TBC680LKFyVTaUgTj3-O7kQ5KWTMnmzOMTn18fkIb8m7zMh5V_F4Llc2UQdpaAQ";
    }
}
