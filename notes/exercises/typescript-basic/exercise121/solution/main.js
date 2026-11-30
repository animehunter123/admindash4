"use strict";
document.querySelectorAll(".item").forEach((item) => {
    item.addEventListener("click", () => {
        item.classList.toggle("done");
    });
});
const all = document.getElementById("all");
if (all !== null) {
    all.addEventListener("click", () => {
        document.querySelectorAll(".item").forEach((item) => {
            item.classList.add("done");
        });
    });
}
