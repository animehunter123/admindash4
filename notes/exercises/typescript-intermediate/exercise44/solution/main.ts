const modal = document.getElementById("modal");
const openBtn = document.getElementById("open-btn");
const closeBtn = document.getElementById("close-btn");
const show = (): void => modal?.classList.remove("hidden");
const hide = (): void => modal?.classList.add("hidden");
openBtn?.addEventListener("click", show);
closeBtn?.addEventListener("click", hide);
// Clicking the backdrop (the dark area) closes; clicking inside
// the box must NOT close — so check the click target.
modal?.addEventListener("click", (event) => {
    if ((event.target as HTMLElement).classList.contains("backdrop")) {
        hide();
    }
});
document.addEventListener("keydown", (event) => {
    if (event.key === "Escape") {
        hide();
    }
});
