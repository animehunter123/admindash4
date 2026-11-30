// `let` = can change later. `const` = cannot be reassigned.
// The `: string` part is the TYPE — TypeScript checks it.
let title: string = "admindash4";
let port: number = 9999;
const fast: boolean = true;
console.log(`${title} runs on port ${port}, fast: ${fast}`);
port = 8080; // OK: port is a let
console.log(`docker port: ${port}`);
// fast = false; // ERROR: const cannot be reassigned — try it!
// port = "banana"; // ERROR: port is a number, not a string
const timeoutSecs: number = 15;
console.log(`timeout ${timeoutSecs}s`);
