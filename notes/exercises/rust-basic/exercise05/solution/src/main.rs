// Result<T, E>: either Ok(value) or Err(error). No exceptions,
// no null — the caller MUST deal with both arms.
fn port_from_env(s: &str) -> Result<u16, String> {
    s.parse::<u16>().map_err(|_| format!("not a port: {}", s))
}

fn main() -> Result<(), String> {
    for input in ["9999", "banana"] {
        match port_from_env(input) {
            Ok(port) => println!("{} -> port {}", input, port),
            Err(e) => println!("{} -> error: {}", input, e),
        }
    }
    // The ? operator: return the Err early if this fails.
    // (This only works because main returns Result here.)
    let _p = port_from_env("8080")?;
    // Option<T>: either Some(value) or None. No null pointer.
    let nums = [1, 3, 4, 7];
    match nums.iter().find(|n| *n % 2 == 0) {
        Some(n) => println!("first even: {}", n),
        None => println!("no even number"),
    }
    // unwrap_or: a default when it is None.
    let missing: Option<u16> = None;
    println!("port or default: {}", missing.unwrap_or(8080));
    Ok(())
}
