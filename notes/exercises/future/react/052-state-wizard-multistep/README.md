
# 052 — The Multi-Step Wizard

## Concept

Wizard state = current step index + one accumulated values object; steps render conditionally and validate before advancing.

## Task

Build a 3-step 'import bookmarks' wizard (paste, preview, confirm) sharing one values object: Back/Next navigate, Next is blocked until the current step is valid, and the final step submits everything at once.

## Starter

```jsx
function ImportWizard() {
  const [step, setStep] = useState(0);
  const [values, setValues] = useState({ text: '', tree: 'bookmarks' });
  // TODO: step components, canNext per step, final submit
  return <div>Step {step + 1} of 3</div>;
}
```

## Hints

- One values object across steps — leaving a step must not lose its data.
- canNext is derived: step 0 needs non-empty text, step 1 always passes, etc.
- Render steps by index with an array or switch — only one visible at a time.

> Hint-only by design: there is no solution in this folder. If a hint is not enough, re-read the concept, try a smaller example, and come back.


