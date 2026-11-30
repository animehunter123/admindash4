"use strict";
const toasts = document.getElementById("toasts");
function toast(message, kind) {
    if (toasts === null)
        return;
    const el = document.createElement("div");
    el.className = kind;
    el.textContent = message;
    toasts.appendChild(el);
    setTimeout(() => el.remove(), 3000);
}
document.getElementById("ok")?.addEventListener("click", () => toast("Saved!", "ok"));
document.getElementById("err")?.addEventListener("click", () => toast("Something broke", "error"));
