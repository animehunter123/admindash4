const apps: string[] = ["copypasta", "remoteshell", "board",
    "widgets", "kanban", "links", "buttonboard"];

const input = document.getElementById("q") as HTMLInputElement | null;
const host = document.getElementById("results");
const render = (query: string): void => {
    if (host === null) return;
    host.innerHTML = ""; // clear previous results
    const needle = query.toLowerCase();
    const hits = apps.filter((name) => name.toLowerCase().includes(needle));
    for (const name of hits) {
        const li = document.createElement("li");
        li.textContent = name;
        host.appendChild(li);
    }
    if (hits.length === 0) {
        const li = document.createElement("li");
        li.textContent = "no matches";
        host.appendChild(li);
    }
};
render("");
input?.addEventListener("input", () => render(input?.value ?? ""));
// Note: host.innerHTML = "" is safe here (empty string). Never
// put user text into innerHTML — use textContent for values.
