const form = document.getElementById("add-form") as HTMLFormElement | null;
const input = document.getElementById("item") as HTMLInputElement | null;
const list = document.getElementById("items");
if (form !== null && input !== null && list !== null) {
    form.addEventListener("submit", (event) => {
        // Stop the browser's default: a full page reload.
        event.preventDefault();
        const value = input.value.trim();
        if (value === "") {
            return; // empty input: do nothing
        }
        const li = document.createElement("li");
        li.textContent = value;
        list.appendChild(li);
        input.value = "";
        input.focus(); // ready for the next item
    });
}
