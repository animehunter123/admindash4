fn main() {
    let mut panels = vec![("board", 2), ("widgets", 1), ("kanban", 3)];
    // TODO: sort panels by priority (the .1 field) with sort_by_key.
    let prefix = String::from("panel: ");
    // TODO: print each panel as "panel: <name> (<priority>)" using a
    // `move` closure that owns prefix.
    println!("{:?}", panels);
}
