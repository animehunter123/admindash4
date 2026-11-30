struct Widget { name: String, enabled: bool }

trait Describable {
    fn describe(&self) -> String;
}

impl Describable for Widget {
    fn describe(&self) -> String {
        let state = if self.enabled { "enabled" } else { "disabled" };
        format!("Widget: {} ({})", self.name, state)
    }
}

fn main() {
    let w = Widget { name: "clock".to_string(), enabled: true };
    println!("{}", w.describe());
}
