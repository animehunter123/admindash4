
# 003 — One Script Tag to Rule the Page

## Concept

htmx is loaded with a single script tag, after which hx-* attributes in the HTML become live with no build step or initialization call.

## Task

Assemble the smallest complete HTML page that loads htmx from a CDN and contains one working hx-get button fetching /fragments/hello. Admire how suspiciously little ceremony is involved.

## Starter

```html
<!doctype html>
<html><head><title>htmx day one</title></head>
<body>
<!-- TODO: load htmx here, then add your button -->
</body></html>
```

## Hints

- The script tag belongs in the head or before your markup; there is no htmx.init() to call afterwards.
- Pin a version in the CDN URL so the page does not change behavior overnight.
- Attributes only come alive for elements htmx has processed — content present at page load is handled automatically.

> Hint-only by design: there is no solution in this folder. If a hint is not enough, re-read the concept, try a smaller example, and come back.


