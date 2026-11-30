use std::collections::HashMap;

fn main() {
    let text = "board board widgets board";
    let mut counts: HashMap<&str, u32> = HashMap::new();
    // TODO: count each word with the entry API, then print the
    // count for "board" and for a missing word ("kanban").
    println!("{:?}", counts);
}
