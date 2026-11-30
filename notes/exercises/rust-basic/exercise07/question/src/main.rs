// TODO: move the `double` function into a module called `math`
// (mod math { ... }) and call it as math::double(21).
// TODO: add a #[cfg(test)] mod tests with a #[test] that checks
// double(21) == 42. Run it with: cargo test

fn double(n: i32) -> i32 {
    n * 2
}

fn main() {
    println!("{}", double(21));
}
