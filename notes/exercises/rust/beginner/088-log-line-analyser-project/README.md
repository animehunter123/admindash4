
# 088 — Project: Log Line Analyzer

## Concept

Project combining string slices, lines() iteration, HashMap counting and the log-level enum idea.

## Task

Analyze a hard-coded multi-line log: count lines per level word (INFO/WARN/ERROR) into a HashMap, print the counts, and print the first ERROR line in full as the culprit.

## Starter

```rust
use std::collections::HashMap;
fn main() {
    let log = "INFO boot ok\nWARN disk warm\nERROR crab escaped\nINFO done";
    // TODO: iterate log.lines(), count first words, find first ERROR
}
```

## Hints

- log.lines() yields one &str per line.
- split_whitespace().next() grabs the level word for counting.
- A variable holding Option<&str> can remember the first ERROR line.

> Hint-only by design: there is no solution in this folder. If a hint is not enough, re-read the concept, try a smaller example, and come back.


