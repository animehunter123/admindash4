
# 075 — A Calendar Month in a Table

## Concept

Calendar rendering is data-shaped markup: weeks as rows, days as cells, with today/outside-month/disabled states as class toggles and a caption naming the month.

## Task

Render month_grid(weeks: &[[DayCell; 7]], month_name) as a table with a <caption>, Mon–Sun header row, day cells showing the number, .outside toggle for padding days, .today toggle on one cell, and event dots (a span.dot) for days with events. DayCell is a struct you define: day, in_month, today, events.

## Starter

```rust
use maud::{html, Markup};
struct DayCell { day: u32, in_month: bool, today: bool, events: usize }
fn month_grid(weeks: &[[DayCell; 7]], name: &str) -> Markup { todo!() }
```

## Hints

- Nested loops again: @for week in weeks { tr { @for d in week { td ... } } }.
- Event dots: @if d.events > 0 { span.dot aria-hidden="true" {} } plus visually-hidden text if you're thorough.
- caption is the table's accessible name — better than a heading crammed inside.

> Hint-only by design: there is no solution in this folder. If a hint is not enough, re-read the concept, try a smaller example, and come back.


