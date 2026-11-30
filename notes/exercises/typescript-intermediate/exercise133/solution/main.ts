interface Note { id: number; title: string; body: string }

let allNotes: Note[] = [];
const list = document.getElementById("list");
const q = document.getElementById("q") as HTMLInputElement | null;
const sort = document.getElementById("sort") as HTMLSelectElement | null;
const kind = document.getElementById("kind") as HTMLSelectElement | null;

function apply(): void {
    const query = (q?.value ?? "").toLowerCase();
    let view = allNotes.filter((n) =>
        n.title.toLowerCase().includes(query) || n.body.toLowerCase().includes(query));
    if (kind?.value === "short") {
        view = view.filter((n) => n.title.length <= 8);
    }
    view = [...view].sort((a, b) =>
        sort?.value === "za" ? b.title.localeCompare(a.title) : a.title.localeCompare(b.title));
    if (list === null) return;
    list.textContent = "";
    for (const note of view) {
        const li = document.createElement("li");
        li.textContent = `${note.title} — ${note.body}`;
        list.appendChild(li);
    }
}

q?.addEventListener("input", apply);
sort?.addEventListener("change", apply);
kind?.addEventListener("change", apply);

void (async () => {
    const res = await fetch("/api/notes");
    allNotes = await res.json() as Note[];
    apply();
})();
