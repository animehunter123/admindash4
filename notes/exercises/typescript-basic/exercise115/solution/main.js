"use strict";
function show(id) {
    if (typeof id === "number") {
        console.log(`panel #${id}`);
    }
    else {
        console.log(`panel ${id}`);
    }
}
show(3);
show("board");
