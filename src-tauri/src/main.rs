// XPERIA PLAY ARCHIVE - native (Rust/Tauri) host.
//
// This wraps the prebuilt web bundle (../web) in a Tauri window backed by the
// system WebView2 runtime. The frontend assets are embedded into this binary at
// compile time, so the produced target/release/XperiaPlayArchive.exe is a single
// standalone executable. Being a native Rust binary (no .NET, no reflective
// loading, no dropped/launched child executable) it avoids the heuristic/ML
// antivirus false positives that unsigned .NET self-extractors attract.
#![cfg_attr(not(debug_assertions), windows_subsystem = "windows")]

fn main() {
    tauri::Builder::default()
        .run(tauri::generate_context!())
        .expect("error while running XPERIA PLAY ARCHIVE");
}
