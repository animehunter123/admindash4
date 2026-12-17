
# 091 — A Dog Is a Pet (extends Intro)

## Concept

extends creates a subclass that inherits methods; super() calls the parent constructor.

## Task

Extend your Pet class with a Dog class that adds a breed property and overrides speak() to always bark, while describe() still works from the parent. Create a Dog and a plain Pet and compare their output.

## Starter

```javascript
class Pet { constructor(name, species) { this.name = name; this.species = species; }
  speak() { return '...'; } describe() { return this.name + ' the ' + this.species; } }
class Dog extends Pet {
  // TODO: constructor with breed, calling super
  // TODO: override speak()
}
```

## Hints

- super(name, species) must run before you use this in the subclass constructor.
- Overriding is just writing a method with the same name in the subclass.
- The Dog still has describe() even though you never wrote it there.

> Hint-only by design: there is no solution in this folder. If a hint is not enough, re-read the concept, try a smaller example, and come back.


