fn main() {
    let mut panels = vec![("board", 2), ("widgets", 1), ("kanban", 3)];
    panels.sort_by_key(|panel| panel.1);
    let prefix = String::from("panel: ");
    let label = move |panel: &(&str, i32)| format!("{}{} ({})", prefix, panel.0, panel.1);
    for panel in &panels {
        println!("{}", label(panel));
    }
}
