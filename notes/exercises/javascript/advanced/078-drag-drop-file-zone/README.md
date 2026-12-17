
# 078 — Drag-and-Drop File Zone

## Concept

File drops use dragenter/dragover (preventDefault), drop, and event.dataTransfer.files.

## Task

Build a drop zone that highlights while a drag hovers, and on drop lists each file's name, size and type, rejecting files over 1 MB with a note. Also handle dragleave flicker when crossing child elements using a counter.

## Starter

```javascript
const zone = document.querySelector('#dropzone');
let dragDepth = 0;
// TODO: dragenter/dragleave counter + highlight
// TODO: dragover preventDefault; drop handler reading dataTransfer.files
```

## Hints

- Without preventDefault on dragover, the drop event never fires.
- dataTransfer.files is a FileList — Array.from it before mapping.
- The enter/leave counter increments on enter and decrements on leave; highlight only while it is above zero.

> Hint-only by design: there is no solution in this folder. If a hint is not enough, re-read the concept, try a smaller example, and come back.


