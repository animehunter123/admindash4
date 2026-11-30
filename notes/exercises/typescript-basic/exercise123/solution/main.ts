const list = document.getElementById("list");
if (list !== null) {
    list.addEventListener("click", (event) => {
        const target = event.target as HTMLElement;
        if (target.tagName === "BUTTON") {
            const row = target.closest("li");
            if (row !== null) row.remove();
        }
    });
}

const form = document.getElementById("add") as HTMLFormElement | null;
const input = document.getElementById("text") as HTMLInputElement | null;
if (form !== null && input !== null && list !== null) {
    form.addEventListener("submit", (event) => {
        event.preventDefault();
        const text = input.value.trim();
        if (text === "") return;
        const row = document.createElement("li");
        row.textContent = text + " ";
        const btn = document.createElement("button");
        btn.textContent = "✕";
        row.appendChild(btn);
        list.appendChild(row);
        input.value = "";
    });
}
