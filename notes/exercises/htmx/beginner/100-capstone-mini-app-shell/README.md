
# 100 — Capstone: The Tiny App Shell

## Concept

A complete htmx app shell integrates boosted or tabbed navigation, a polling badge, active search, lazy panels and a modal container into one coherent server-rendered page.

## Task

Capstone mini-project: assemble a tiny admin shell in one page — a sidebar with two fetch-driven tabs (Bookmarks and Board) swapping a main region, a header search using active search over /shell/search, a notification badge that polls, and an empty modal container ready for anything. Label each region with a comment naming the pattern it came from. This is admindash in miniature; build it like you mean it.

## Starter

```html
<header>Mini Admin <span id='shell-badge'>0</span></header>
<nav><!-- tabs live here --></nav>
<main id='shell-main'>Pick a tab.</main>
<div id='modal-box'></div>
```

## Hints

- Do not invent anything new: every region is a pattern from exercises 1-99 wearing a name tag.
- Draw the region map first — header, nav, main, modal — and assign each its endpoint and swap before writing attributes.
- When something misbehaves, narrate it with htmx.logAll() before changing markup; debugging order is the final skill.

> Hint-only by design: there is no solution in this folder. If a hint is not enough, re-read the concept, try a smaller example, and come back.


