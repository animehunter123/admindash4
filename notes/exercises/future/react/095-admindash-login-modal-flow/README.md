
# 095 — Login Modal: Backslash and All

## Concept

A modal login form composes controlled inputs, focus management, submit lifecycle and context-based session state.

## Task

Build admindash's login modal: opens with the username field focused, fake-authenticates against a users list (admin/admin as the demo account), shows an inline error on bad credentials without closing, and on success closes, resets, and the navbar chip updates via AuthContext.

## Starter

```jsx
function LoginModal({ open, onClose }) {
  const { login } = useAuth();
  const [form, setForm] = useState({ user: '', pass: '' });
  const [error, setError] = useState('');
  // TODO: focus effect, submit checking credentials, error branch, success reset+close
  if (!open) return null;
  return <div role="dialog" aria-modal="true" />;
}
```

## Hints

- Reuse the modal focus pattern from the accessibility exercise.
- Bad credentials: set error, keep modal open, clear only the password.
- Never store the password anywhere after submit — reset the form state.

> Hint-only by design: there is no solution in this folder. If a hint is not enough, re-read the concept, try a smaller example, and come back.


