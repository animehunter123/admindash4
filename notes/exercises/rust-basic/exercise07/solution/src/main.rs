// A module groups code and controls visibility: `pub` means
// "usable from outside this module".
mod math {
    pub fn double(n: i32) -> i32 {
        n * 2
    }
}

fn main() {
    println!("{}", math::double(21));
}

// Tests live in the same file, compiled only for `cargo test`.
#[cfg(test)]
mod tests {
    use super::*; // bring math::double into scope

    #[test]
    fn doubles() {
        assert_eq!(math::double(21), 42);
        assert_eq!(math::double(0), 0);
    }
}
