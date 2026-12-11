mod files;

#[cfg_attr(mobile, tauri::mobile_entry_point)]
pub fn run() {
    let builder = tauri::Builder::default();
    // Ordnerauswahl auf dem Desktop, genutzt von storage-access
    #[cfg(desktop)]
    let builder = builder.plugin(tauri_plugin_dialog::init());

    builder
        .plugin(tauri_plugin_opener::init())
        .plugin(tauri_plugin_storage_access::init())
        .plugin(tauri_plugin_store::Builder::default().build())
        .invoke_handler(tauri::generate_handler![
            files::load_library,
            files::load_annotation_summaries,
            files::load_annotations,
            files::write_json,
            files::read_text,
            files::remove_file,
        ])
        .run(tauri::generate_context!())
        .expect("error while running tauri application");
}
