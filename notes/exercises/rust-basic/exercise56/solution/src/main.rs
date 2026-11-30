fn longest<'a>(a: &'a str, b: &'a str) -> &'a str {
    if a.len() >= b.len() { a } else { b }
}

fn main() {
    let result = longest("home", "admindash4");
    println!("longest: {}", result);
}
