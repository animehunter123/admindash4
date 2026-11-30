"use strict";
const KEY = "ex43-items";
const list = document.getElementById("items");
const form = document.getElementById("add-form");
const input = document.getElementById("item");
// Load: parse the stored JSON, or start empty. A corrupt value
// must not break the page — fall back to [].
function load() {
    try {
        const raw = localStorage.getItem(KEY);
        if (raw === null)
            return [];
        const parsed = JSON.parse(raw);
        return Array.isArray(parsed) ? parsed.filter((x) => typeof x === "string") : [];
    }
    catch {
        return [];
    }
}
function save(items) {
    localStorage.setItem(KEY, JSON.stringify(items));
}
const items = load();
const render = () => {
    if (list === null)
        return;
    list.textContent = "";
    for (const name of items) {
        const li = document.createElement("li");
        li.textContent = name;
        list.appendChild(li);
    }
};
render();
form?.addEventListener("submit", (event) => {
    event.preventDefault();
    if (input === null)
        return;
    const value = input.value.trim();
    if (value === "")
        return;
    items.push(value);
    save(items);
    render();
    input.value = "";
    input.focus();
});
