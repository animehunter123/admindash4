"use strict";
const names = ["Lock", "Ada", "Grace"];
const list = document.getElementById("list");
function render(items) {
    if (list === null)
        return;
    list.textContent = "";
    for (const name of items) {
        const li = document.createElement("li");
        li.textContent = name;
        list.appendChild(li);
    }
}
render(names);
document.getElementById("az")?.addEventListener("click", () => {
    render([...names].sort((a, b) => a.localeCompare(b)));
});
document.getElementById("za")?.addEventListener("click", () => {
    render([...names].sort((a, b) => b.localeCompare(a)));
});
document.getElementById("reset")?.addEventListener("click", () => render(names));
