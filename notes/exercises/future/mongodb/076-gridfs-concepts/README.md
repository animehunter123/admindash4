
# 076 — GridFS: Files Bigger Than Documents

## Concept

GridFS stores large files as two collections — fs.files (metadata) and fs.chunks (~255KB binary chunks) — for files over the 16MB document limit.

## Task

A bookmark export archive is 40MB — far beyond a document. Store it with GridFS from a Node script, inspect the fs.files entry and count its chunks, then download it and verify the round trip byte-for-byte with a checksum.

## Starter

```javascript
// TODO: upload a >1MB file with GridFSBucket.openUploadStream
// TODO: inspect fs.files and count its fs.chunks documents
// TODO: download it back and compare checksums
```

## Hints

- mongofiles (or the driver's GridFSBucket) handles upload/download; you rarely touch fs.chunks directly.
- GridFS is for file content, not a general document store — metadata queries hit fs.files.
- Streaming matters: downloadToStream avoids loading a huge file into memory.

> Hint-only by design: there is no solution in this folder. If a hint is not enough, re-read the concept, try a smaller example, and come back.


