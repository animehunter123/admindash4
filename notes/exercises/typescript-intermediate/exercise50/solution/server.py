#!/usr/bin/env python3
"""Tiny JSON API + static file server for this exercise.
Run:  python3 server.py      then open http://localhost:8000/
API:  GET /api/notes, POST /api/notes {"title": ..., "body": ...},
      POST /api/notes/<id>/delete
No dependencies — only the Python standard library.
"""
import json
from http.server import SimpleHTTPRequestHandler, ThreadingHTTPServer

notes = [{'id': 0, 'title': 'Welcome!', 'body': 'This is the message board.'}, {'id': 1, 'title': 'Shopping', 'body': 'oats, milk, coffee'}]

class Handler(SimpleHTTPRequestHandler):
    def _json(self, data, status=200):
        body = json.dumps(data).encode()
        self.send_response(status)
        self.send_header("Content-Type", "application/json")
        self.send_header("Content-Length", str(len(body)))
        self.end_headers()
        self.wfile.write(body)

    def do_GET(self):
        if self.path == "/api/notes":
            return self._json(notes)
        return super().do_GET()

    def do_POST(self):
        if self.path == "/api/notes":
            length = int(self.headers.get("Content-Length", 0))
            data = json.loads(self.rfile.read(length) or b"{}")
            note = {"id": len(notes), "title": data.get("title", ""),
                    "body": data.get("body", "")}
            notes.append(note)
            return self._json(note, status=201)
        if self.path.startswith("/api/notes/") and self.path.endswith("/delete"):
            try:
                idx = int(self.path.split("/")[3])
                notes.pop(idx)
                # ids are list positions: renumber so they stay stable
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
