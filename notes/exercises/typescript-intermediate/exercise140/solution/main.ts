interface Note { id: number; title: string; body: string }

const list = document.getElementById("list");
const statusEl = document.getElementById("status");
const KEY = "ex140-notes";

function render(notes: Note[]): void {
    if (list === null) return;
    list.textContent = "";
    for (const note of notes) {
        const li = document.createElement("li");
        li.textContent = `${note.title} — ${note.body}`;
        list.appendChild(li);
    }
}

const cached = localStorage.getItem(KEY);
if (cached !== null) {
    render(JSON.parse(cached) as Note[]);
    if (statusEl !== null) statusEl.textContent = "cached";
}

void (async () => {
    try {
        const res = await fetch("/api/notes");
        if (!res.ok) {
            if (statusEl !== null && cached === null) statusEl.textContent = `error: ${res.status}`;
            return;
        }
        const notes: Note[] = await res.json() as Note[];
        render(notes);
        localStorage.setItem(KEY, JSON.stringify(notes));
        if (statusEl !== null) statusEl.textContent = "";
    } catch (error) {
        if (statusEl !== null && cached === null) statusEl.textContent = `could not load notes: ${error}`;
    }
})();
