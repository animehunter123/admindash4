const draft = document.getElementById("draft") as HTMLTextAreaElement | null;
const KEY = "ex125-draft";

if (draft !== null) {
    draft.value = localStorage.getItem(KEY) ?? "";
    draft.addEventListener("input", () => {
        localStorage.setItem(KEY, draft.value);
    });
}

const clear = document.getElementById("clear");
if (clear !== null && draft !== null) {
    clear.addEventListener("click", () => {
        localStorage.removeItem(KEY);
        draft.value = "";
    });
}
