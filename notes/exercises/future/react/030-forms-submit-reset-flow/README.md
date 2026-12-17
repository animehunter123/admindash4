
# 030 — Submit, Succeed, Reset

## Concept

A form lifecycle (editing -> submitting -> success) is a small status state machine; reset restores initial values after success.

## Task

Give a feedback form a full lifecycle: submit shows a pending state and disables the button, a fake 800ms 'send' succeeds, a thank-you panel replaces the form with a 'Send another' button that resets everything to initial values.

## Starter

```jsx
function FeedbackForm() {
  const initial = { topic: '', message: '' };
  const [status, setStatus] = useState('editing'); // editing|submitting|done
  // TODO: submit flow with setTimeout, reset flow
  return <form>{/* ... */}</form>;
}
```

## Hints

- preventDefault in onSubmit — always, or the page reloads.
- Keep initial values in one constant so reset is setValues(initial).
- Render the thank-you panel INSTEAD of the form when status is 'done'.

> Hint-only by design: there is no solution in this folder. If a hint is not enough, re-read the concept, try a smaller example, and come back.


