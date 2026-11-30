use std::fs::File;
use std::io::{BufRead, BufReader};

fn read_first_line(path: &str) -> Result<String, std::io::Error> {
    // TODO: open the file, read its first line, return it.
    // HINT: BufReader::new(file).lines().next()
    Ok(String::new())
}

fn main() -> Result<(), std::io::Error> {
    let line = read_first_line("Cargo.toml")?;
    println!("first line: {}", line);
    Ok(())
}
