
# 037 — dyn and the Animal Orchestra

## Concept

Trait objects (Box<dyn Trait>) trade static dispatch for runtime flexibility: one Vec can hold many concrete types behind one trait.

## Task

Run a very serious animal orchestra: define a Noise trait, implement it for Cat, Duck, and AlarmClock, and store them all in one Vec<Box<dyn Noise>> that performs in order. Then write one generic fn perform<T: Noise> and note in a comment when you'd pick each style.

## Starter

```rust
trait Noise { fn sound(&self) -> String; }
struct Cat; struct Duck; struct AlarmClock;
// TODO: impls + fn concert(band: &[Box<dyn Noise>]) -> Vec<String>
```

## Hints

- A trait is object-safe when its methods don't return Self or use generics.
- Box<dyn Noise> owns each performer, so the Vec can outlive the originals.
- Call methods straight through the Box — deref handles the vtable lookup.

> Hint-only by design: there is no solution in this folder. If a hint is not enough, re-read the concept, try a smaller example, and come back.


