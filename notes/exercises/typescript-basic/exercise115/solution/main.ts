type PanelId = string | number;

function show(id: PanelId): void {
    if (typeof id === "number") {
        console.log(`panel #${id}`);
    } else {
        console.log(`panel ${id}`);
    }
}

show(3);
show("board");
