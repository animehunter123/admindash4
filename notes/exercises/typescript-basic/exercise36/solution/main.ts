let count = 0;
const countEl = document.getElementById("count");
const countBtn = document.getElementById("count-btn");
if (countBtn !== null) {
    countBtn.addEventListener("click", () => {
        count += 1;
        if (countEl !== null) {
            countEl.textContent = String(count);
        }
    });
}

const greet = (): void => {
    const input = document.getElementById("name") as HTMLInputElement | null;
    const out = document.getElementById("greeting");
    if (input !== null && out !== null) {
        out.textContent = `Hello, ${input.value}!`;
    }
};
document.getElementById("greet-btn")?.addEventListener("click", greet);
// ?. is optional chaining: "only call this if it is not null".
document.getElementById("name")?.addEventListener("keydown", (event) => {
    if (event.key === "Enter") {
        greet();
    }
});
