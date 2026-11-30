// &str = a borrowed view of a string. shout() looks at the string
// but does not own it, so the caller keeps it.
fn shout(s: &str) {
    println!("{}!", s);
}

fn main() {
    let title = String::from("admindash4");
    shout(&title); // lend it: & means "a reference to"
    shout(&title); // lending twice is fine — many readers allowed
    println!("still have it: {}", title);
    // One MUTABLE borrow at a time: &mut lets a function change it.
    let mut name = String::from("admin");
    name.push_str("dash4");
    println!("{}", name);
}
