const panel = document.getElementById("panel");
const panels: Record<string, string> = {
    board: "board panel — the posts live here",
    widgets: "widgets panel — the widgets live here",
    settings: "settings panel — the toggles live here",
};

function show(): void {
    const name = location.hash.replace("#", "") || "board";
    const text = panels[name] ?? panels["board"];
    if (panel !== null) panel.textContent = text ?? "";
    document.querySelectorAll("[data-tab]").forEach((btn) => {
        const el = btn as HTMLElement;
        el.classList.toggle("active", el.dataset["tab"] === name);
    });
}

document.querySelectorAll("[data-tab]").forEach((btn) => {
    btn.addEventListener("click", () => {
        location.hash = (btn as HTMLElement).dataset["tab"] ?? "board";
    });
});

window.addEventListener("hashchange", show);
show();
