use std::env;
use std::fs;
use std::process;

fn main() {
    let args: Vec<String> = env::args().collect();
    // args[0] is the program name; the file is args[1].
    let path = args.get(1).unwrap_or_else(|| {
        eprintln!("usage: ex08_cli <file>");
        process::exit(1);
    });
    // ? would need main to return Result; match is clearer here.
    let text = match fs::read_to_string(path) {
        Ok(t) => t,
        Err(e) => {
            eprintln!("cannot read {}: {}", path, e);
            process::exit(1);
        }
    };
    let words = text.split_whitespace().count();
    let lines = text.lines().count();
    println!("{}: {} words, {} lines", path, words, lines);
}
