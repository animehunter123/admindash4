use std::env;
use std::fs;

fn main() {
    // TODO: read the file path from the first command-line arg.
    // If there is no arg, print usage and exit.
    // TODO: read the file, count words (split on whitespace)
    // and lines, and print both counts.
    // HINT: env::args().collect::<Vec<String>>()
    // HINT: fs::read_to_string(path) returns Result<String, _>
    let args: Vec<String> = env::args().collect();
    println!("args: {:?}", args);
    let _ = fs::read_to_string("README.md");
}
