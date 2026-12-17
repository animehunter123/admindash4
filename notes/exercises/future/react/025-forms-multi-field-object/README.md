
# 025 — One Object to Hold the Form

## Concept

A single state object plus one generic change handler (keyed by input name) scales forms beyond a state-per-field.

## Task

Build a pirate crew application form (name, role, ship, years) with ONE state object and ONE handleChange using the input's name attribute, submitting to a summary panel.

## Starter

```jsx
function CrewForm() {
  const [form, setForm] = useState({ name: '', role: '', ship: '', years: 0 });
  // TODO: generic handleChange(e) using e.target.name
  return <form>{/* inputs with name=... */}</form>;
}
```

## Hints

- setForm(f => ({ ...f, [e.target.name]: e.target.value })).
- Computed property names in brackets are the trick.
- Number inputs still give strings — convert years at submit or in the handler.

> Hint-only by design: there is no solution in this folder. If a hint is not enough, re-read the concept, try a smaller example, and come back.


