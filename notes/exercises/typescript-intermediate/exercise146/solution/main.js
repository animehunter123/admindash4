"use strict";
let items = ["board", "widgets", "kanban", "links"];
const list = document.getElementById("list");
function render() {
    if (list === null)
        return;
    list.textContent = "";
    items.forEach((item, index) => {
        const li = document.createElement("li");
        li.textContent = item;
        li.draggable = true;
        li.addEventListener("dragstart", (event) => {
            event.dataTransfer?.setData("text/plain", String(index));
        });
        li.addEventListener("dragover", (event) => {
            event.preventDefault();
        });
        li.addEventListener("drop", (event) => {
            event.preventDefault();
            const from = Number(event.dataTransfer?.getData("text/plain") ?? "-1");
            if (from < 0 || from === index)
                return;
            const [moved] = items.splice(from, 1);
            if (moved !== undefined)
                items.splice(index, 0, moved);
            render();
        });
        list.appendChild(li);
    });
}
render();
