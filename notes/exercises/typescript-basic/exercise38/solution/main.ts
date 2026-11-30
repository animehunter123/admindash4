interface App { id: string; name: string; route: string; enabled: boolean }
const apps: App[] = [
    { id: "board", name: "Message Board", route: "/board", enabled: true },
    { id: "remoteshell", name: "RemoteShell", route: "/remoteshell", enabled: false },
    { id: "copypasta", name: "CopyPasta", route: "/copypasta", enabled: true },
];

const host = document.getElementById("apps");
if (host !== null) {
    for (const app of apps) {
        const card = document.createElement("div");
        card.className = "card";
        const title = document.createElement("h3");
        title.textContent = app.name;
        const route = document.createElement("p");
        route.textContent = app.route;
        card.appendChild(title);
        card.appendChild(route);
        if (!app.enabled) {
            const badge = document.createElement("p");
            badge.textContent = "disabled";
            card.appendChild(badge);
        }
        host.appendChild(card);
    }
}
