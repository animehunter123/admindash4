
# 073 — Abstract Class Intro

## Concept

Abstract classes cannot be instantiated and can require subclasses to implement methods.

## Task

Every animal makes a sound, but only specific animals know theirs. Write an abstract Animal class with an abstract sound method and a concrete name field, then a Cat subclass that implements it.

## Starter

```typescript
// TODO: make Animal abstract with an abstract sound method
class Animal { name: string = ''; }
// TODO: write Cat extends Animal
```

## Hints

- abstract prefixes both the class and the method it leaves unimplemented.
- An abstract method has a signature but no body.
- Instantiating the abstract class directly should be an error.

> Hint-only by design: there is no solution in this folder. If a hint is not enough, re-read the concept, try a smaller example, and come back.


