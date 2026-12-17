
# 029 — Files Are Uncontrolled, Deal With It

## Concept

File inputs cannot be controlled (value is read-only for security); read files from the event or a ref at submit time.

## Task

Build an avatar upload form: the file input is uncontrolled, the chosen file's name and size display on change, and submit 'uploads' (console.log) the File object — plus a check rejecting files over 50MB with a message.

## Starter

```jsx
function AvatarForm() {
  const [fileInfo, setFileInfo] = useState(null);
  // TODO: onChange reading e.target.files[0]; submit guard for size
  return <form><input type="file" /></form>;
}
```

## Hints

- Never try value={...} on a file input — React will warn and browsers refuse.
- e.target.files is a FileList; take [0] and guard for undefined (canceled picker).
- file.size is bytes: 50 * 1024 * 1024 is the limit to compare against.

> Hint-only by design: there is no solution in this folder. If a hint is not enough, re-read the concept, try a smaller example, and come back.


