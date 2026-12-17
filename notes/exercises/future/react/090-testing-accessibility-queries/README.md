
# 090 — Tests That Enforce Accessibility

## Concept

Writing tests that query ONLY by role/label forces the markup to be accessible — the test suite becomes an a11y lint with teeth.

## Task

Take the settings form from the labels exercise and write its full test suite using no getByTestId and no class selectors: every element must be found by role, label or text, and fix the component wherever a query fails.

## Starter

```jsx
test('settings form is queryable accessibly', async () => {
  render(<SettingsForm />);
  // TODO: getByLabelText for fields, getByRole for buttons/headings
  // If a query fails, fix the COMPONENT, not the query.
});
```

## Hints

- The discipline is the point: failing query = accessibility bug report.
- Buttons need discernible text; icon-only buttons need aria-label.
- Headings found by role double as a document-outline check.

> Hint-only by design: there is no solution in this folder. If a hint is not enough, re-read the concept, try a smaller example, and come back.


