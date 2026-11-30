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

    // TODO: a table-driven test: for each (input, expected) in
    // [(0, 0), (21, 42), (-3, -6)], assert double(input) == expected.
    // TODO: a test asserting parse_port("banana").is_err().
}
