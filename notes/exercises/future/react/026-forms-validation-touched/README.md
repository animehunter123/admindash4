
# 026 — Validation with Touched Fields

## Concept

Per-field error state shown only after the field is 'touched' (blurred) or submit is attempted keeps forms friendly.

## Task

Add validation to a signup form: email must contain '@', password at least 8 characters; errors appear under a field only after it loses focus or after a failed submit, and submit stays disabled while any error exists.

## Starter

```jsx
function SignupForm() {
  const [values, setValues] = useState({ email: '', password: '' });
  const [touched, setTouched] = useState({});
  // TODO: validate(values), onBlur marking touched, gated error display
  return <form>{/* ... */}</form>;
}
```

## Hints

- Compute errors fresh from values each render — do not store them in state.
- onBlur={() => setTouched(t => ({ ...t, email: true }))} marks one field.
- Show error when touched[field] OR a submitAttempted flag is set.

> Hint-only by design: there is no solution in this folder. If a hint is not enough, re-read the concept, try a smaller example, and come back.


