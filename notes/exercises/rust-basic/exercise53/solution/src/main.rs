fn main() {
    let mut greeting = String::from("Hello");
    greeting.push_str(" admindash4");
    println!("{}", greeting);
    println!("length: {}", greeting.len());
    let first: &str = greeting.split(' ').next().unwrap();
    println!("first word: {}", first);
}
