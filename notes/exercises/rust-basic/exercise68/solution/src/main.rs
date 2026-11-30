fn double(n: i32) -> i32 {
    n * 2
}

fn parse_port(s: &str) -> Result<u16, std::num::ParseIntError> {
    s.parse()
}

fn main() {
    println!("{}", double(21));
}

#[cfg(test)]
mod tests {
    use super::*;

    #[test]
    fn doubles_table() {
        for (input, expected) in [(0, 0), (21, 42), (-3, -6)] {
            assert_eq!(double(input), expected, "double({})", input);
        }
    }

    #[test]
    fn bad_port_is_err() {
        assert!(parse_port("banana").is_err());
    }
}
