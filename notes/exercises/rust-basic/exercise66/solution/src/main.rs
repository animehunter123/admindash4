use std::fs::File;
use std::io::{BufRead, BufReader};

fn main() -> Result<(), std::io::Error> {
    std::fs::write("panels.txt", "board\nwidgets\nkanban\n")?;
    let file = File::open("panels.txt")?;
    for (i, line) in BufReader::new(file).lines().enumerate() {
        println!("{}. {}", i + 1, line?);
    }
    Ok(())
}
