function fakeFetch(name: string, ms: number): Promise<string> {
    return new Promise((resolve) => setTimeout(() => resolve(name), ms));
}

async function main(): Promise<void> {
    // TODO: await fakeFetch("a", 200), ("b", 200), ("c", 200) one by
    // one and print the elapsed ms. Then do the same three with
    // Promise.all and print that elapsed ms.
    console.log("fetching…");
}

main();
