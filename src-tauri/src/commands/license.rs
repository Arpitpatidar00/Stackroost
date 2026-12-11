// Subscription license commands. `license_*` map to no module in
// `core::capabilities`: they must answer while every module is locked.

use crate::commands::blocking;
use crate::core::error::{AppError, AppResult};
use crate::core::mutation::{mutation, mutation_unattended, MutationSpec};
use crate::services::license::{LicenseState, LicenseStatus, WEBSITE_URL};
use tauri::{AppHandle, Manager, State};

#[tauri::command]
pub fn license_status(license: State<'_, LicenseState>) -> LicenseStatus {
    license.status()
}

#[tauri::command]
pub async fn license_activate(app: AppHandle, license_key: String) -> AppResult<LicenseStatus> {
    blocking(move || {
        let guard = mutation_unattended(MutationSpec::new(
            "Activate license",
            "Activate this Mac with your license key",
            "license_activate",
        ));
        let status = app.state::<LicenseState>().activate(&license_key)?;
        guard.success("activated");
        Ok(status)
    })
    .await
}

#[tauri::command]
pub async fn license_refresh(app: AppHandle) -> AppResult<LicenseStatus> {
    blocking(move || app.state::<LicenseState>().refresh()).await
}

#[tauri::command]
pub async fn license_deactivate(app: AppHandle) -> AppResult<LicenseStatus> {
    blocking(move || {
        let guard = mutation(
            &app,
            MutationSpec::new(
                "Remove the license from this Mac?",
                "Stackroost locks on this Mac and the seat becomes free for another one.",
                "Remove",
            )
            .destructive(true),
        )?;
        let status = app.state::<LicenseState>().deactivate()?;
        guard.success("deactivated");
        Ok(status)
    })
    .await
}

/// Opens the website's pricing, account or download page in the default browser
/// (`download` is the fallback when an in-app update can't install).
#[tauri::command]
pub async fn license_open_website(page: String) -> AppResult<()> {
    let url = match page.as_str() {
        "pricing" | "account" => format!("{WEBSITE_URL}/{page}"),
        "download" => format!("{WEBSITE_URL}/#download"),
        _ => return Err(AppError::InvalidName("unknown page".into())),
    };
    blocking(move || {
        crate::core::exec::run(
            "/usr/bin/open",
            &[url],
            crate::core::exec::ExecOpts::default(),
        )?;
        Ok(())
    })
    .await
}
