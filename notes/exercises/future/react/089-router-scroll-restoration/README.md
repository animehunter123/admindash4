
# 089 — Scroll Restoration, DIY

## Concept

SPAs must manage scroll themselves: new pages start at top; back navigation should restore the previous position.

## Task

Implement basic scroll behavior for the mini-admindash: navigating to a new page scrolls to top, while a list page remembers its scroll position (in a ref keyed by path) and restores it when you return via a detail page's Back link.

## Starter

```jsx
function ScrollToTop() {
  const { pathname } = useLocation();
  useEffect(() => { window.scrollTo(0, 0); }, [pathname]);
  return null;
}
// TODO: list page saving/restoring its own scroll pos by pathname
```

## Hints

- ScrollToTop is a render-nothing component placed inside the Router.
- The list's restore must run AFTER its content renders — an effect on mount.
- Full history-aware restoration is what useScrollRestoration/router libraries add; this is the honest core.

> Hint-only by design: there is no solution in this folder. If a hint is not enough, re-read the concept, try a smaller example, and come back.


