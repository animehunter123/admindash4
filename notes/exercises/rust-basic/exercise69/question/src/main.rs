use std::env;
use std::fs;

fn load() -> Vec<String> {
    match fs::read_to_string("todos.txt") {
        Ok(text) => text.lines().map(|l| l.to_string()).collect(),
        Err(_) => Vec::new(),
    }
}

fn save(todos: &[String]) -> std::io::Result<()> {
    fs::write("todos.txt", todos.join("\n") + if todos.is_empty() { "" } else { "\n" })
}

fn usage() {
    eprintln!("usage: todo <add <text> | list | done <n>>");
}

fn main() {
    let args: Vec<String> = env::args().skip(1).collect();
    // TODO: match on args[0]: "add" appends args[1..].join(" "),
    // "list" prints numbered todos, "done" removes line n (1-based).
    // Unknown commands print usage.
    usage();
}
