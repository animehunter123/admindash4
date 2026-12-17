
# 076 — The Navbar, React Edition

## Concept

A navbar composes NavLink active states, a login-aware user chip and hover-revealed action icons, mirroring admindash's chrome.

## Task

Build the top navbar: logo, the two tree links (Bookmarks, and Administrative shown only when logged in), the search box slot, and a user chip that shows login state from AuthContext with a logout button.

## Starter

```jsx
function Navbar() {
  const { user, logout } = useAuth();
  // TODO: NavLinks; conditional Administrative link; user chip or Login link
  return <header />;
}
```

## Hints

- Conditional rendering on user hides the admin tree from anonymous visitors.
- Reuse NavLink's isActive for the blue pill styling from the router exercises.
- The navbar reads context — it takes no props at all.

> Hint-only by design: there is no solution in this folder. If a hint is not enough, re-read the concept, try a smaller example, and come back.


