interface Command { name: string; run: () => void }

const log = document.getElementById("log");
const palette = document.getElementById("palette") as HTMLElement | null;
const input = document.getElementById("cmd") as HTMLInputElement | null;
const list = document.getElementById("commands");

const commands: Command[] = [
    { name: "open board", run: () => { if (log !== null) log.textContent = "ran: open board"; } },
    { name: "open widgets", run: () => { if (log !== null) log.textContent = "ran: open widgets"; } },
    { name: "new note", run: () => { if (log !== null) log.textContent = "ran: new note"; } },
    { name: "toggle theme", run: () => { if (log !== null) log.textContent = "ran: toggle theme"; } },
];

function filtered(): Command[] {
    const q = (input?.value ?? "").toLowerCase();
    return commands.filter((c) => c.name.includes(q));
}

function render(): void {
    if (list === null) return;
    list.textContent = "";
    for (const cmd of filtered()) {
        const li = document.createElement("li");
        li.textContent = cmd.name;
        list.appendChild(li);
    }
}

function openPalette(): void {
    if (palette === null || input === null) return;
    palette.hidden = false;
    input.value = "";
    render();
    input.focus();
}

function closePalette(): void {
    if (palette !== null) palette.hidden = true;
}

document.addEventListener("keydown", (event) => {
    const active = document.activeElement as HTMLElement | null;
    const typing = active !== null && (active.tagName === "INPUT" || active.tagName === "TEXTAREA");
    if (event.key === "/" && !typing) {
        event.preventDefault();
        openPalette();
    } else if (event.key === "Escape") {
        closePalette();
    } else if (event.key === "Enter" && palette !== null && !palette.hidden) {
        const first = filtered()[0];
        if (first !== undefined) {
            first.run();
            closePalette();
        }
    }
});

input?.addEventListener("input", render);
