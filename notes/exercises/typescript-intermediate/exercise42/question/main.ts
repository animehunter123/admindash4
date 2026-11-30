// TODO: improve exercise 41's loading: while the notes load,
// show "loading…" (it is already in the HTML). If the fetch
// fails, show "could not load notes — is server.py running?"
// Add a #status line that says "saved ✓" for 2 seconds after
// a successful POST, and "save failed" if the POST fails.
// HINT: try/catch around the await; setTimeout to clear the status.

interface Note { id: number; title: string; body: string }

async function main(): Promise<void> {
    console.log("loading and error states go here");
}
main();
