"use strict";
const log = document.getElementById("log");
const palette = document.getElementById("palette");
const input = document.getElementById("cmd");
const list = document.getElementById("commands");
const commands = [
    { name: "open board", run: () => { if (log !== null)
            log.textContent = "ran: open board"; } },
    { name: "open widgets", run: () => { if (log !== null)
            log.textContent = "ran: open widgets"; } },
    { name: "new note", run: () => { if (log !== null)
            log.textContent = "ran: new note"; } },
    { name: "toggle theme", run: () => { if (log !== null)
            log.textContent = "ran: toggle theme"; } },
];
function filtered() {
    const q = (input?.value ?? "").toLowerCase();
    return commands.filter((c) => c.name.includes(q));
}
function render() {
    if (list === null)
        return;
    list.textContent = "";
    for (const cmd of filtered()) {
        const li = document.createElement("li");
        li.textContent = cmd.name;
        list.appendChild(li);
    }
}
function openPalette() {
    if (palette === null || input === null)
        return;
    palette.hidden = false;
    input.value = "";
    render();
    input.focus();
}
function closePalette() {
    if (palette !== null)
        palette.hidden = true;
}
document.addEventListener("keydown", (event) => {
    const active = document.activeElement;
    const typing = active !== null && (active.tagName === "INPUT" || active.tagName === "TEXTAREA");
    if (event.key === "/" && !typing) {
        event.preventDefault();
        openPalette();
    }
    else if (event.key === "Escape") {
        closePalette();
    }
    else if (event.key === "Enter" && palette !== null && !palette.hidden) {
        const first = filtered()[0];
        if (first !== undefined) {
            first.run();
            closePalette();
        }
    }
});
input?.addEventListener("input", render);
