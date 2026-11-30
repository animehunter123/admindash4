"use strict";
async function main() {
    const host = document.getElementById("notes");
    if (host === null)
        return;
    try {
        const res = await fetch("/api/notes");
        if (!res.ok) {
            host.textContent = `server error: ${res.status}`;
            return;
        }
        // res.json() parses the body AND gives it the Note[] type
        // (the cast is a promise: the server must keep its shape).
        const notes = await res.json();
        host.textContent = "";
        for (const note of notes) {
            const card = document.createElement("div");
            card.className = "card";
            const title = document.createElement("h3");
            title.textContent = note.title;
            const body = document.createElement("p");
            body.textContent = note.body;
            card.appendChild(title);
            card.appendChild(body);
            host.appendChild(card);
        }
    }
    catch (error) {
        host.textContent = `could not load notes: ${error}`;
    }
}
main();
