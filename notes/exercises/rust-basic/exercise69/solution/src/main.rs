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
    match args.get(0).map(|s| s.as_str()) {
        Some("add") => {
            let mut todos = load();
            todos.push(args[1..].join(" "));
            save(&todos).unwrap();
            println!("added");
        }
        Some("list") => {
            for (i, todo) in load().iter().enumerate() {
                println!("{}. {}", i + 1, todo);
            }
        }
        Some("done") => {
            let n: usize = match args.get(1).and_then(|a| a.parse().ok()) {
                Some(n) => n,
                None => { usage(); return; }
            };
            let mut todos = load();
            if n >= 1 && n <= todos.len() {
                let done = todos.remove(n - 1);
                save(&todos).unwrap();
                println!("done: {}", done);
            } else {
                eprintln!("no todo {}", n);
            }
        }
        _ => usage(),
    }
}
