fn main() {
    // Re-export OUT_DIR as rustc-env so `tauri::generate_context!()` can resolve
    // `env!("OUT_DIR")` at compile time of the main crate (cargo only sets OUT_DIR for
    // build scripts, not for the lib/bin being compiled).
    if let Ok(out_dir) = std::env::var("OUT_DIR") {
        println!("cargo:rustc-env=OUT_DIR={}", out_dir);
    }
}
