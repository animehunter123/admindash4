fn longest<'a>(a: &'a str, b: &'a str) -> &'a str {
    // TODO: return the longer of a and b.
    a
}

fn main() {
    let result = longest("home", "admindash4");
    println!("longest: {}", result);
}
