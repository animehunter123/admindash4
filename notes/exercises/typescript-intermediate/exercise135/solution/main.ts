const items = Array.from({ length: 12 }, (_, i) => `item ${i + 1}`);
const perPage = 5;
const pages = Math.ceil(items.length / perPage);
let page = 1;

const list = document.getElementById("list");
const label = document.getElementById("label");
const prev = document.getElementById("prev") as HTMLButtonElement | null;
const next = document.getElementById("next") as HTMLButtonElement | null;

function render(): void {
    if (list === null) return;
    list.textContent = "";
    for (const item of items.slice((page - 1) * perPage, page * perPage)) {
        const li = document.createElement("li");
        li.textContent = item;
        list.appendChild(li);
    }
    if (label !== null) label.textContent = `Page ${page} of ${pages}`;
    if (prev !== null) prev.disabled = page <= 1;
    if (next !== null) next.disabled = page >= pages;
}

prev?.addEventListener("click", () => { page = Math.max(1, page - 1); render(); });
next?.addEventListener("click", () => { page = Math.min(pages, page + 1); render(); });
render();
