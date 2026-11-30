"use strict";
const countEl = document.getElementById("count");
let count = Number(localStorage.getItem("ex128-count") ?? "0");
function renderCount() {
    if (countEl !== null)
        countEl.textContent = String(count);
    localStorage.setItem("ex128-count", String(count));
}
renderCount();
document.getElementById("plus")?.addEventListener("click", () => { count += 1; renderCount(); });
document.getElementById("minus")?.addEventListener("click", () => { count -= 1; renderCount(); });
document.getElementById("reset")?.addEventListener("click", () => { count = 0; renderCount(); });
let notes = JSON.parse(localStorage.getItem("ex128-notes") ?? "[]");
const list = document.getElementById("notes");
function renderNotes() {
    if (list === null)
        return;
    list.textContent = "";
    for (const note of notes) {
        const li = document.createElement("li");
        li.textContent = note + " ";
        const btn = document.createElement("button");
        btn.textContent = "✕";
        btn.addEventListener("click", () => {
            notes = notes.filter((n) => n !== note);
            saveNotes();
        });
        li.appendChild(btn);
        list.appendChild(li);
    }
    localStorage.setItem("ex128-notes", JSON.stringify(notes));
}
function saveNotes() { renderNotes(); }
renderNotes();
const form = document.getElementById("form");
const input = document.getElementById("text");
form?.addEventListener("submit", (event) => {
    event.preventDefault();
    if (input === null)
        return;
    const text = input.value.trim();
    if (text === "")
        return;
    notes.push(text);
    input.value = "";
    saveNotes();
});
