interface Note { id: number; title: string; body: string }

async function main(): Promise<void> {
    const host = document.getElementById("notes");
    if (host === null) return;
    try {
        const res = await fetch("/api/notes");
        if (!res.ok) {
            host.textContent = `server error: ${res.status}`;
            return;
        }
        // res.json() parses the body AND gives it the Note[] type
        // (the cast is a promise: the server must keep its shape).
        const notes: Note[] = await res.json() as Note[];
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
    } catch (error) {
        host.textContent = `could not load notes: ${error}`;
    }
}
main();
