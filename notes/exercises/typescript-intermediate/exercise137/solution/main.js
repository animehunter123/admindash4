"use strict";
const list = document.getElementById("list");
const statusEl = document.getElementById("status");
const form = document.getElementById("form");
const titleInput = document.getElementById("title");
const bodyInput = document.getElementById("body");
const saveBtn = document.getElementById("save");
let editingId = null;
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
        btn.textContent = "Edit";
        btn.addEventListener("click", () => {
            editingId = note.id;
            if (titleInput !== null)
                titleInput.value = note.title;
            if (bodyInput !== null)
                bodyInput.value = note.body;
            if (saveBtn !== null)
                saveBtn.textContent = "Save";
        });
        li.appendChild(btn);
        list.appendChild(li);
    }
}
function clearForm() {
    editingId = null;
    if (titleInput !== null)
        titleInput.value = "";
    if (bodyInput !== null)
        bodyInput.value = "";
    if (saveBtn !== null)
        saveBtn.textContent = "Add";
}
document.getElementById("cancel")?.addEventListener("click", clearForm);
form?.addEventListener("submit", (event) => {
    event.preventDefault();
    void (async () => {
        const payload = { title: titleInput?.value ?? "", body: bodyInput?.value ?? "" };
        const url = editingId === null ? "/api/notes" : `/api/notes/${editingId}`;
        const res = await fetch(url, {
            method: editingId === null ? "POST" : "PUT",
            headers: { "Content-Type": "application/json" },
            body: JSON.stringify(payload),
        });
        if (!res.ok) {
            const data = await res.json();
            if (statusEl !== null)
                statusEl.textContent = data.error ?? `error: ${res.status}`;
            return;
        }
        if (statusEl !== null)
            statusEl.textContent = editingId === null ? "added!" : "saved!";
        clearForm();
        await loadNotes();
    })();
});
void loadNotes();
