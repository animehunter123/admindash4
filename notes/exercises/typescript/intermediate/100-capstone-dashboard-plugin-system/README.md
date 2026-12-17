
# 100 — Capstone: A Typed Plugin System

## Concept

Capstone combining generics, event maps, branded ids, satisfies, and declaration merging.

## Task

Design a mini plugin system for the dashboard: Plugin<C> with a branded PluginId, a setup(ctx: C) hook, registration checked with satisfies, and a typed event bus plugins use to announce saves — every technique from this track in one small, coherent machine.

## Starter

```typescript
// TODO: type PluginId (branded), type Plugin<C> { id: PluginId; title: string; setup(ctx: C): void }
// TODO: class PluginHost<C> { register(p: Plugin<C>): void; startAll(ctx: C): void }
// Reuse PubSub or Emitter for plugin events
```

## Hints

- Keep C as the app context (store, router, bus) so plugins share one typed world.
- Registration order is startup order — a plain array preserves it.
- Write one example plugin (a save-announcer) to prove the types end to end, and let a deliberate type error confirm the guardrails hold.

> Hint-only by design: there is no solution in this folder. If a hint is not enough, re-read the concept, try a smaller example, and come back.


