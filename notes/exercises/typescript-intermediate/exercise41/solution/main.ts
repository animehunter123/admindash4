interface Note { id: number; title: string; body: string }

async function loadNotes(): Promise<Note[]> {
    const res = await fetch("/api/notes");
    if (!res.ok) {
        throw new Error(`server error: ${res.status}`);
    }
    return await res.json() as Note[];
}

function render(notes: Note[]): void {
    const host = document.getElementById("notes");
    if (host === null) return;
    host.textContent = "";
    for (const note of notes) {
        const card = document.createElement("div");
        card.className = "card";
        const title = document.createElement("h3");
        title.textContent = note.title;
        const body = document.createElement("p");
        body.textContent = note.body;
        card.appendChild(title);
        card.appendChild(body);
        host.appendChild(card);
    }
}

async function main(): Promise<void> {
    render(await loadNotes());
    const form = document.getElementById("add-form") as HTMLFormElement | null;
    form?.addEventListener("submit", async (event) => {
        event.preventDefault();
        const titleEl = document.getElementById("title") as HTMLInputElement | null;
        const bodyEl = document.getElementById("body") as HTMLInputElement | null;
        if (titleEl === null || bodyEl === null) return;
        const title = titleEl.value.trim();
        const body = bodyEl.value.trim();
        if (title === "") return;
        // POST the note as JSON. The Content-Type header is what
        // tells the server the body is JSON, not form data.
        await fetch("/api/notes", {
            method: "POST",
            headers: { "Content-Type": "application/json" },
            body: JSON.stringify({ title, body }),
        });
        titleEl.value = "";
        bodyEl.value = "";
        render(await loadNotes()); // re-fetch: the server is the truth
    });
}
main();
