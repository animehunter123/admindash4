"use strict";
const apps = ["copypasta", "remoteshell", "board", "widgets"];
const list = document.getElementById("apps");
if (list !== null) {
    for (const name of apps) {
        const li = document.createElement("li");
        li.textContent = name;
        // textContent, never innerHTML, for data values.
        list.appendChild(li);
    }
}
// Building nodes is safer than string HTML: no escaping bugs,
// and the browser parses nothing.
