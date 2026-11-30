const nameInput = document.getElementById("name") as HTMLInputElement | null;
const ageInput = document.getElementById("age") as HTMLInputElement | null;
const nameError = document.getElementById("name-error");
const ageError = document.getElementById("age-error");
const submit = document.getElementById("submit") as HTMLButtonElement | null;

function validate(): void {
    let ok = true;
    if (nameInput !== null && nameError !== null) {
        if (nameInput.value.trim().length < 3) {
            nameError.textContent = "name must be at least 3 letters";
            ok = false;
        } else {
            nameError.textContent = "";
        }
    }
    if (ageInput !== null && ageError !== null) {
        const age = Number(ageInput.value);
        if (!(age >= 1 && age <= 120)) {
            ageError.textContent = "age must be 1–120";
            ok = false;
        } else {
            ageError.textContent = "";
        }
    }
    if (submit !== null) submit.disabled = !ok;
}

document.getElementById("form")?.addEventListener("input", validate);
validate();
