"use strict";
const items = ["rust book", "axum guide", "maud templates", "htmx handbook", "tokio tour"];
const q = document.getElementById("q");
const statusEl = document.getElementById("status");
const runs = document.getElementById("runs");
const list = document.getElementById("list");
let timer;
let count = 0;
function render(matches) {
    if (list === null)
        return;
    list.textContent = "";
    for (const item of matches) {
        const li = document.createElement("li");
        li.textContent = item;
        list.appendChild(li);
    }
}
render(items);
q?.addEventListener("input", () => {
    if (statusEl !== null)
        statusEl.textContent = "Searching…";
    clearTimeout(timer);
    timer = setTimeout(() => {
        const query = (q?.value ?? "").toLowerCase();
        count += 1;
        if (runs !== null)
            runs.textContent = String(count);
        if (statusEl !== null)
            statusEl.textContent = "";
        render(items.filter((i) => i.includes(query)));
    }, 300);
});
