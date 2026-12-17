
# 085 — Landmarks and Headings That Outline

## Concept

header/nav/main/footer landmarks plus a logical heading hierarchy let assistive tech (and tests) navigate by structure.

## Task

Restructure a div-soup page into semantic landmarks with exactly one h1, section headings in order (no skipped levels), and nav labeled with aria-label to distinguish it from a second nav — then find each region by role in a test.

## Starter

```jsx
function Page() {
  return (<div>{/* BEFORE: divs everywhere */}
    {/* TODO: <header>, <nav aria-label='Primary'>, <main> with h1, <footer> */}
  </div>);
}
```

## Hints

- getByRole('main'), getByRole('navigation', { name: 'Primary' }) are your verification.
- Two navs NEED distinguishing labels; one nav usually does not.
- Heading order is document logic, not font size — style with CSS, not heading choice.

> Hint-only by design: there is no solution in this folder. If a hint is not enough, re-read the concept, try a smaller example, and come back.


