interface Note { id: number; title: string; body: string }

const form = document.getElementById("form") as HTMLFormElement | null;
const input = document.getElementById("q") as HTMLInputElement | null;
const results = document.getElementById("results");

async function search(q: string): Promise<void> {
    const url = "/api/notes?" + new URLSearchParams({ q }).toString();
    const res = await fetch(url);
    const notes: Note[] = await res.json() as Note[];
    const lower = q.toLowerCase();
    const matches = notes.filter((n) =>
        n.title.toLowerCase().includes(lower) || n.body.toLowerCase().includes(lower));
    if (results === null) return;
    results.textContent = "";
    for (const note of matches) {
        const li = document.createElement("li");
        li.textContent = `${note.title} — ${note.body}`;
        results.appendChild(li);
    }
}

form?.addEventListener("submit", (event) => {
    event.preventDefault();
    if (input !== null) void search(input.value.trim());
});
void search("");
