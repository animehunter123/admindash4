use std::collections::HashMap;

fn main() {
    let text = "board board widgets board";
    let mut counts: HashMap<&str, u32> = HashMap::new();
    for word in text.split(' ') {
        *counts.entry(word).or_insert(0) += 1;
    }
    println!("board: {}", counts.get("board").unwrap_or(&0));
    println!("kanban: {}", counts.get("kanban").unwrap_or(&0));
}
