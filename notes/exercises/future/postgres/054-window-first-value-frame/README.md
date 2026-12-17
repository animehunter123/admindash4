
# 054 — First and Last in Frame

## Concept

first_value()/last_value() read frame edges; last_value needs an explicit frame to mean 'last of the partition'.

## Task

For each employee row, show their department's highest salary next to their own (using max or first_value), and their department's lowest via last_value with a correct full-partition frame.

## Starter

```sql
-- employees(name text, dept text, salary numeric)
-- TODO: window max + last_value with ROWS BETWEEN UNBOUNDED frames
SELECT * FROM employees;
```

## Hints

- The default frame ends at CURRENT ROW, which breaks naive last_value.
- Use ROWS BETWEEN UNBOUNDED PRECEDING AND UNBOUNDED FOLLOWING for last_value.
- first_value(salary) OVER (... ORDER BY salary DESC) is the max alternative.

> Hint-only by design: there is no solution in this folder. If a hint is not enough, re-read the concept, try a smaller example, and come back.


