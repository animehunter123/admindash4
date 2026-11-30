interface Note { id: number; title: string; body: string }

let allNotes: Note[] = [];
const list = document.getElementById("list");
const statusEl = document.getElementById("status");
const q = document.getElementById("q") as HTMLInputElement | null;
const sort = document.getElementById("sort") as HTMLSelectElement | null;
const form = document.getElementById("form") as HTMLFormElement | null;
const titleInput = document.getElementById("title") as HTMLInputElement | null;
const bodyInput = document.getElementById("body") as HTMLInputElement | null;

function render(): void {
    const query = (q?.value ?? "").toLowerCase();
    let view = allNotes.filter((n) =>
        n.title.toLowerCase().includes(query) || n.body.toLowerCase().includes(query));
    view = [...view].sort((a, b) =>
        sort?.value === "za" ? b.title.localeCompare(a.title) : a.title.localeCompare(b.title));
    if (list === null) return;
    list.textContent = "";
    for (const note of view) {
        const li = document.createElement("li");
        li.textContent = `${note.title} — ${note.body} `;
        const btn = document.createElement("button");
        btn.textContent = "Delete";
        btn.addEventListener("click", () => {
            void (async () => {
                if (!confirm("Delete this note?")) return;
                await fetch(`/api/notes/${note.id}`, { method: "DELETE" });
                await loadNotes();
            })();
        });
        li.appendChild(btn);
        list.appendChild(li);
    }
}

async function loadNotes(): Promise<void> {
    const res = await fetch("/api/notes");
    allNotes = await res.json() as Note[];
    render();
}

q?.addEventListener("input", render);
sort?.addEventListener("change", render);

form?.addEventListener("submit", (event) => {
    event.preventDefault();
    void (async () => {
        const res = await fetch("/api/notes", {
            method: "POST",
            headers: { "Content-Type": "application/json" },
            body: JSON.stringify({ title: titleInput?.value ?? "", body: bodyInput?.value ?? "" }),
        });
        if (!res.ok) {
            const data = await res.json() as { error?: string };
            if (statusEl !== null) statusEl.textContent = data.error ?? `error: ${res.status}`;
            return;
        }
        if (titleInput !== null) titleInput.value = "";
        if (bodyInput !== null) bodyInput.value = "";
        if (statusEl !== null) statusEl.textContent = "added!";
        await loadNotes();
    })();
});
void loadNotes();
