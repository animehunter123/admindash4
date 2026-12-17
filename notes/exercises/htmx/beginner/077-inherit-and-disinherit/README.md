
# 077 — Family Values, Selectively

## Concept

Some hx attributes are inherited by descendants (such as hx-target and hx-swap defaults set on a container), and hx-disinherit lets a subtree opt out of specific inherited attributes.

## Task

Build a toolbar container that sets a shared hx-target for all its buttons, containing three fragment buttons that inherit it — plus one rebel button that must update a different panel and uses disinheritance (or its own override) to escape the family default.

## Starter

```html
<div>
<button hx-get='/fragments/one'>One</button>
<button hx-get='/fragments/two'>Two</button>
<button hx-get='/fragments/rebel'>Rebel</button></div>
<div id='shared-panel'></div><div id='rebel-panel'></div>
```

## Hints

- Setting hx-target on the container and nothing on most buttons is the inheritance half of the trick.
- An element's own attribute beats an inherited one; hx-disinherit is for removing inheritance entirely, which matters for attributes like hx-confirm.
- Check the docs list of which attributes inherit — assuming all of them do is a classic wrong turn.

> Hint-only by design: there is no solution in this folder. If a hint is not enough, re-read the concept, try a smaller example, and come back.


