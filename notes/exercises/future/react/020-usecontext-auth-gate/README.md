
# 020 — Auth Context and the Gate

## Concept

An auth context holding user + login/logout lets any component gate UI on session state.

## Task

Build an AuthProvider with a fake login (any name becomes the user), a header showing 'Logged in as X' or a login button, and a protected panel that renders only for logged-in users — all reading one context.

## Starter

```jsx
const AuthContext = createContext(null);
// TODO: AuthProvider with user state, login(name), logout()
// TODO: Header and ProtectedPanel consumers
```

## Hints

- Export a small useAuth() custom hook wrapping useContext for ergonomics.
- Gate by conditional rendering on user === null.
- Keep the fake async honest: a setTimeout login shows where real fetch state would live.

> Hint-only by design: there is no solution in this folder. If a hint is not enough, re-read the concept, try a smaller example, and come back.


