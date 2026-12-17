
# 053 — Boost Mode

## Concept

hx-boost='true' on a container upgrades ordinary links and forms inside it into AJAX requests that swap the body content, giving SPA-like navigation to plain server-rendered pages.

## Task

Build a two-page-feel demo in one file: a nav with ordinary anchor links to /about and /faq inside a boosted container, so clicking swaps in the new page's content without a full reload and without rewriting the links as hx-get buttons.

## Starter

```html
<div>
<a href='/about'>About</a> <a href='/faq'>FAQ</a>
<main>Home content. Perfectly ordinary HTML.</main></div>
```

## Hints

- The attribute goes on a shared ancestor — body is the classic choice — not on each link.
- Boosted links keep working without JavaScript because their hrefs are real URLs; that is progressive enhancement doing its job.
- Boost swaps the whole body by default, which is why boosted pages must return full pages, not fragments.

> Hint-only by design: there is no solution in this folder. If a hint is not enough, re-read the concept, try a smaller example, and come back.


