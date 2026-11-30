fn main() {
    let mut panels = vec!["bookmarks", "board"];
    panels.push("widgets");
    println!("{:?}", panels);
    let last = panels.pop();
    println!("popped: {:?}", last);
    println!("length: {}", panels.len());
}
