struct Widget { name: String, enabled: bool }

trait Describable {
    fn describe(&self) -> String;
}

// TODO: implement Describable for Widget so describe() returns
// "Widget: clock (enabled)" style text.
impl Describable for Widget {
    fn describe(&self) -> String {
        "todo".to_string()
    }
}

fn main() {
    let w = Widget { name: "clock".to_string(), enabled: true };
    println!("{}", w.describe());
}
