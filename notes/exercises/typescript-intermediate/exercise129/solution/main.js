"use strict";
function fakeFetch(name, ms) {
    return new Promise((resolve) => setTimeout(() => resolve(name), ms));
}
async function main() {
    const t0 = Date.now();
    await fakeFetch("a", 200);
    await fakeFetch("b", 200);
    await fakeFetch("c", 200);
    console.log(`sequential: ${Date.now() - t0}ms`);
    const t1 = Date.now();
    await Promise.all([fakeFetch("a", 200), fakeFetch("b", 200), fakeFetch("c", 200)]);
    console.log(`parallel: ${Date.now() - t1}ms`);
}
main();
