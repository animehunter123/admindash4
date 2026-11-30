fn shout(s: String) {
    println!("{}!", s);
}

fn main() {
    let title = String::from("admindash4");
    // TODO: call shout(title) TWICE. It only works once as written.
    // Fix it by changing shout to BORROW the string instead of
    // owning it — change the parameter type, not the calls.
    shout(title);
    println!("still have it: {}", title);
}
