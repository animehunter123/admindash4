use std::fs::File;
use std::io::{BufRead, BufReader};

fn read_first_line(path: &str) -> Result<String, std::io::Error> {
    let file = File::open(path)?;
    let mut lines = BufReader::new(file).lines();
    match lines.next() {
        Some(line) => line,
        None => Ok(String::new()),
    }
}

fn main() -> Result<(), std::io::Error> {
    let line = read_first_line("Cargo.toml")?;
    println!("first line: {}", line);
    Ok(())
}
