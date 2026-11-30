interface Note { id: number; title: string; body: string }

const list = document.getElementById("list");
const statusEl = document.getElementById("status");

async function loadNotes(): Promise<void> {
    if (list === null) return;
    list.textContent = "";
    for (let i = 0; i < 3; i++) {
        const li = document.createElement("li");
        li.textContent = "Loading…";
        list.appendChild(li);
    }
    if (statusEl !== null) statusEl.textContent = "";
    try {
        const res = await fetch("/api/notes");
        if (!res.ok) {
            if (statusEl !== null) statusEl.textContent = `error: ${res.status}`;
            list.textContent = "";
            return;
        }
        const notes: Note[] = await res.json() as Note[];
        list.textContent = "";
        if (notes.length === 0) {
            const li = document.createElement("li");
            li.textContent = "No notes yet — add one!";
            list.appendChild(li);
            return;
        }
        for (const note of notes) {
            const li = document.createElement("li");
            li.textContent = `${note.title} — ${note.body}`;
            list.appendChild(li);
        }
    } catch (error) {
        if (statusEl !== null) statusEl.textContent = `could not load notes: ${error}`;
        list.textContent = "";
    }
}

document.getElementById("reload")?.addEventListener("click", () => { void loadNotes(); });
void loadNotes();
