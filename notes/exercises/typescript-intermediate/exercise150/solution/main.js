"use strict";
const clock = document.getElementById("clock");
function tick() {
    if (clock !== null)
        clock.textContent = new Date().toLocaleTimeString();
}
tick();
setInterval(tick, 1000);
const widgetsEl = document.getElementById("widgets");
const notesEl = document.getElementById("notes");
const statusEl = document.getElementById("status");
const q = document.getElementById("q");
const form = document.getElementById("form");
const titleInput = document.getElementById("title");
const bodyInput = document.getElementById("body");
let allNotes = [];
async function loadWidgets() {
    const res = await fetch("/api/widgets");
    const widgets = await res.json();
    if (widgetsEl === null)
        return;
    widgetsEl.textContent = "";
    for (const w of widgets) {
        const li = document.createElement("li");
        li.textContent = `${w.name}${w.enabled ? "" : " (disabled)"}`;
        if (!w.enabled)
            li.style.color = "#888";
        widgetsEl.appendChild(li);
    }
}
function renderNotes() {
    const query = (q?.value ?? "").toLowerCase();
    if (notesEl === null)
        return;
    notesEl.textContent = "";
    for (const note of allNotes.filter((n) => n.title.toLowerCase().includes(query) || n.body.toLowerCase().includes(query))) {
        const li = document.createElement("li");
        li.textContent = `${note.title} — ${note.body}`;
        notesEl.appendChild(li);
    }
}
async function loadNotes() {
    const res = await fetch("/api/notes");
    allNotes = await res.json();
    renderNotes();
}
q?.addEventListener("input", () => {
    localStorage.setItem("ex150-q", q?.value ?? "");
    renderNotes();
});
if (q !== null) {
    q.value = localStorage.getItem("ex150-q") ?? "";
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
            if (statusEl !== null)
                statusEl.textContent = data.error ?? `error: ${res.status}`;
            return;
        }
        if (titleInput !== null)
            titleInput.value = "";
        if (bodyInput !== null)
            bodyInput.value = "";
        if (statusEl !== null)
            statusEl.textContent = "added!";
        await loadNotes();
    })();
});
void loadWidgets();
void loadNotes();
