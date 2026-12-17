
# Exercises — Course Map

One clean tree for the whole course: **19 tracks, 1,900 exercises**, organized by **language → level**. Hint-only — **every exercise lives in its own folder** with a `README.md` containing a concept intro, the task, a starter snippet where useful, and minor hints only — **no full solutions or answers**.

```
notes/exercises/
  javascript/   beginner/  advanced/
  python/       beginner/  advanced/
  rust/         beginner/  advanced/
  axum/         beginner/  advanced/
  maud/         beginner/  advanced/
  typescript/   beginner/  intermediate/  advanced/
  htmx/         beginner/
  future/       sqlx/  sqlite/  postgres/  mongodb/  react/
  generator/    exercises-generator.py + defs/ (the tooling, see below)
```

## How to use this course

- Work a track in numerical order (`001` → `100`); later exercises reuse earlier patterns.
- Try first, use one hint at a time, and check yourself against the *Check yourself* line at the end of each exercise.
- The **beginner** tracks start from zero in that one technology; the **advanced** tracks (Rust / Axum / Maud / TypeScript) assume the beginner track and go further, mirroring **admindash4** itself (Axum + maud + JSON-store backend, TypeScript frontend). TypeScript also has an **intermediate** track in between.
- Each level folder's own `README.md` is that track's index: the full list of its 100 exercises.

## The tracks (100 exercises each)

| Language | Levels | Focus |
|---|---|---|
| [JavaScript](javascript/README.md) | [beginner](javascript/beginner/README.md) · [advanced](javascript/advanced/README.md) | Fundamentals, then closures, prototypes, async patterns, performance |
| [Python](python/README.md) | [beginner](python/beginner/README.md) · [advanced](python/advanced/README.md) | Fundamentals, then decorators, generators, typing, concurrency |
| [Rust](rust/README.md) | [beginner](rust/beginner/README.md) · [advanced](rust/advanced/README.md) | First steps in Rust Book order, then lifetimes, smart pointers, concurrency, serde, macros |
| [Axum](axum/README.md) | [beginner](axum/beginner/README.md) · [advanced](axum/advanced/README.md) | A first server, then routing/extractors/middleware/testing in depth |
| [Maud](maud/README.md) | [beginner](maud/beginner/README.md) · [advanced](maud/advanced/README.md) | The `html!` macro from scratch, then components and larger page assemblies |
| [TypeScript](typescript/README.md) | [beginner](typescript/beginner/README.md) · [intermediate](typescript/intermediate/README.md) · [advanced](typescript/advanced/README.md) | Types from scratch, then generics/utility types, then advanced typing |
| [htmx](htmx/README.md) | [beginner](htmx/beginner/README.md) | hx-get/hx-post, targets, swaps, triggers, the hypermedia way |

## The future/ folder

[`future/`](future/README.md) holds exploratory tracks for technologies outside the current core stack — [sqlx](future/sqlx/README.md), [sqlite](future/sqlite/README.md), [postgres](future/postgres/README.md), [mongodb](future/mongodb/README.md) and [react](future/react/README.md), 100 exercises each (500 total). They live inside this same tree so the whole course is in one place; start them when the core tracks feel comfortable, or when admindash4 grows toward that technology (see [`../FUTURE-IDEAS.md`](../FUTURE-IDEAS.md)).

## Suggested order across tracks

1. **Rust beginner → advanced → Axum beginner → advanced → Maud beginner → advanced** — the admindash4 backend path.
2. **JavaScript (beginner → advanced) → TypeScript beginner → intermediate → advanced**, with **htmx beginner** alongside — the frontend path.
3. **Python (beginner → advanced)** stands alone.
4. **future/** whenever curiosity or a new feature calls for it.

## Regenerating / verifying

The definitions live in [`generator/defs/`](generator/defs/) (one JSON per track, mirroring this layout). [`generator/exercises-generator.py`](generator/exercises-generator.py) regenerates any missing exercise README from them (it never overwrites an existing one) and audits the whole course:

```
python3 notes/exercises/generator/exercises-generator.py --verify
```


