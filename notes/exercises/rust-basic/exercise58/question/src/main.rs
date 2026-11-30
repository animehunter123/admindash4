fn largest<T: PartialOrd>(a: T, b: T) -> T {
    // TODO: return the larger of a and b.
    a
}

fn main() {
    println!("larger number: {}", largest(7, 42));
    println!("larger word: {}", largest("board", "widgets"));
}
