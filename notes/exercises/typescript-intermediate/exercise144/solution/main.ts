interface Note { id: number; title: string; body: string }

const dlg = document.getElementById("dlg") as HTMLDialogElement | null;
const list = document.getElementById("list");
const statusEl = document.getElementById("status");
const error = document.getElementById("error");
const form = document.getElementById("form") as HTMLFormElement | null;
const titleInput = document.getElementById("title") as HTMLInputElement | null;
const bodyInput = document.getElementById("body") as HTMLInputElement | null;

async function loadNotes(): Promise<void> {
    const res = await fetch("/api/notes");
    const notes: Note[] = await res.json() as Note[];
    if (list === null) return;
    list.textContent = "";
    for (const note of notes) {
        const li = document.createElement("li");
        li.textContent = `${note.title} — ${note.body}`;
        list.appendChild(li);
    }
}

document.getElementById("open")?.addEventListener("click", () => dlg?.showModal());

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
            if (error !== null) error.textContent = data.error ?? `error: ${res.status}`;
            return;
        }
        if (titleInput !== null) titleInput.value = "";
        if (bodyInput !== null) bodyInput.value = "";
        if (error !== null) error.textContent = "";
        dlg?.close();
        if (statusEl !== null) statusEl.textContent = "added!";
        await loadNotes();
    })();
});

document.getElementById("cancel")?.addEventListener("click", () => dlg?.close());
void loadNotes();
