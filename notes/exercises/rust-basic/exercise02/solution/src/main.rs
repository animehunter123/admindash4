fn main() {
    let title = "admindash4"; // &str (a string slice)
    let port = 9999;           // i32 (inferred integer)
    let fast = true;           // bool
    println!("{} runs on port {}, fast: {}", title, port, fast);
    // Shadowing: a NEW variable with the same name. The old one
    // is gone (this is not mutation — `port` was never `mut`).
    let port = 8080;
    println!("docker port: {}", port);
    // Types can be written out loud when it helps:
    let timeout_secs: u64 = 15;
    let ratio: f64 = 0.5;
    println!("timeout {}s, ratio {}", timeout_secs, ratio);
}
