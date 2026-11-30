"use strict";
const banner = document.getElementById("banner");
function render() {
    if (banner === null)
        return;
    const online = navigator.onLine;
    banner.textContent = online ? "Online" : "Offline — changes will wait";
    banner.className = online ? "on" : "off";
}
window.addEventListener("online", render);
window.addEventListener("offline", render);
render();
