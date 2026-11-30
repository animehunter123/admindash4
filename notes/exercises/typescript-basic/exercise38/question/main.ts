// TODO: render the apps below as cards in #apps: each card shows
// the name, the route, and "disabled" when enabled is false.
// Reuse the DOM building from exercise 35 and the App type from
// exercise 32.
interface App { id: string; name: string; route: string; enabled: boolean }
const apps: App[] = [
    { id: "board", name: "Message Board", route: "/board", enabled: true },
    { id: "remoteshell", name: "RemoteShell", route: "/remoteshell", enabled: false },
    { id: "copypasta", name: "CopyPasta", route: "/copypasta", enabled: true },
];

console.log("render the apps");
