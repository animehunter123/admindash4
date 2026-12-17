
# 087 — Mini-Project: Profile Page

## Concept

Composition capstone for components: layout + avatar + badges + details list + recent-activity list, each an earlier component, assembled into one page.

## Task

Assemble a user profile page from your parts bin: layout wrapper, header with initials avatar + name + role badge, a details list (joined, posts, boards), and a recent-activity list with relative timestamps ('2h ago' computed by a helper). Every dynamic string escaped; include an edit button only when viewing your own profile.

## Starter

```rust
use maud::{html, Markup};
struct Profile { name: String, role: String, joined: String, posts: usize }
fn profile_page(p: &Profile, own: bool, activity: &[String]) -> Markup { todo!() }
```

## Hints

- Call your avatar/badge/details_list components — if you re-derive initials inline, you've missed the point.
- Assemble sections as Markup values first (@let or plain lets outside html!), then one final html! for the page.
- The own-profile conditional is one @if around the button — permissions at the leaf, not the root.

> Hint-only by design: there is no solution in this folder. If a hint is not enough, re-read the concept, try a smaller example, and come back.


