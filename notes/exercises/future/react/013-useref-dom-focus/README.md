
# 013 — useRef: Focus the Treasure

## Concept

useRef gives a mutable ref object; attaching it to a DOM element exposes that node via ref.current after render.

## Task

Build a search form whose input auto-focuses on mount and whose 'Focus' button re-focuses it after the user clicks away — all via a ref, with no document.querySelector anywhere.

## Starter

```jsx
function SearchBox() {
  const inputRef = useRef(null);
  // TODO: focus on mount; button focuses on click
  return (<div><input ref={inputRef} />{/* button */}</div>);
}
```

## Hints

- Pass the ref as ref={inputRef} on the input element.
- Focus on mount inside useEffect with an empty deps array.
- inputRef.current is null during the first render — touch it in effects/handlers only.

> Hint-only by design: there is no solution in this folder. If a hint is not enough, re-read the concept, try a smaller example, and come back.


