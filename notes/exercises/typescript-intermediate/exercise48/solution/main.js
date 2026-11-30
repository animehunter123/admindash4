"use strict";
// The lesson is server.py. Key lines to find in it:
//   notes = [...]            — the data lives in a plain list (memory only)
//   do_GET /api/notes       — returns the list as JSON
//   do_POST /api/notes      — reads Content-Length, parses the JSON body,
//                             appends a note with the next id, returns 201
//   do_POST .../delete      — removes by index, renumbers the ids
//   ThreadingHTTPServer     — one thread per request, so two curls at
//                             once do not block each other
// Compare with the Rust twin (exercise A16): same routes, same
// shapes, same in-memory list. The browser cannot tell which
// language the server is written in — that is the point of an API.
console.log("read server.py — the notes API is in there");
