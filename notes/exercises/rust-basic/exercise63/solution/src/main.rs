fn grade(score: u32) -> char {
    match score {
        n if n >= 90 => 'A',
        n if n >= 70 => 'B',
        _ => 'C',
    }
}

fn main() {
    println!("grade: {}", grade(95));
    let maybe: Option<i32> = Some(42);
    if let Some(x) = maybe {
        println!("got: {}", x);
    }
    let none: Option<i32> = None;
    if let Some(x) = none {
        println!("got: {}", x);
    }
}
