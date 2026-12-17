
# TypeScript 016 - Utility Types: InstanceType & ConstructorParameters

> Track: TypeScript · Exercise 16 of 25 · Hints only - no solutions.

## Concept

InstanceType<C> is the instance type of a constructor; ConstructorParameters<C> is its constructor argument tuple. Used for factory/plugin registries where classes are stored as values.

## Task

Define class Widget { constructor(public id: string, public title: string) {} }, type WidgetCtor = typeof Widget, type AnyWidget = InstanceType<WidgetCtor>, type WidgetArgs = ConstructorParameters<WidgetCtor>, and a factory function make(...) returning InstanceType - a simpler typed factory is acceptable if the fully generic version fights you; note where it got hard.

## Starter snippet

```typescript
class Widget { constructor(public id: string, public title: string) {} }
// TODO
```

## Hints

- typeof Class is the constructor type; the class name alone is the instance type - InstanceType bridges them.
- Parameter properties (public id) are TS shorthand - fields are created automatically.

## Check yourself

make(Widget, "w1", "Clock") returns a Widget typed as InstanceType.

---
*Try it before peeking at any reference. If stuck, re-read the Concept and use only one hint at a time.*


