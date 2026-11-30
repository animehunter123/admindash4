// TODO: load the notes like exercise 40. Then wire the form:
// on submit, POST the new note as JSON to /api/notes and
// re-render the list. HINT:
//   await fetch("/api/notes", { method: "POST",
//     headers: { "Content-Type": "application/json" },
//     body: JSON.stringify({ title, body }) });
// Remember event.preventDefault() on the submit.

interface Note { id: number; title: string; body: string }

async function main(): Promise<void> {
    console.log("load the notes, wire the form");
}
main();
