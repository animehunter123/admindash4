"use strict";
const list = document.getElementById("list");
const statusEl = document.getElementById("status");
const titleError = document.getElementById("title-error");
const form = document.getElementById("form");
const titleInput = document.getElementById("title");
const bodyInput = document.getElementById("body");
async function loadNotes() {
    const res = await fetch("/api/notes");
    const notes = await res.json();
    if (list === null)
        return;
    list.textContent = "";
    for (const note of notes) {
        const li = document.createElement("li");
        li.textContent = `${note.title} — ${note.body}`;
        list.appendChild(li);
    }
}
form?.addEventListener("submit", (event) => {
    event.preventDefault();
    void (async () => {
        const res = await fetch("/api/notes", {
            method: "POST",
            headers: { "Content-Type": "application/json" },
            body: JSON.stringify({ title: titleInput?.value ?? "", body: bodyInput?.value ?? "" }),
        });
        if (!res.ok) {
            const data = await res.json();
            if (titleError !== null)
                titleError.textContent = data.error ?? `error: ${res.status}`;
            return;
        }
        if (titleError !== null)
            titleError.textContent = "";
        if (titleInput !== null)
            titleInput.value = "";
        if (bodyInput !== null)
            bodyInput.value = "";
        if (statusEl !== null)
            statusEl.textContent = "added!";
        await loadNotes();
    })();
});
void loadNotes();
