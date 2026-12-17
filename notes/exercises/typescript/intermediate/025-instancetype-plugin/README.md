
# 025 — Instances Without New-ing It Yourself

## Concept

The InstanceType<C> utility type deriving an instance from a constructor type.

## Task

Given a registry mapping names to panel classes, use InstanceType to type a function that takes a constructor and returns its instance, then register a KanbanPanel and get a properly typed panel back.

## Starter

```typescript
class KanbanPanel { columns: string[] = []; }
// TODO: instantiate<C extends new () => unknown>(ctor: C): InstanceType<C>
```

## Hints

- InstanceType pairs naturally with a generic constructor parameter.
- typeof KanbanPanel is the constructor type; the class name alone is the instance type.
- Compare with writing the return type as T from a plain <T> — what extra step does InstanceType save?

> Hint-only by design: there is no solution in this folder. If a hint is not enough, re-read the concept, try a smaller example, and come back.


