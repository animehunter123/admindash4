
# 059 — Every Input Gets a Label

## Concept

Inputs need programmatic labels (label htmlFor or aria-label) so screen readers announce their purpose.

## Task

Audit and fix a settings form full of placeholder-only inputs: give every field a real associated label, group the radio choices in a fieldset with legend, and verify with getByLabelText queries in a test.

## Starter

```jsx
function SettingsForm() {
  return (<form>
    {/* BEFORE: <input placeholder="Display name" /> — fix all fields */}
    {/* TODO: label+input pairs, fieldset/legend for radios */}
  </form>);
}
```

## Hints

- Placeholders are not labels — they vanish and are not reliably announced.
- htmlFor + id pairing (or wrapping the input in the label) both associate correctly.
- If a test can find it by label, a screen reader can too.

> Hint-only by design: there is no solution in this folder. If a hint is not enough, re-read the concept, try a smaller example, and come back.


