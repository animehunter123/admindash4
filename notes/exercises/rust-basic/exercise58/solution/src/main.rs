fn largest<T: PartialOrd>(a: T, b: T) -> T {
    if a > b { a } else { b }
}

fn main() {
    println!("larger number: {}", largest(7, 42));
    println!("larger word: {}", largest("board", "widgets"));
}
