
# 077 — Stream It, Tag It, Find It

## Concept

GridFSBucket streams (openUploadStream/openDownloadStream) move file data without buffering whole files in memory.

## Task

Attach screenshot files to bookmarks properly: upload one through a GridFS stream with the bookmark's id in the metadata, find it later by querying file metadata, and stream it back down — never holding the whole image in a variable.

## Starter

```javascript
const { MongoClient, GridFSBucket } = require('mongodb');
// TODO: upload a screenshot with metadata { bookmarkId, kind: 'screenshot' }
// TODO: find the file via fs.files query on metadata; stream it down
```

## Hints

- Pipe a fs.createReadStream into the upload stream; 'finish' gives you the file id.
- Download by id or by filename — by name you may get the latest revision.
- Store searchable metadata (uploader, bookmark id) in the file document's metadata field.

> Hint-only by design: there is no solution in this folder. If a hint is not enough, re-read the concept, try a smaller example, and come back.


