// Mini dashboard: notes from a JSON API, with search, add, delete.
// Maps to admindash4: /api/notes ~ /api/copypasta/*, the search box
// ~ search.ts, the cards ~ the CopyPasta cards, the status line ~ toasts.
interface Note { id: number; title: string; body: string }

const QUERY_KEY = "mini-dash-query";
let notes: Note[] = [];

function setStatus(text: string): void {
    const el = document.getElementById("status");
    if (el !== null) el.textContent = text;
}

async function loadNotes(): Promise<void> {
    const res = await fetch("/api/notes");
    if (!res.ok) throw new Error(`server error: ${res.status}`);
    notes = await res.json() as Note[];
}

function render(): void {
    const host = document.getElementById("notes");
    const input = document.getElementById("q") as HTMLInputElement | null;
    if (host === null) return;
    const needle = (input?.value ?? "").toLowerCase();
    const hits = notes.filter((n) =>
        n.title.toLowerCase().includes(needle) ||
        n.body.toLowerCase().includes(needle));
    host.textContent = "";
    if (hits.length === 0) {
        host.textContent = notes.length === 0 ? "no notes yet" : "no matches";
        return;
    }
    for (const note of hits) {
        const card = document.createElement("div");
        card.className = "card";
        const title = document.createElement("h3");
        title.textContent = note.title;
        const body = document.createElement("p");
        body.textContent = note.body;
        const del = document.createElement("button");
        del.textContent = "Delete";
        del.addEventListener("click", async () => {
            if (!window.confirm(`Delete "${note.title}"?`)) return;
            await fetch(`/api/notes/${note.id}/delete`, { method: "POST" });
            await refresh();
            setStatus("deleted ✓");
            setTimeout(() => setStatus(""), 2000);
        });
        card.appendChild(title);
        card.appendChild(body);
        card.appendChild(del);
        host.appendChild(card);
    }
}

async function refresh(): Promise<void> {
    await loadNotes();
    render();
}

async function main(): Promise<void> {
    const host = document.getElementById("notes");
    const input = document.getElementById("q") as HTMLInputElement | null;
    const form = document.getElementById("add-form") as HTMLFormElement | null;
    // Restore the last query (exercise 52) — the search box remembers.
    if (input !== null) {
        input.value = localStorage.getItem(QUERY_KEY) ?? "";
    }
    try {
        await refresh();
    } catch (error) {
        if (host !== null) host.textContent = "could not load notes — is server.py running?";
        console.error(error);
        return;
    }
    input?.addEventListener("input", () => {
        localStorage.setItem(QUERY_KEY, input?.value ?? "");
        render();
    });
    form?.addEventListener("submit", async (event) => {
        event.preventDefault();
        const titleEl = document.getElementById("title") as HTMLInputElement | null;
        const bodyEl = document.getElementById("body") as HTMLInputElement | null;
        if (titleEl === null || bodyEl === null) return;
        const title = titleEl.value.trim();
        const body = bodyEl.value.trim();
        if (title === "") return;
        try {
            const res = await fetch("/api/notes", {
                method: "POST",
                headers: { "Content-Type": "application/json" },
                body: JSON.stringify({ title, body }),
            });
            if (!res.ok) throw new Error(`server error: ${res.status}`);
            titleEl.value = "";
            bodyEl.value = "";
            await refresh();
            setStatus("saved ✓");
            setTimeout(() => setStatus(""), 2000);
        } catch (error) {
            setStatus("save failed — is server.py running?");
            console.error(error);
        }
    });
}
main();
