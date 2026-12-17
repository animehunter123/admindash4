
# 065 — User Admin Without Tears

## Concept

Admin tables combine data rows with per-row action forms (role change select, reset, delete) and role badges — and protect the last admin from demotion in the markup logic.

## Task

Render a users table (name, role badge, last-active) where each row has a role-change form; when the user is the ONLY admin, their role select renders [disabled] with a title explaining why. The current viewer's own row gets a 'you' marker.

## Starter

```rust
use maud::{html, Markup};
struct User { id: u64, name: String, role: String, last_active: String }
fn users_table(users: &[User], viewer_id: u64, admin_count: usize) -> Markup { todo!() }
```

## Hints

- @let last_admin = user.role == "admin" && admin_count <= 1; drives the [disabled] toggle.
- Disabled selects don't submit — pair the explanation title so the UI doesn't look broken.
- Role badge reuses your BadgeKind component with a role->kind match.

> Hint-only by design: there is no solution in this folder. If a hint is not enough, re-read the concept, try a smaller example, and come back.


