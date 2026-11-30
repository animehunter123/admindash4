const modal = document.getElementById("modal");
const input = document.getElementById("q") as HTMLInputElement | null;
const show = (): void => modal?.classList.remove("hidden");
const hide = (): void => modal?.classList.add("hidden");
document.getElementById("close-btn")?.addEventListener("click", hide);

document.addEventListener("keydown", (event) => {
    // Never hijack keys while the user is typing in a field.
    const target = event.target as HTMLElement | null;
    const typing = target !== null &&
        (target.tagName === "INPUT" || target.tagName === "TEXTAREA");
    if (event.key === "Escape") {
        hide();
        return;
    }
    if (typing) return;
    if (event.key === "/") {
        event.preventDefault(); // keep the "/" out of the input
        input?.focus();
    } else if (event.key === "n") {
        show();
    }
});
