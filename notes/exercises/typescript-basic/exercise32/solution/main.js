"use strict";
const apps = [
    { id: "board", name: "Message Board", route: "/board", enabled: true },
    { id: "remoteshell", name: "RemoteShell", route: "/remoteshell", enabled: false },
];
// Destructuring: pull fields out by name.
const enabled = apps.filter((app) => app.enabled);
for (const app of enabled) {
    const { name, route } = app;
    console.log(`${name} -> ${route}`);
}
// app.enabled = "yes"; // ERROR: enabled is a boolean
