"use strict";
// This exercise has no TypeScript to write — the lesson is the
// SERVER. Read server.py, run it, and poke it with curl.
// TODO: run the server, then:
//   curl http://127.0.0.1:8000/api/notes
//   curl -X POST -H "Content-Type: application/json" \
//     -d '{"title":"from curl","body":"hello"}' http://127.0.0.1:8000/api/notes
//   curl -X POST http://127.0.0.1:8000/api/notes/0/delete
// Then read server.py and find where each of those three routes
// is handled, and where the notes list lives (memory only — restart
// the server and the notes are gone; compare with exercise A13's
// Arc<Mutex<Vec<Note>>> — same idea, different language).
console.log("read server.py");
