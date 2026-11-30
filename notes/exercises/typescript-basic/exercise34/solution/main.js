"use strict";
// The DOM is the page as objects. getElementById / querySelector
// find nodes; .textContent changes their text.
const title = document.getElementById("title");
if (title !== null) {
    title.textContent = "Hello from TypeScript!";
}
const note = document.querySelector(".note");
if (note !== null) {
    note.textContent = "Changed by main.ts — the page is data you can edit.";
}
console.log("title element:", title);
console.log("note element:", note);
// TypeScript insists on the null check: getElementById returns
// HTMLElement | null, because the element might not exist.
