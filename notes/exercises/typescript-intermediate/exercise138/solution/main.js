"use strict";
const list = document.getElementById("list");
const statusEl = document.getElementById("status");
async function loadNotes() {
    const res = await fetch("/api/notes");
    const notes = await res.json();
    if (list === null)
        return;
    list.textContent = "";
    for (const note of notes) {
        const li = document.createElement("li");
        li.textContent = `${note.title} — ${note.body} `;
        const btn = document.createElement("button");
        btn.textContent = "Delete";
        btn.addEventListener("click", () => {
            void (async () => {
                if (!confirm("Delete this note?"))
                    return;
                const res = await fetch(`/api/notes/${note.id}`, { method: "DELETE" });
                if (!res.ok && statusEl !== null)
                    statusEl.textContent = `error: ${res.status}`;
                await loadNotes();
            })();
        });
        li.appendChild(btn);
        list.appendChild(li);
    }
}
void loadNotes();
