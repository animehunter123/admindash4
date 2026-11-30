"use strict";
let tick = 0;
const timer = setInterval(() => {
    tick += 1;
    console.log(`tick ${tick}`);
    if (tick >= 3) {
        clearInterval(timer);
    }
}, 1000);
console.log("starting…");
