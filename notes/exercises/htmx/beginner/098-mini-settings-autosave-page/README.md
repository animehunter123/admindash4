
# 098 — Mini-Project: Settings That Save Themselves

## Concept

A full autosave settings page combines per-field triggers, a shared save-state indicator, error surfacing and one dangerous action kept behind an explicit confirm and button.

## Task

Mini-project: build a settings page with a display-name input (debounced autosave), a theme select (change autosave), a marketing-emails toggle (change autosave), one shared 'All changes saved' line — and a Delete Account button that pointedly does NOT autosave anything and demands confirmation. The contrast is the curriculum.

## Starter

```html
<h1>Settings</h1>
<input name='display_name' value='Figa'>
<span id='save-state'>All changes saved</span>
<button>Delete account</button>
```

## Hints

- Three controls, two trigger styles, one shared feedback target — lay the wiring out field by field before writing.
- The save-state line is an indicator pattern wearing a trench coat: in-flight text differs from settled text.
- Destructive actions keep explicit buttons and confirms; autosave is for forgiving settings only.

> Hint-only by design: there is no solution in this folder. If a hint is not enough, re-read the concept, try a smaller example, and come back.


