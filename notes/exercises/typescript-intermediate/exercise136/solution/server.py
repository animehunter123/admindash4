#!/usr/bin/env python3
"""Tiny JSON API + static file server for this exercise.
Run:  python3 server.py      then open http://localhost:8000/
API:  GET /api/notes, POST /api/notes {"title": ..., "body": ...},
      PUT /api/notes/<id>, POST /api/notes/<id>/delete,
      DELETE /api/notes/<id>, GET /api/users, GET /api/widgets,
      GET /api/boom (always 500, for error-handling practice).
No dependencies — only the Python standard library.
"""
import json
from http.server import SimpleHTTPRequestHandler, ThreadingHTTPServer

notes = [{'id': 0, 'title': 'Welcome!', 'body': 'This is the message board.'},
         {'id': 1, 'title': 'Rust notes', 'body': 'Ownership is the big idea.'},
         {'id': 2, 'title': 'Shopping', 'body': 'Buy milk.'}]
users = [{'id': 0, 'name': 'Lock', 'role': 'admin'},
         {'id': 1, 'name': 'Ada', 'role': 'editor'},
         {'id': 2, 'name': 'Grace', 'role': 'viewer'}]
widgets = [{'id': 0, 'name': 'clock', 'enabled': True},
           {'id': 1, 'name': 'board', 'enabled': True},
           {'id': 2, 'name': 'weather', 'enabled': False}]

class Handler(SimpleHTTPRequestHandler):
    def _json(self, data, status=200):
        body = json.dumps(data).encode()
        self.send_response(status)
        self.send_header("Content-Type", "application/json")
        self.send_header("Content-Length", str(len(body)))
        self.end_headers()
        self.wfile.write(body)

    def _body(self):
        length = int(self.headers.get("Content-Length", 0))
        return json.loads(self.rfile.read(length) or b"{}")

    def _note(self, idx):
        try:
            return notes[idx]
        except (ValueError, IndexError):
            return None

    def do_GET(self):
        if self.path == "/api/notes":
            return self._json(notes)
        if self.path == "/api/users":
            return self._json(users)
        if self.path == "/api/widgets":
            return self._json(widgets)
        if self.path == "/api/boom":
            return self._json({"error": "boom"}, status=500)
        return super().do_GET()

    def do_POST(self):
        if self.path == "/api/notes":
            data = self._body()
            if not str(data.get("title", "")).strip():
                return self._json({"error": "title is required"}, status=400)
            note = {"id": len(notes), "title": data.get("title", ""),
                    "body": data.get("body", "")}
            notes.append(note)
            return self._json(note, status=201)
        if self.path.startswith("/api/notes/") and self.path.endswith("/delete"):
            try:
                idx = int(self.path.split("/")[3])
                notes.pop(idx)
                for i, n in enumerate(notes):
                    n["id"] = i
                return self._json({"deleted": idx})
            except (ValueError, IndexError):
                return self._json({"error": "no such note"}, status=404)
        return self._json({"error": "not found"}, status=404)

    def do_PUT(self):
        if self.path.startswith("/api/notes/"):
            try:
                idx = int(self.path.split("/")[3])
            except ValueError:
                return self._json({"error": "bad id"}, status=400)
            note = self._note(idx)
            if note is None:
                return self._json({"error": "no such note"}, status=404)
            data = self._body()
            if not str(data.get("title", "")).strip():
                return self._json({"error": "title is required"}, status=400)
            note["title"] = data.get("title", note["title"])
            note["body"] = data.get("body", note["body"])
            return self._json(note)
        return self._json({"error": "not found"}, status=404)

    def do_DELETE(self):
        if self.path.startswith("/api/notes/"):
            try:
                idx = int(self.path.split("/")[3])
                notes.pop(idx)
                for i, n in enumerate(notes):
                    n["id"] = i
                return self._json({"deleted": idx})
            except (ValueError, IndexError):
                return self._json({"error": "no such note"}, status=404)
        return self._json({"error": "not found"}, status=404)

    def log_message(self, *args):
        pass

if __name__ == "__main__":
    print("listening on http://localhost:8000/ — open it in a browser")
    ThreadingHTTPServer(("127.0.0.1", 8000), Handler).serve_forever()
