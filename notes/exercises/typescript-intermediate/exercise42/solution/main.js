"use strict";
function setStatus(text) {
    const el = document.getElementById("status");
    if (el !== null)
        el.textContent = text;
}
async function loadNotes() {
    const res = await fetch("/api/notes");
    if (!res.ok)
        throw new Error(`server error: ${res.status}`);
    return await res.json();
}
function render(notes) {
    const host = document.getElementById("notes");
    if (host === null)
        return;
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
async function main() {
    const host = document.getElementById("notes");
    try {
        render(await loadNotes());
    }
    catch (error) {
        // The loading… text is replaced by a useful error, and the
        // user knows what to do about it.
        if (host !== null) {
            host.textContent = "could not load notes — is server.py running?";
        }
        console.error(error);
        return;
    }
    const form = document.getElementById("add-form");
    form?.addEventListener("submit", async (event) => {
        event.preventDefault();
        const titleEl = document.getElementById("title");
        const bodyEl = document.getElementById("body");
        if (titleEl === null || bodyEl === null)
            return;
        const title = titleEl.value.trim();
        const body = bodyEl.value.trim();
        if (title === "")
            return;
        try {
            const res = await fetch("/api/notes", {
                method: "POST",
                headers: { "Content-Type": "application/json" },
                body: JSON.stringify({ title, body }),
            });
            if (!res.ok)
                throw new Error(`server error: ${res.status}`);
            titleEl.value = "";
            bodyEl.value = "";
            render(await loadNotes());
            setStatus("saved ✓");
            setTimeout(() => setStatus(""), 2000);
        }
        catch (error) {
            setStatus("save failed — is server.py running?");
            console.error(error);
        }
    });
}
main();
