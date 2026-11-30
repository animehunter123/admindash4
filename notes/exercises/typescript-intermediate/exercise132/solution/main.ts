interface User { id: number; name: string; role: string }

async function main(): Promise<void> {
    const host = document.getElementById("users");
    const statusEl = document.getElementById("status");
    try {
        const res = await fetch("/api/users");
        if (!res.ok) {
            if (statusEl !== null) statusEl.textContent = `error: ${res.status}`;
            return;
        }
        const users: User[] = await res.json() as User[];
        if (statusEl !== null) statusEl.textContent = "";
        if (host === null) return;
        for (const user of users) {
            const card = document.createElement("div");
            card.className = "card";
            const name = document.createElement("h3");
            name.textContent = user.name;
            const role = document.createElement("p");
            role.textContent = user.role;
            card.appendChild(name);
            card.appendChild(role);
            host.appendChild(card);
        }
    } catch (error) {
        if (statusEl !== null) statusEl.textContent = `could not load users: ${error}`;
    }
}
main();
