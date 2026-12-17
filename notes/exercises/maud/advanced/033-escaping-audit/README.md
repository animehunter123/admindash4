
# 033 — The Escaping Audit

## Concept

Every splice in maud is escaped unless it's Markup/PreEscaped — auditing a template means classifying each value as user data (must escape) or trusted markup (may splice).

## Task

You're handed a starter template (write it deliberately wrong first) rendering a profile: username, bio, a sanitized bio_html, and an avatar URL in an attribute. Fix it so username/bio escape, only the sanitized field splices raw, and the URL attribute can't break out via a quote in the value. Annotate each splice with a comment: ESCAPED or TRUSTED + why.

## Starter

```rust
use maud::{html, Markup, PreEscaped};
struct Profile { username: String, bio: String, bio_html: String, avatar_url: String }
fn profile(p: &Profile) -> Markup {
    html! { // TODO: render all four fields, audit each splice
    }
}
```

## Hints

- Attribute values splice escaped too — a quote in avatar_url becomes &quot; automatically.
- PreEscaped(p.bio_html.clone()) is the one raw splice, justified only by the 'sanitized' contract.
- If a field name doesn't say who produced it, you can't audit it — rename or comment it.

> Hint-only by design: there is no solution in this folder. If a hint is not enough, re-read the concept, try a smaller example, and come back.


