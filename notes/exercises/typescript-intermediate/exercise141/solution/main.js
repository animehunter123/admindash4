"use strict";
const label = document.getElementById("label");
const KEY = "ex141-theme";
function systemDark() {
    return window.matchMedia("(prefers-color-scheme: dark)").matches;
}
function applyTheme() {
    const override = localStorage.getItem(KEY);
    const dark = override === "dark" ? true : override === "light" ? false : systemDark();
    document.body.classList.toggle("dark", dark);
    if (label !== null) {
        label.textContent = dark ? "dark" : "light";
        if (override === null)
            label.textContent += " (system)";
    }
}
document.getElementById("toggle")?.addEventListener("click", () => {
    const current = localStorage.getItem(KEY);
    const next = current === null ? "dark" : current === "dark" ? "light" : null;
    if (next === null)
        localStorage.removeItem(KEY);
    else
        localStorage.setItem(KEY, next);
    applyTheme();
});
window.matchMedia("(prefers-color-scheme: dark)").addEventListener("change", applyTheme);
applyTheme();
