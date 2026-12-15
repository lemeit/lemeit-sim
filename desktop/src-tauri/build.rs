fn write_if_changed(path:&str,data:&[u8]){
    if std::fs::read(path).ok().as_deref()!=Some(data){std::fs::write(path,data).expect("write generated icon");}
}
fn main(){
    for (folder, asset) in [("assets/", "welcome-brand.svg"), ("assets/", "welcome-flow.svg"), ("", "lemeit-signature.css")] {
        let source = format!("../../site/{folder}{asset}");
        println!("cargo:rerun-if-changed={source}");
        write_if_changed(&format!("../bootstrap/{asset}"), &std::fs::read(source).expect("read welcome asset"));
    }
    std::fs::create_dir_all("icons").expect("create icons");
    write_if_changed("icons/icon.png", include_bytes!("../assets/icon-desktop-512.png"));
    if std::env::var("CARGO_CFG_TARGET_OS").as_deref()==Ok("windows"){
        write_if_changed("icons/icon.ico", include_bytes!("../assets/icon-desktop.ico"));
    }
    tauri_build::try_build(
        tauri_build::Attributes::new()
            .app_manifest(tauri_build::AppManifest::new().commands(&[
                "save_project_copy", "open_project", "save_pdf", "startup_status", "retry_startup", "open_editor",
            ])),
    )
    .expect("configure Desktop permissions");
}
