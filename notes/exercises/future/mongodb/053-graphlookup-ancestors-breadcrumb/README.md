
# 053 — Breadcrumb from the Ancestors

## Concept

$graphLookup with the pointer direction reversed (start at parentId, connect _id to parentId) collects a document's ancestors.

## Task

A search result must show where a folder lives. Use $graphLookup in the ancestor direction to fetch a deep folder's whole chain to the root, order it root-first, and assemble the breadcrumb string 'Root / … / Folder'.

## Starter

```javascript
// folders tree from exercise 52
// TODO: $graphLookup ancestors for one deep folder
// TODO: sort by depth descending and build 'Work / Projects / admindash4'
```

## Hints

- Reversing exercise 52: startWith: '$parentId', connectFromField: 'parentId', connectToField: '_id'.
- Ancestors arrive unordered-ish; depthField lets you sort them root-first.
- Join the ancestor names with $reduce or map them in the shell to form the breadcrumb string.

> Hint-only by design: there is no solution in this folder. If a hint is not enough, re-read the concept, try a smaller example, and come back.


