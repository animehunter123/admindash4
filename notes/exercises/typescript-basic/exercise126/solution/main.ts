const dlg = document.getElementById("dlg") as HTMLDialogElement | null;
const openBtn = document.getElementById("open");
const closeBtn = document.getElementById("close");

if (dlg !== null) {
    openBtn?.addEventListener("click", () => dlg.showModal());
    closeBtn?.addEventListener("click", () => dlg.close());
    dlg.addEventListener("close", () => console.log("dialog closed"));
}
