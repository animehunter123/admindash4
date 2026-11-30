function canEdit(role: string): boolean {
    if (role === "admin" || role === "editor") {
        return true;
    }
    // Unknown roles ("guest", typos) fall through to false:
    // deny by default. Never grant access on an unknown value.
    return false;
}

// A switch does the same job when there are several named cases.
function label(role: string): string {
    switch (role) {
        case "admin": return "can do everything";
        case "editor": return "can edit";
        case "user": return "can read";
        default: return "unknown role — no access";
    }
}

for (const role of ["admin", "editor", "user", "guest"]) {
    console.log(`${role}: canEdit=${canEdit(role)} (${label(role)})`);
}
