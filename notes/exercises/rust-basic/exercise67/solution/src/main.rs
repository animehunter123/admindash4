use std::env;
use std::process;

fn main() {
    let args: Vec<String> = env::args().skip(1).collect();
    let n: i32 = match args.get(0).and_then(|a| a.parse().ok()) {
        Some(n) => n,
        None => {
            eprintln!("usage: ex67_cli_args <number>");
            process::exit(2);
        }
    };
    println!("{}", n * 2);
}
