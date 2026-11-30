const apps: string[] = ["copypasta", "remoteshell", "board",
    "widgets", "kanban", "links", "buttonboard"];

console.log(`apps: ${apps.length}`);
// .filter keeps the items where the callback returns true.
const withO = apps.filter((name) => name.includes("o"));
console.log("with 'o':", withO);
// .map transforms every item.
console.log(apps.map((name) => name.toUpperCase()));
// Chain them: filter first, then map, into a new array.
const long = apps.filter((name) => name.length > 6)
                 .map((name) => name.toUpperCase());
console.log("long, uppercase:", long);
// .forEach runs a side effect per item (printing, DOM work).
apps.forEach((name) => console.log(" -", name));
