
# 086 — Props That Borrow, Not Clone

## Concept

Template functions taking &[T], &str, and &[Node] slices render without owning data — lifetimes tie the Markup's inputs, not the output, since Markup owns its String.

## Task

Refactor a cloning-heavy starter design (describe it in comments): a card list component originally taking Vec<Post> by value becomes &[Post], titles pass as &str, and a tag list takes &[String]. Prove no clones remain by rendering from data that main still owns and mutates after rendering.

## Starter

```rust
use maud::{html, Markup};
struct Post { title: String, tags: Vec<String> }
fn card_list(posts: &[Post]) -> Markup { todo!() }
fn tag_line(tags: &[String]) -> Markup { todo!() }
```

## Hints

- Markup owns its rendered String, so borrowed inputs impose no lifetime on the result.
- If the compiler asks for a clone, first check whether you're moving out of a reference — .iter() and as_deref() usually fix it.
- Slices compose: pass &post.tags straight into tag_line from inside card_list's loop.

> Hint-only by design: there is no solution in this folder. If a hint is not enough, re-read the concept, try a smaller example, and come back.


