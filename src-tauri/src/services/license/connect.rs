// "Continue with Google": the browser half of signing in (RFC 8252 loopback + PKCE).
// The website signs the user in and asks them to confirm, then sends the browser to
// a one-off listener on 127.0.0.1 with a short-lived code. The code only works with
// the verifier made here, which leaves this process only in the TLS request to the
// licence API, so a code seen by anyone else is useless.

use crate::core::error::{AppError, AppResult};
use base64::{engine::general_purpose::URL_SAFE_NO_PAD, Engine};
use std::io::{ErrorKind, Read, Write};
use std::net::{Ipv4Addr, TcpListener, TcpStream};
use std::sync::atomic::{AtomicBool, Ordering};
use std::sync::{Arc, Mutex};
use std::time::{Duration, Instant};

/// Signing in, perhaps creating a Google account on the way, takes a while.
const WAIT: Duration = Duration::from_secs(10 * 60);
const POLL: Duration = Duration::from_millis(150);
const MAX_REQUEST: usize = 8 * 1024;

/// The sign-in in progress, so Cancel (or a second click) can stop it.
static CURRENT: Mutex<Option<Arc<AtomicBool>>> = Mutex::new(None);

fn random_token() -> AppResult<String> {
    let mut bytes = [0u8; 32];
    ring::rand::SecureRandom::fill(&ring::rand::SystemRandom::new(), &mut bytes)
        .map_err(|_| AppError::Io("Couldn't start signing in.".into()))?;
    Ok(URL_SAFE_NO_PAD.encode(bytes))
}

fn challenge(verifier: &str) -> String {
    URL_SAFE_NO_PAD.encode(ring::digest::digest(
        &ring::digest::SHA256,
        verifier.as_bytes(),
    ))
}

/// The code from `GET /?code=…&state=… HTTP/1.1`, if it answers our own request.
fn parse_callback(request_line: &str, state: &str) -> Option<String> {
    let query = request_line.strip_prefix("GET /?")?.split(' ').next()?;
    let param = |name: &str| {
        query
            .split('&')
            .filter_map(|pair| pair.split_once('='))
            .find(|(key, _)| *key == name)
            .map(|(_, value)| value)
    };
    let code = param("code")?;
    let valid = (20..=1024).contains(&code.len())
        && code
            .bytes()
            .all(|b| b.is_ascii_alphanumeric() || matches!(b, b'.' | b'_' | b'-'));
    (param("state") == Some(state) && valid).then(|| code.to_string())
}

fn read_request_line(stream: &mut TcpStream) -> Option<String> {
    stream.set_nonblocking(false).ok()?;
    stream.set_read_timeout(Some(Duration::from_secs(2))).ok()?;
    stream
        .set_write_timeout(Some(Duration::from_secs(2)))
        .ok()?;
    let mut buf = Vec::new();
    let mut chunk = [0u8; 1024];
    while buf.len() < MAX_REQUEST && !buf.windows(4).any(|w| w == b"\r\n\r\n") {
        match stream.read(&mut chunk) {
            Ok(0) | Err(_) => break,
            Ok(n) => buf.extend_from_slice(&chunk[..n]),
        }
    }
    let text = String::from_utf8_lossy(&buf);
    text.lines().next().map(str::to_string)
}

/// Best effort: the sign-in has succeeded or failed already, whatever the browser shows.
fn respond(stream: &mut TcpStream, head: &str) {
    let _ = stream.write_all(
        format!("HTTP/1.1 {head}\r\nContent-Length: 0\r\nCache-Control: no-store\r\nConnection: close\r\n\r\n").as_bytes(),
    );
}

fn wait_for_code(
    listener: &TcpListener,
    state: &str,
    cancel: &AtomicBool,
    wait: Duration,
) -> AppResult<(String, TcpStream)> {
    let io = |_| AppError::Io("Couldn't start signing in.".into());
    listener.set_nonblocking(true).map_err(io)?;
    let deadline = Instant::now() + wait;
    loop {
        if cancel.load(Ordering::Relaxed) {
            return Err(AppError::Cancelled("Sign-in cancelled.".into()));
        }
        if Instant::now() >= deadline {
            return Err(AppError::Io(
                "Sign-in wasn't finished in the browser. Please try again.".into(),
            ));
        }
        match listener.accept() {
            Ok((mut stream, _)) => {
                let line = read_request_line(&mut stream).unwrap_or_default();
                match parse_callback(&line, state) {
                    Some(code) => return Ok((code, stream)),
                    // Anything else on this Mac that found the port.
                    None => respond(&mut stream, "404 Not Found"),
                }
            }
            Err(e) if e.kind() == ErrorKind::WouldBlock => std::thread::sleep(POLL),
            Err(_) => std::thread::sleep(POLL),
        }
    }
}

/// Opens `{website}/connect` with `open`, waits for the browser to come back, and trades
/// the code for a token with `exchange(code, verifier)`. The browser then shows the outcome.
pub fn run<T>(
    website: &str,
    open: impl FnOnce(&str) -> AppResult<()>,
    exchange: impl FnOnce(&str, &str) -> AppResult<T>,
) -> AppResult<T> {
    let cancel = begin();
    let result = run_with(website, &cancel, WAIT, open, exchange);
    let mut current = CURRENT.lock().unwrap_or_else(|e| e.into_inner());
    if current.as_ref().is_some_and(|c| Arc::ptr_eq(c, &cancel)) {
        *current = None;
    }
    result
}

/// Registers a new sign-in, stopping one already waiting.
fn begin() -> Arc<AtomicBool> {
    let cancel = Arc::new(AtomicBool::new(false));
    let previous = CURRENT
        .lock()
        .unwrap_or_else(|e| e.into_inner())
        .replace(cancel.clone());
    if let Some(previous) = previous {
        previous.store(true, Ordering::Relaxed);
    }
    cancel
}

pub fn cancel() {
    if let Some(current) = CURRENT.lock().unwrap_or_else(|e| e.into_inner()).take() {
        current.store(true, Ordering::Relaxed);
    }
}

fn run_with<T>(
    website: &str,
    cancel: &AtomicBool,
    wait: Duration,
    open: impl FnOnce(&str) -> AppResult<()>,
    exchange: impl FnOnce(&str, &str) -> AppResult<T>,
) -> AppResult<T> {
    let listener = TcpListener::bind((Ipv4Addr::LOCALHOST, 0))
        .map_err(|_| AppError::Io("Couldn't start signing in.".into()))?;
    let port = listener
        .local_addr()
        .map_err(|_| AppError::Io("Couldn't start signing in.".into()))?
        .port();
    let (state, verifier) = (random_token()?, random_token()?);
    open(&format!(
        "{website}/connect?port={port}&state={state}&challenge={}",
        challenge(&verifier)
    ))?;
    let (code, mut browser) = wait_for_code(&listener, &state, cancel, wait)?;
    let result = exchange(&code, &verifier);
    let status = if result.is_ok() { "done" } else { "failed" };
    respond(
        &mut browser,
        &format!("302 Found\r\nLocation: {website}/connect?status={status}"),
    );
    result
}

#[cfg(test)]
mod tests {
    use super::*;

    const CODE: &str = "eyJ1c2UiOiJhcHAifQ.abc_DEF-123";

    fn get(port: u16, path: &str) -> String {
        let mut s = TcpStream::connect((Ipv4Addr::LOCALHOST, port)).unwrap();
        s.write_all(format!("GET {path} HTTP/1.1\r\nHost: 127.0.0.1\r\n\r\n").as_bytes())
            .unwrap();
        let mut out = String::new();
        s.read_to_string(&mut out).unwrap();
        out
    }

    fn param(url: &str, name: &str) -> String {
        let (_, query) = url.split_once('?').unwrap();
        query
            .split('&')
            .find_map(|p| p.strip_prefix(&format!("{name}=")))
            .unwrap()
            .to_string()
    }

    /// Plays the browser: `visit(port, state)` runs on its own thread once the page is "opened".
    fn sign_in(
        visit: impl FnOnce(u16, String) -> String + Send + 'static,
        exchange: impl FnOnce(&str, &str) -> AppResult<String>,
    ) -> (AppResult<String>, String, String) {
        let mut browser = None;
        let mut opened = String::new();
        let result = run_with(
            "https://site.test",
            &AtomicBool::new(false),
            Duration::from_secs(10),
            |url| {
                opened = url.to_string();
                let (port, state) = (param(url, "port").parse().unwrap(), param(url, "state"));
                browser = Some(std::thread::spawn(move || visit(port, state)));
                Ok(())
            },
            exchange,
        );
        (result, browser.unwrap().join().unwrap(), opened)
    }

    #[test]
    fn pkce_challenge_matches_the_rfc_example() {
        assert_eq!(
            challenge("dBjftJeZ4CVP-mB92K27uhbUJU1p1r_wW1gFWFOEjXk"),
            "E9Melhoa2OwvFrEMTJguCHaoeK1t8URWbuGJSstw-cM"
        );
    }

    #[test]
    fn the_browser_brings_the_code_back_and_sees_the_outcome() {
        let (result, page, opened) = sign_in(
            |port, state| {
                // Strangers and wrong answers are ignored, not fatal.
                assert!(get(port, "/favicon.ico").starts_with("HTTP/1.1 404"));
                assert!(get(port, &format!("/?code={CODE}&state=wrong")).contains("404"));
                get(port, &format!("/?code={CODE}&state={state}"))
            },
            |code, verifier| {
                assert_eq!(code, CODE);
                Ok(verifier.to_string())
            },
        );
        assert_eq!(param(&opened, "challenge"), challenge(&result.unwrap()));
        assert!(opened.starts_with("https://site.test/connect?port="));
        assert!(page.contains("Location: https://site.test/connect?status=done\r\n"));
    }

    #[test]
    fn a_refused_code_is_reported_in_both_places() {
        let (result, page, _) = sign_in(
            |port, state| get(port, &format!("/?code={CODE}&state={state}")),
            |_, _| Err(AppError::Forbidden("active on 2 Macs".into())),
        );
        assert!(matches!(result, Err(AppError::Forbidden(_))));
        assert!(page.contains("status=failed\r\n"));
    }

    #[test]
    fn only_a_well_formed_answer_to_this_request_counts() {
        let line = |q: &str| format!("GET /?{q} HTTP/1.1");
        let ok = parse_callback(&line(&format!("code={CODE}&state=s")), "s");
        assert_eq!(ok.as_deref(), Some(CODE));
        for bad in [
            format!("code={CODE}&state=other"),
            format!("code={CODE}"),
            "code=short&state=s".to_string(),
            "code=has%20an%20escape%20in%20it&state=s".to_string(),
            format!("code={}&state=s", "a".repeat(1025)),
        ] {
            assert!(parse_callback(&line(&bad), "s").is_none(), "{bad}");
        }
        assert!(parse_callback(&format!("POST /?code={CODE}&state=s HTTP/1.1"), "s").is_none());
        assert!(parse_callback("", "s").is_none());
    }

    #[test]
    fn cancelling_and_waiting_too_long_both_stop() {
        let wait = |cancelled: bool| {
            run_with(
                "https://site.test",
                &AtomicBool::new(cancelled),
                Duration::ZERO,
                |_| Ok(()),
                |_, _| Ok(()),
            )
            .unwrap_err()
        };
        assert!(matches!(wait(true), AppError::Cancelled(_)));
        assert!(matches!(wait(false), AppError::Io(_)));
    }

    #[test]
    fn a_second_sign_in_replaces_the_first() {
        let first = begin();
        let second = begin();
        assert!(first.load(Ordering::Relaxed));
        assert!(!second.load(Ordering::Relaxed));
        cancel();
        assert!(second.load(Ordering::Relaxed));
    }
}
