fn grade(score: u32) -> char {
    // TODO: match score with guards: 90+ -> 'A', 70+ -> 'B', else 'C'.
    'C'
}

fn main() {
    println!("grade: {}", grade(95));
    let maybe: Option<i32> = Some(42);
    // TODO: if let Some(x) = maybe, print "got: 42".
    let none: Option<i32> = None;
    // TODO: same check for none — it should print nothing.
    let _ = none;
}
