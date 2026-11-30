const KEY = "ex46-theme";
const apply = (dark: boolean): void => {
    document.body.classList.toggle("dark", dark);
    localStorage.setItem(KEY, dark ? "dark" : "light");
};
// Restore on load: the stored value wins; nothing stored = light.
apply(localStorage.getItem(KEY) === "dark");
document.getElementById("theme-btn")?.addEventListener("click", () => {
    apply(!document.body.classList.contains("dark"));
});
