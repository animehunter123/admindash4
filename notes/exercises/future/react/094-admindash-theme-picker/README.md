
# 094 — Theme Picker with Context and Storage

## Concept

Combining context, useLocalStorage and a data attribute on the root element implements a persistent theme system.

## Task

Assemble the theme system from your earlier hooks: ThemeProvider stores 'light'|'dark'|'system' in localStorage, applies data-theme to document.documentElement in an effect, and a picker in the navbar switches it — 'system' follows prefers-color-scheme.

## Starter

```jsx
function ThemeProvider({ children }) {
  const [choice, setChoice] = useLocalStorage('theme-choice', 'system');
  // TODO: resolve choice (matchMedia for system); effect setting documentElement.dataset.theme
  return <ThemeContext.Provider value={{ choice, setChoice }}>{children}</ThemeContext.Provider>;
}
```

## Hints

- matchMedia('(prefers-color-scheme: dark)') resolves 'system'.
- The DOM write is a synchronization effect — a legitimate effect use.
- Consumers read resolved theme for styling; the picker reads choice.

> Hint-only by design: there is no solution in this folder. If a hint is not enough, re-read the concept, try a smaller example, and come back.


