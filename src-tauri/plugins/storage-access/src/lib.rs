//! Speicherzugriff für die App:
//! - Vollzugriff (`MANAGE_EXTERNAL_STORAGE`) prüfen und anfragen,
//! - einen Ordner wählen und als normalen Dateipfad zurückgeben.
//!
//! Auf Android übernimmt das `StorageAccessPlugin.kt`. Auf dem Desktop gilt der
//! Zugriff immer als gegeben, und die Ordnerwahl läuft über `tauri-plugin-dialog`.

use tauri::{
    AppHandle, Runtime,
    plugin::{Builder, TauriPlugin},
};

#[cfg(target_os = "android")]
mod android {
    use serde::Deserialize;
    use tauri::{AppHandle, Manager, Runtime, plugin::PluginHandle};

    pub struct StorageAccess<R: Runtime>(pub PluginHandle<R>);

    #[derive(Deserialize)]
    struct Granted {
        granted: bool,
    }

    #[derive(Deserialize)]
    struct Picked {
        path: Option<String>,
    }

    async fn run<R: Runtime, T: serde::de::DeserializeOwned>(
        app: &AppHandle<R>,
        command: &str,
    ) -> Result<T, String> {
        app.state::<StorageAccess<R>>()
            .0
            .run_mobile_plugin_async::<T>(command, ())
            .await
            .map_err(|e| e.to_string())
    }

    pub async fn granted<R: Runtime>(app: &AppHandle<R>, command: &str) -> Result<bool, String> {
        run::<R, Granted>(app, command).await.map(|r| r.granted)
    }

    pub async fn pick_folder<R: Runtime>(app: &AppHandle<R>) -> Result<Option<String>, String> {
        run::<R, Picked>(app, "pickFolder").await.map(|r| r.path)
    }
}

/// Hat die App Zugriff auf alle Dateien?
#[tauri::command]
async fn has_all_files_access<R: Runtime>(app: AppHandle<R>) -> Result<bool, String> {
    #[cfg(target_os = "android")]
    return android::granted(&app, "hasAllFilesAccess").await;
    #[cfg(not(target_os = "android"))]
    {
        let _ = app;
        Ok(true)
    }
}

/// Öffnet die Systemeinstellung „Zugriff auf alle Dateien“ für die App und
/// liefert nach der Rückkehr, ob der Zugriff jetzt erteilt ist.
#[tauri::command]
async fn request_all_files_access<R: Runtime>(app: AppHandle<R>) -> Result<bool, String> {
    #[cfg(target_os = "android")]
    return android::granted(&app, "requestAllFilesAccess").await;
    #[cfg(not(target_os = "android"))]
    {
        let _ = app;
        Ok(true)
    }
}

/// Lässt den Nutzer einen Ordner wählen und liefert dessen Dateipfad,
/// `None` bei Abbruch.
#[tauri::command]
async fn pick_folder<R: Runtime>(app: AppHandle<R>) -> Result<Option<String>, String> {
    #[cfg(target_os = "android")]
    return android::pick_folder(&app).await;

    #[cfg(not(any(target_os = "android", target_os = "ios")))]
    {
        use tauri_plugin_dialog::DialogExt;
        let (tx, rx) = std::sync::mpsc::channel();
        app.dialog().file().pick_folder(move |folder| {
            let _ = tx.send(folder);
        });
        let folder = tauri::async_runtime::spawn_blocking(move || rx.recv().ok().flatten())
            .await
            .map_err(|e| e.to_string())?;
        return folder
            .map(|f| f.into_path().map(|p| p.to_string_lossy().into_owned()))
            .transpose()
            .map_err(|e| e.to_string());
    }

    #[cfg(target_os = "ios")]
    {
        let _ = app;
        Err("Ordnerwahl auf iOS nicht umgesetzt".into())
    }
}

pub fn init<R: Runtime>() -> TauriPlugin<R> {
    Builder::new("storage-access")
        .invoke_handler(tauri::generate_handler![
            has_all_files_access,
            request_all_files_access,
            pick_folder
        ])
        .setup(|_app, _api| {
            #[cfg(target_os = "android")]
            {
                use tauri::Manager;
                let handle = _api.register_android_plugin(
                    "com.schubsi.captured_content_reader.storageaccess",
                    "StorageAccessPlugin",
                )?;
                _app.manage(android::StorageAccess(handle));
            }
            Ok(())
        })
        .build()
}
