
# 063 — Args and Env: The Outside World

## Concept

std::env::args yields program arguments (first is the binary name) and env::var reads configuration from the environment, returning Result for missing keys.

## Task

Give your bookmark tool a tiny CLI: a --port flag parsed from args with a PORT environment variable as fallback and 8080 as the final default, plus a --help that prints usage. Factor the parsing into a pure function taking an iterator of Strings so it is unit-testable without spawning processes.

## Starter

```rust
struct Config { port: u16 }
fn parse_args(args: impl Iterator<Item = String>) -> Result<Config, String> {
    todo!() // TODO: pure and testable; main() feeds env::args()
}
```

## Hints

- Pure parse functions are the difference between testable CLIs and prayer-based CLIs.
- env::var returns Err for missing AND non-Unicode values — decide how each should behave.
- Precedence order (flag > env > default) should be visible in the code structure.

> Hint-only by design: there is no solution in this folder. If a hint is not enough, re-read the concept, try a smaller example, and come back.


