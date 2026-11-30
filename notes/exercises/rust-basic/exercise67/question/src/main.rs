use std::env;
use std::process;

fn main() {
    let args: Vec<String> = env::args().skip(1).collect();
    // TODO: take args[0], parse it as i32, print its double.
    // On a missing or invalid argument, print usage to stderr and
    // exit with code 2.
    println!("args: {:?}", args);
    process::exit(0);
}
