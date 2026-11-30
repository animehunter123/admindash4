"use strict";
const boom = document.getElementById("boom");
document.getElementById("try-boom")?.addEventListener("click", () => {
    void (async () => {
        try {
            const res = await fetch("/api/boom");
            if (!res.ok) {
                if (boom !== null)
                    boom.textContent = `error: ${res.status}`;
                return;
            }
            if (boom !== null)
                boom.textContent = "ok (unexpected)";
        }
        catch {
            if (boom !== null)
                boom.textContent = "could not reach the server";
        }
    })();
});
void (async () => {
    const list = document.getElementById("notes");
    try {
        const res = await fetch("/api/notes");
        if (!res.ok) {
            if (list !== null)
                list.textContent = `error: ${res.status}`;
            return;
        }
        const notes = await res.json();
        if (list === null)
            return;
        for (const note of notes) {
            const li = document.createElement("li");
            li.textContent = note.title;
            list.appendChild(li);
        }
    }
    catch {
        if (list !== null)
            list.textContent = "could not reach the server";
    }
})();
