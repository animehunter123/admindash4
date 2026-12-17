
# 087 — Mini-Project: Quiz Scorer

## Concept

Discriminated result types model correct, wrong, and unanswered quiz outcomes.

## Task

Score a tiny quiz: questions have text and a correct answer index; answers arrive as a number array with null for skipped. Define the types and a scorer returning the number correct, ignoring skipped questions.

## Starter

```typescript
// TODO: define Question and write score(questions, answers)
let questions = [];
let answers: (number | null)[] = [];
```

## Hints

- The answers array's element type is a union with null for skips.
- Compare indexes position by position — the arrays are parallel.
- A null answer is skipped before any comparison happens.

> Hint-only by design: there is no solution in this folder. If a hint is not enough, re-read the concept, try a smaller example, and come back.


