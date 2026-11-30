#[tauri::command]
fn desktop_runtime_info(app: tauri::AppHandle) -> String {
    format!(
        "Version {} · {} / {}",
        app.package_info().version,
        std::env::consts::OS,
        std::env::consts::ARCH,
    )
}

pub fn run() {
    tauri::Builder::default()
        .invoke_handler(tauri::generate_handler![desktop_runtime_info])
        .run(tauri::generate_context!())
        .expect("failed to run the Watch desktop client");
}
