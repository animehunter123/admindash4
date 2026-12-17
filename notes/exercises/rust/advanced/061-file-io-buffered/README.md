
# 061 — Files, Buffers, and Lines

## Concept

File::open/create plus BufReader::lines and BufWriter beat read_to_string for large files: streaming, one line at a time, with flush discipline.

## Task

Write a log-file summarizer that streams a (fake, generated) access log line by line counting status codes, and writes a summary report through a BufWriter. Generate a 10,000-line test log in the test itself so no fixture file is needed.

## Starter

```rust
use std::{fs::File, io::{BufRead, BufReader}};
fn summarise(path: &str) -> std::io::Result<std::collections::HashMap<String, usize>> {
    let reader = BufReader::new(File::open(path)?);
    todo!() // TODO: lines(), count the status token
}
```

## Hints

- reader.lines() yields io::Result<String> items — propagate with ? inside the loop's collection or fold.
- BufWriter only flushes on drop if you let it — call flush() explicitly before checking the file.
- split_whitespace finds the status token without regex.

> Hint-only by design: there is no solution in this folder. If a hint is not enough, re-read the concept, try a smaller example, and come back.


